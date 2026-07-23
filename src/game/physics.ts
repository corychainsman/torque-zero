import { horsepower, torqueAtRpm, type CarSpec } from "./cars"

export type DriverInput = { throttle: boolean; brake: boolean; left: boolean; right: boolean }
export type TransmissionMode = "automatic" | "manual"
export type PhysicsTuning = {
  wheelRadiusMeters: number
  drivetrainEfficiency: number
  rpmRisePerSecond: number
  rpmFallPerSecond: number
  throttleRisePerSecond: number
  throttleFallPerSecond: number
  engineBrakingRatio: number
  automaticUpshiftRatio: number
  automaticDownshiftRatio: number
  brakeForceNewtons: number
  rollingResistance: number
  steeringGain: number
  maxSteeringRate: number
}
export type Telemetry = {
  speedMps: number
  rpm: number
  gear: number
  torqueNm: number
  horsepower: number
  acceleration: number
  distance: number
  lateral: number
  throttle: number
}

export const initialTelemetry = (car: CarSpec): Telemetry => ({
  speedMps: 0,
  rpm: car.idleRpm,
  gear: 0,
  torqueNm: torqueAtRpm(car, car.idleRpm),
  horsepower: horsepower(torqueAtRpm(car, car.idleRpm), car.idleRpm),
  acceleration: 0,
  distance: 0,
  lateral: 0,
  throttle: 0,
})

export function stepPhysics(state: Telemetry, car: CarSpec, input: DriverInput, delta: number, transmission: TransmissionMode, tuning: PhysicsTuning): Telemetry {
  if (![
    state.speedMps,
    state.rpm,
    state.gear,
    state.torqueNm,
    state.horsepower,
    state.acceleration,
    state.distance,
    state.lateral,
    state.throttle,
  ].every(Number.isFinite)) {
    state = initialTelemetry(car)
  }
  const dt = Number.isFinite(delta) ? Math.max(0, Math.min(delta, 0.033)) : 0
  const wheelRadius = tuning.wheelRadiusMeters
  const wheelRpm = (state.speedMps / (2 * Math.PI * wheelRadius)) * 60
  let gear = state.gear
  let targetRpm = Math.max(car.idleRpm, wheelRpm * car.gears[gear] * car.finalDrive)

  if (transmission === "automatic") {
    if (targetRpm > car.redline * tuning.automaticUpshiftRatio && gear < car.gears.length - 1) gear += 1
    const downshiftRpm = wheelRpm * car.gears[Math.max(0, gear - 1)] * car.finalDrive
    if (targetRpm < car.redline * tuning.automaticDownshiftRatio && gear > 0 && downshiftRpm < car.redline * 0.88) gear -= 1
    targetRpm = Math.max(car.idleRpm, wheelRpm * car.gears[gear] * car.finalDrive)
  }
  targetRpm = Math.min(targetRpm, car.redline)
  const rpmRate = targetRpm >= state.rpm ? tuning.rpmRisePerSecond : tuning.rpmFallPerSecond
  const rpm = state.rpm + Math.sign(targetRpm - state.rpm) * Math.min(Math.abs(targetRpm - state.rpm), rpmRate * dt)

  // The engine-audio reference demo moves the pedal through its full travel in
  // about five animation frames. A fixed-rate ramp preserves that immediate
  // keyboard feel without making the drivetrain receive a one-frame impulse.
  const throttleTarget = input.throttle ? 1 : 0
  const throttleStep = (throttleTarget > state.throttle ? tuning.throttleRisePerSecond : tuning.throttleFallPerSecond) * dt
  const throttle = throttleTarget > state.throttle
    ? Math.min(throttleTarget, state.throttle + throttleStep)
    : Math.max(throttleTarget, state.throttle - throttleStep)
  const engineTorque = torqueAtRpm(car, Math.min(rpm, car.redline))
  const revLimiter = transmission === "manual" && rpm >= car.redline ? 0 : 1
  const deliveredThrottle = Math.pow(throttle, 1.2)
  const engineBrakeSpeedFactor = Math.min(1, state.speedMps / 4)
  const engineBrakingNm = input.throttle ? 0 : engineTorque * tuning.engineBrakingRatio * Math.pow(1 - throttle, 1.2) * engineBrakeSpeedFactor
  const driveTorqueNm = engineTorque * deliveredThrottle * revLimiter - engineBrakingNm
  const wheelForce = (driveTorqueNm * car.gears[gear] * car.finalDrive * tuning.drivetrainEfficiency) / wheelRadius
  const aeroDrag = 0.5 * 1.225 * car.dragArea * state.speedMps * state.speedMps
  const rollingResistance = state.speedMps > 0.1 ? car.massKg * 9.81 * tuning.rollingResistance : 0
  const brakeForce = input.brake ? tuning.brakeForceNewtons : 0
  const rawAcceleration = (wheelForce - aeroDrag - rollingResistance - brakeForce) / car.massKg
  const speedMps = Math.max(0, state.speedMps + rawAcceleration * dt)
  const acceleration = speedMps === 0 && rawAcceleration < 0 ? 0 : rawAcceleration
  const steeringRate = Math.min(tuning.maxSteeringRate, speedMps * tuning.steeringGain)
  const steering = (Number(input.right) - Number(input.left)) * steeringRate
  const lateral = Math.max(-5.1, Math.min(5.1, state.lateral + steering * dt))

  const nextState = {
    speedMps,
    rpm,
    gear,
    torqueNm: engineTorque,
    horsepower: horsepower(engineTorque, rpm),
    acceleration,
    distance: state.distance + speedMps * dt,
    lateral,
    throttle,
  }
  return Object.values(nextState).every(Number.isFinite) ? nextState : initialTelemetry(car)
}
