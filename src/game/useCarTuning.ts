import { useMemo } from "react"
import { useDialKit, type DialConfig } from "dialkit"
import type { CarSpec } from "./cars"
import type { PhysicsTuning } from "./physics"

const KG_TO_LB = 2.2046226218
const INCHES_TO_METERS = 0.0254
const finiteOr = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? value : fallback

const ENGINE_SOUND_DEFAULTS = {
  comet: { cylinders: 4, displacementCuIn: 122, compressionRatio: 11.7, exhaustLengthIn: 31 },
  vortex: { cylinders: 6, displacementCuIn: 183, compressionRatio: 10.8, exhaustLengthIn: 34 },
  titan: { cylinders: 8, displacementCuIn: 376, compressionRatio: 10.2, exhaustLengthIn: 42 },
} as const

export type BodyMotionTuning = {
  pitchStrength: number
  rollStrength: number
  yawStrength: number
  response: number
  motionBlurStrength: number
  motionBlurStartMph: number
  motionBlurFullMph: number
}

export type EngineSoundTuning = {
  cylinders: number
  displacementCuIn: number
  compressionRatio: number
  exhaustLengthIn: number
  pulseWidthDegrees: number
  exhaustResonance: number
  mechanicalNoise: number
  masterGain: number
  ignitionTimingDegrees: number
  volumetricEfficiency: number
  bankAngleDegrees: number
}

export function useCarTuning(car: CarSpec) {
  const soundDefaults = ENGINE_SOUND_DEFAULTS[car.id as keyof typeof ENGINE_SOUND_DEFAULTS] ?? ENGINE_SOUND_DEFAULTS.comet
  const config = useMemo(() => ({
    Engine: {
      rpmLimiter: [car.redline, 4000, 12000, 100],
      idleRpm: [car.idleRpm, 500, 1800, 50],
      torqueScale: [1, 0.5, 2, 0.01],
      rpmRiseSpeed: [12000, 500, 30000, 100],
      rpmSlowDownSpeed: [9000, 500, 30000, 100],
      throttleRiseSpeed: [12, 1, 30, 0.5],
      throttleReleaseSpeed: [12, 1, 30, 0.5],
      engineBraking: [0.16, 0, 0.5, 0.01],
    },
    "Engine Sound": {
      cylinders: [soundDefaults.cylinders, 1, 12, 1],
      displacementCuIn: [soundDefaults.displacementCuIn, 30, 600, 1],
      compressionRatio: [soundDefaults.compressionRatio, 6, 16, 0.1],
      exhaustLengthIn: [soundDefaults.exhaustLengthIn, 8, 80, 1],
      pulseWidthDegrees: [26, 8, 90, 1],
      exhaustResonance: [0.48, 0, 0.98, 0.01],
      mechanicalNoise: [0.08, 0, 0.5, 0.01],
      masterGain: [0.9, 0.05, 2, 0.05],
      ignitionTimingDegrees: [18, 0, 45, 1],
      volumetricEfficiency: [0.88, 0.45, 1.35, 0.01],
      bankAngleDegrees: [car.id === "comet" ? 0 : car.id === "vortex" ? 60 : 90, 0, 90, 5],
    },
    Drivetrain: {
      finalDrive: [car.finalDrive, 2, 6, 0.01],
      firstGear: [car.gears[0], 0.5, 5, 0.01],
      secondGear: [car.gears[1], 0.5, 5, 0.01],
      thirdGear: [car.gears[2], 0.5, 5, 0.01],
      fourthGear: [car.gears[3], 0.5, 5, 0.01],
      fifthGear: [car.gears[4], 0.5, 5, 0.01],
      sixthGear: [car.gears[5], 0.5, 5, 0.01],
      efficiency: [0.87, 0.6, 1, 0.01],
      autoUpShift: [0.97, 0.6, 1, 0.01],
      autoDownShift: [0.43, 0.2, 0.8, 0.01],
    },
    Chassis: {
      curbWeightLb: [Math.round(car.massKg * KG_TO_LB), 1200, 6000, 10],
      tireRadiusIn: [13.4, 8, 22, 0.1],
      brakeForceLb: [2920, 1000, 6000, 10],
      rollingResistance: [0.013, 0.005, 0.04, 0.001],
      aeroDragScale: [1, 0.4, 2, 0.01],
    },
    Handling: {
      steeringGain: [0.65, 0.1, 1.5, 0.01],
      maxCarveRate: [12, 2, 20, 0.1],
      pitchStrength: [0.12, 0, 0.3, 0.01],
      rollStrength: [0.035, 0, 0.1, 0.005],
      yawStrength: [0.025, 0, 0.08, 0.005],
      bodyResponse: [7, 1, 20, 0.5],
    },
    Visuals: {
      motionBlurStrength: [0.06, 0, 0.1, 0.001],
      motionBlurStartMph: [35, 0, 120, 1],
      motionBlurFullMph: [160, 80, 280, 5],
      tachInnerArc: [24, 0, 80, 1],
      tachOuterArcDelta: [28, 14, 64, 1],
      tachLowBarWidth: [66, 30, 100, 1],
      tachHighBarWidth: [94, 30, 100, 1],
      tachBarGap: [20, 2, 80, 1],
    },
  }) satisfies DialConfig, [car, soundDefaults])

  const values = useDialKit(`Tune ${car.name}`, config, {
    id: `torque-zero-${car.id}`,
    persist: true,
  })

  const tunedCar = useMemo<CarSpec>(() => ({
    ...car,
    idleRpm: finiteOr(values.Engine.idleRpm, car.idleRpm),
    redline: Math.max(finiteOr(values.Engine.rpmLimiter, car.redline), finiteOr(values.Engine.idleRpm, car.idleRpm) + 1000),
    finalDrive: finiteOr(values.Drivetrain.finalDrive, car.finalDrive),
    gears: [
      finiteOr(values.Drivetrain.firstGear, car.gears[0]),
      finiteOr(values.Drivetrain.secondGear, car.gears[1]),
      finiteOr(values.Drivetrain.thirdGear, car.gears[2]),
      finiteOr(values.Drivetrain.fourthGear, car.gears[3]),
      finiteOr(values.Drivetrain.fifthGear, car.gears[4]),
      finiteOr(values.Drivetrain.sixthGear, car.gears[5]),
    ],
    massKg: finiteOr(values.Chassis.curbWeightLb, car.massKg * KG_TO_LB) / KG_TO_LB,
    dragArea: car.dragArea * finiteOr(values.Chassis.aeroDragScale, 1),
    torqueCurve: car.torqueCurve.map((point) => ({ ...point, torque: point.torque * finiteOr(values.Engine.torqueScale, 1) })),
  }), [car, values])

  const physics = useMemo<PhysicsTuning>(() => ({
    wheelRadiusMeters: finiteOr(values.Chassis.tireRadiusIn, 13.4) * INCHES_TO_METERS,
    drivetrainEfficiency: finiteOr(values.Drivetrain.efficiency, 0.87),
    rpmRisePerSecond: finiteOr(values.Engine.rpmRiseSpeed, 12000),
    rpmFallPerSecond: finiteOr(values.Engine.rpmSlowDownSpeed, 9000),
    throttleRisePerSecond: finiteOr(values.Engine.throttleRiseSpeed, 12),
    throttleFallPerSecond: finiteOr(values.Engine.throttleReleaseSpeed, 12),
    engineBrakingRatio: finiteOr(values.Engine.engineBraking, 0.16),
    automaticUpshiftRatio: finiteOr(values.Drivetrain.autoUpShift, 0.97),
    automaticDownshiftRatio: finiteOr(values.Drivetrain.autoDownShift, 0.43),
    brakeForceNewtons: finiteOr(values.Chassis.brakeForceLb, 2920) * 4.4482216153,
    rollingResistance: finiteOr(values.Chassis.rollingResistance, 0.013),
    steeringGain: finiteOr(values.Handling.steeringGain, 0.65),
    maxSteeringRate: finiteOr(values.Handling.maxCarveRate, 12),
  }), [values])

  const bodyMotion = useMemo<BodyMotionTuning>(() => ({
    pitchStrength: finiteOr(values.Handling.pitchStrength, 0.12),
    rollStrength: finiteOr(values.Handling.rollStrength, 0.035),
    yawStrength: finiteOr(values.Handling.yawStrength, 0.025),
    response: finiteOr(values.Handling.bodyResponse, 7),
    motionBlurStrength: finiteOr(values.Visuals.motionBlurStrength, 0.06),
    motionBlurStartMph: finiteOr(values.Visuals.motionBlurStartMph, 35),
    motionBlurFullMph: finiteOr(values.Visuals.motionBlurFullMph, 160),
  }), [values])

  const engineSound = useMemo<EngineSoundTuning>(() => ({
    cylinders: Math.round(finiteOr(values["Engine Sound"].cylinders, soundDefaults.cylinders)),
    displacementCuIn: finiteOr(values["Engine Sound"].displacementCuIn, soundDefaults.displacementCuIn),
    compressionRatio: finiteOr(values["Engine Sound"].compressionRatio, soundDefaults.compressionRatio),
    exhaustLengthIn: finiteOr(values["Engine Sound"].exhaustLengthIn, soundDefaults.exhaustLengthIn),
    pulseWidthDegrees: finiteOr(values["Engine Sound"].pulseWidthDegrees, 26),
    exhaustResonance: finiteOr(values["Engine Sound"].exhaustResonance, 0.48),
    mechanicalNoise: finiteOr(values["Engine Sound"].mechanicalNoise, 0.08),
    masterGain: finiteOr(values["Engine Sound"].masterGain, 0.9),
    ignitionTimingDegrees: finiteOr(values["Engine Sound"].ignitionTimingDegrees, 18),
    volumetricEfficiency: finiteOr(values["Engine Sound"].volumetricEfficiency, 0.88),
    bankAngleDegrees: finiteOr(values["Engine Sound"].bankAngleDegrees, car.id === "comet" ? 0 : car.id === "vortex" ? 60 : 90),
  }), [car.id, soundDefaults, values])

  const tachInnerArc = finiteOr(values.Visuals.tachInnerArc, 24)
  const tachOuterArcDelta = finiteOr(values.Visuals.tachOuterArcDelta, 28)
  const tachLowBarWidth = finiteOr(values.Visuals.tachLowBarWidth, 66)
  const tachHighBarWidth = finiteOr(values.Visuals.tachHighBarWidth, 94)
  const tachBarGap = finiteOr(values.Visuals.tachBarGap, 20)

  return { tunedCar, physics, bodyMotion, engineSound, tachInnerArc, tachOuterArcDelta, tachLowBarWidth, tachHighBarWidth, tachBarGap }
}
