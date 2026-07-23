import { useCallback, useEffect, useRef, useState } from "react"
import { CarFront, Gauge, LoaderCircle, RotateCcw, Volume2, VolumeX, Wrench } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DynoChart } from "@/components/DynoChart"
import { InstrumentCluster } from "@/components/InstrumentCluster"
import { EngineWorkbench } from "@/components/EngineWorkbench"
import { TrackScene } from "@/components/TrackScene"
import { EngineAudioController } from "@/audio/engineAudio"
import { CARS, peakStats, type CarSpec } from "@/game/cars"
import { initialTelemetry, stepPhysics, type DriverInput, type Telemetry, type TransmissionMode } from "@/game/physics"
import { useCarTuning } from "@/game/useCarTuning"
import { accelerationBenchmark, displayDistance, displaySpeed, displayTorque } from "@/game/units"
import { cn } from "@/lib/utils"

const emptyInput: DriverInput = { throttle: false, brake: false, left: false, right: false }

const keyMap: Record<string, keyof DriverInput> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  " ": "throttle",
  b: "brake",
}

function Metric({ label, value, suffix, accent }: { label: string; value: string; suffix?: string; accent?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-mono text-base text-zinc-500 sm:text-sm">{label}</p>
      <p className={cn("truncate font-display text-2xl font-semibold tabular-nums tracking-tight text-white", accent && "text-cyan-300")}>
        {value}{suffix && <span className="font-mono text-zinc-500"> {suffix}</span>}
      </p>
    </div>
  )
}

function CarSelector({ active, onSelect }: { active: CarSpec; onSelect: (car: CarSpec) => void }) {
  return (
    <section aria-labelledby="garage-title">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-base tracking-wide text-zinc-500 sm:text-sm">INSTANT GARAGE</p>
          <h2 id="garage-title" className="text-balance font-display text-xl font-semibold text-white">Choose an engine character</h2>
        </div>
        <p className="shrink-0 font-mono text-base text-zinc-500 max-sm:hidden sm:text-sm">1 / 2 / 3</p>
      </div>
      <div className="@container mt-3">
        <div className="grid gap-2 @lg:grid-cols-3" role="list">
          {CARS.map((car, index) => {
            const peaks = peakStats(car)
            const selected = active.id === car.id
            return (
              <button
                type="button"
                key={car.id}
                onClick={() => onSelect(car)}
                aria-pressed={selected}
                className={cn(
                  "relative min-w-0 rounded-md bg-white/3 p-3 text-left ring-1 ring-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400",
                  "hover:bg-white/7",
                  selected && "bg-white/9 ring-2 ring-(--car-color)",
                )}
                style={{ "--car-color": car.color } as React.CSSProperties}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-semibold text-white">{car.name}</p>
                    <p className="truncate font-mono text-base text-zinc-500 sm:text-sm">{car.className}</p>
                  </div>
                  <p className="shrink-0 font-mono text-base text-zinc-600 sm:text-sm">0{index + 1}</p>
                </div>
                <div className="mt-3 flex gap-4 font-mono text-base tabular-nums sm:text-sm">
                  <p className="text-pink-400">{Math.round(displayTorque(peaks.torque))} lb-ft</p>
                  <p className="text-cyan-300">{peaks.hp} hp</p>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function TouchControls({ setInput }: { setInput: (key: keyof DriverInput, active: boolean) => void }) {
  const bind = (key: keyof DriverInput) => ({
    onPointerDown: (event: React.PointerEvent) => { event.currentTarget.setPointerCapture(event.pointerId); setInput(key, true) },
    onPointerUp: () => setInput(key, false),
    onPointerCancel: () => setInput(key, false),
  })
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex items-end justify-between sm:hidden">
      <div className="pointer-events-auto flex gap-2">
        <Button variant="outline" size="icon" aria-label="Steer left" {...bind("left")}>←</Button>
        <Button variant="outline" size="icon" aria-label="Steer right" {...bind("right")}>→</Button>
      </div>
      <div className="pointer-events-auto flex gap-2">
        <Button variant="outline" size="icon" aria-label="Brake" {...bind("brake")}>B</Button>
        <Button size="icon" aria-label="Accelerate" {...bind("throttle")}>A</Button>
      </div>
    </div>
  )
}

export function App() {
  const [view, setView] = useState<"drive" | "workbench">("drive")
  const [car, setCar] = useState(CARS[1])
  const {
    tunedCar,
    physics,
    bodyMotion,
    engineSound,
    tachInnerArc,
    tachOuterArcDelta,
    tachLowBarWidth,
    tachHighBarWidth,
    tachBarGap,
  } = useCarTuning(car)
  const [transmission, setTransmission] = useState<TransmissionMode>("manual")
  const [engineAudio] = useState(() => new EngineAudioController())
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [soundLoading, setSoundLoading] = useState(false)
  const defaultSoundStartedRef = useRef(false)
  const [engineQualities, setEngineQualities] = useState(() => engineAudio.getEngineQualities())
  const telemetryRef = useRef<Telemetry>(initialTelemetry(tunedCar))
  const bodyMotionRef = useRef(bodyMotion)
  const inputRef = useRef<DriverInput>({ ...emptyInput })
  const [telemetry, setTelemetry] = useState(() => initialTelemetry(tunedCar))

  useEffect(() => {
    bodyMotionRef.current = bodyMotion
  }, [bodyMotion])

  const reset = useCallback(() => {
    telemetryRef.current = initialTelemetry(tunedCar)
    setTelemetry(telemetryRef.current)
  }, [tunedCar])

  const selectCar = useCallback((nextCar: CarSpec) => {
    setCar(nextCar)
  }, [])

  const setInput = useCallback((key: keyof DriverInput, active: boolean) => {
    inputRef.current[key] = active
  }, [])

  const shiftGear = useCallback((direction: -1 | 1) => {
    const current = telemetryRef.current
    const nextGear = Math.max(0, Math.min(tunedCar.gears.length - 1, current.gear + direction))
    if (nextGear === current.gear) return
    const wheelRpm = (current.speedMps / (2 * Math.PI * physics.wheelRadiusMeters)) * 60
    const projectedRpm = wheelRpm * tunedCar.gears[nextGear] * tunedCar.finalDrive
    telemetryRef.current = {
      ...current,
      gear: nextGear,
      rpm: Math.min(tunedCar.redline, Math.max(tunedCar.idleRpm, projectedRpm)),
    }
    setTelemetry({ ...telemetryRef.current })
  }, [physics.wheelRadiusMeters, tunedCar])

  const changeTransmission = useCallback((mode: TransmissionMode) => {
    inputRef.current.right = false
    setTransmission(mode)
  }, [])

  const changeView = useCallback((nextView: "drive" | "workbench") => {
    setView(nextView)
    void engineAudio.setWorkbenchActive(nextView === "workbench").catch((error) => {
      console.error("Engine workbench telemetry could not start", error)
    })
  }, [engineAudio])

  const toggleSound = useCallback(async () => {
    if (soundEnabled) {
      engineAudio.disable()
      setSoundEnabled(false)
      return
    }
    setSoundLoading(true)
    try {
      await engineAudio.enable(car.id, engineSound)
      setSoundEnabled(true)
    } catch (error) {
      engineAudio.disable()
      console.error("Engine audio could not start", error)
    } finally {
      setSoundLoading(false)
    }
  }, [car.id, engineAudio, engineSound, soundEnabled])

  useEffect(() => {
    if (soundEnabled) void engineAudio.selectCar(car.id, engineSound)
  }, [car.id, engineAudio, engineSound, soundEnabled])

  useEffect(() => {
    engineAudio.setTuning(engineSound)
  }, [engineAudio, engineSound])

  useEffect(() => {
    if (!soundEnabled || defaultSoundStartedRef.current) return
    const startDefaultSound = (event: Event) => {
      const target = event.target as HTMLElement | null
      if (target?.closest("[data-sound-toggle]")) return
      defaultSoundStartedRef.current = true
      window.removeEventListener("pointerdown", startDefaultSound)
      window.removeEventListener("keydown", startDefaultSound)
      void engineAudio.enable(car.id, engineSound).catch((error) => {
        setSoundEnabled(false)
        console.error("Default engine audio could not start", error)
      })
    }
    window.addEventListener("pointerdown", startDefaultSound)
    window.addEventListener("keydown", startDefaultSound)
    return () => {
      window.removeEventListener("pointerdown", startDefaultSound)
      window.removeEventListener("keydown", startDefaultSound)
    }
  }, [car.id, engineAudio, engineSound, soundEnabled])

  useEffect(() => () => engineAudio.dispose(), [engineAudio])

  useEffect(() => {
    const handleKey = (active: boolean) => (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest(".dialkit-root, input, textarea, [contenteditable='true']")) return
      const key = event.key.toLowerCase()
      if (transmission === "manual" && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault()
        if (active && !event.repeat) shiftGear(event.key === "ArrowDown" ? -1 : 1)
        return
      }
      if (key === "m") {
        event.preventDefault()
        if (active && !event.repeat) void toggleSound()
        return
      }
      if (key === "a") {
        event.preventDefault()
        if (active && !event.repeat) changeTransmission(transmission === "automatic" ? "manual" : "automatic")
        return
      }
      if (event.key in keyMap) {
        event.preventDefault()
        inputRef.current[keyMap[event.key]] = active
      }
      if (active && ["1", "2", "3"].includes(event.key)) setCar(CARS[Number(event.key) - 1])
      if (active && event.key.toLowerCase() === "r") reset()
    }
    const down = handleKey(true)
    const up = handleKey(false)
    window.addEventListener("keydown", down)
    window.addEventListener("keyup", up)
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up) }
  }, [changeTransmission, reset, shiftGear, toggleSound, transmission])

  useEffect(() => {
    let animationFrame = 0
    let lastTime = performance.now()
    let lastUiUpdate = lastTime
    const tick = (time: number) => {
      const delta = (time - lastTime) / 1000
      lastTime = time
      telemetryRef.current = stepPhysics(telemetryRef.current, tunedCar, inputRef.current, delta, transmission, physics)
      engineAudio.update({ rpm: telemetryRef.current.rpm, redline: tunedCar.redline, throttle: telemetryRef.current.throttle })
      if (time - lastUiUpdate > 50) {
        setTelemetry({ ...telemetryRef.current })
        setEngineQualities(engineAudio.getEngineQualities())
        lastUiUpdate = time
      }
      animationFrame = requestAnimationFrame(tick)
    }
    animationFrame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(animationFrame)
  }, [engineAudio, physics, transmission, tunedCar])

  const displayedSpeed = displaySpeed(telemetry.speedMps)
  const benchmark = accelerationBenchmark()

  return (
    <main className="isolate min-h-dvh bg-[#07070b] text-zinc-100">
      <div className="mx-auto grid min-h-dvh max-w-[1800px] grid-rows-[auto_minmax(340px,54vh)_auto] gap-3 p-3 lg:h-dvh lg:grid-cols-[minmax(0,7fr)_minmax(380px,3fr)] lg:grid-rows-[auto_minmax(0,1fr)] lg:overflow-hidden lg:p-4">
        <header className="flex min-w-0 items-center justify-between gap-4 lg:col-span-2">
          <div className="flex min-w-0 items-center gap-3">
            <div className="size-3 shrink-0 rotate-45 bg-cyan-300 shadow-[0_0_24px_rgba(24,215,255,0.9)]" />
            <div className="min-w-0">
              <h1 className="truncate font-display text-2xl font-semibold tracking-tight text-white">TORQUE ZERO</h1>
              <p className="truncate font-mono text-base text-zinc-500 sm:text-sm">DYNAMOMETER DRIVING LAB // SECTOR 07</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex rounded-md bg-white/3 p-0.5 ring-1 ring-white/10" role="group" aria-label="Simulation view">
              <Button
                variant="ghost"
                size="sm"
                className={cn("h-7 gap-1.5 px-2 font-mono text-[10px]", view === "drive" && "bg-white/10 text-cyan-300")}
                onClick={() => changeView("drive")}
                aria-pressed={view === "drive"}
              >
                <CarFront className="size-3.5" /><span className="hidden sm:inline">DRIVE</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={cn("h-7 gap-1.5 px-2 font-mono text-[10px]", view === "workbench" && "bg-white/10 text-cyan-300")}
                onClick={() => changeView("workbench")}
                aria-pressed={view === "workbench"}
              >
                <Wrench className="size-3.5" /><span className="hidden sm:inline">WORKBENCH</span>
              </Button>
            </div>
            <div className="hidden items-center gap-2 font-mono text-sm md:flex">
              <span className="text-zinc-400">{car.name}</span>
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 font-mono text-xs text-cyan-300"
                onClick={() => changeTransmission(transmission === "automatic" ? "manual" : "automatic")}
                aria-label={`Transmission: ${transmission}. Toggle transmission mode`}
              >
                {transmission === "manual" ? "MANUAL" : "AUTO"}
              </Button>
              <span className="hidden text-zinc-500 xl:inline">
                {transmission === "manual"
                  ? "SPACE DRIVE · B BRAKE · ←/→ STEER · ↑/↓ SHIFT · A AUTO · M SOUND"
                  : "SPACE DRIVE · B BRAKE · ←/→ STEER · A MANUAL · M SOUND"}
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              data-sound-toggle
              onClick={() => void toggleSound()}
              aria-label={soundEnabled ? "Mute engine sound" : "Enable engine sound"}
              aria-pressed={soundEnabled}
              disabled={soundLoading}
            >
              {soundLoading
                ? <LoaderCircle className="size-4 shrink-0 animate-spin stroke-cyan-300" />
                : soundEnabled
                  ? <Volume2 className="size-4 shrink-0 stroke-cyan-300" />
                  : <VolumeX className="size-4 shrink-0 stroke-zinc-400" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={reset} aria-label="Reset run"><RotateCcw className="size-4 shrink-0 stroke-zinc-300" /></Button>
          </div>
        </header>

        {view === "drive" ? <section className="relative min-h-0 overflow-hidden rounded-[min(1vw,12px)] bg-[#0b0915] ring-1 ring-white/10" aria-label="Driving simulation">
          <TrackScene car={car} telemetryRef={telemetryRef} bodyMotionRef={bodyMotionRef} />
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,transparent_55%,rgba(7,7,11,0.72))]" />
          <div className="absolute right-3 top-3 text-right drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] sm:hidden">
            <p className="font-display text-5xl font-semibold tabular-nums tracking-tight text-white">{Math.round(displayedSpeed)}</p>
            <p className="font-mono text-base tracking-wide text-cyan-300">MPH</p>
          </div>
          <div className="absolute inset-x-4 bottom-3 hidden grid-cols-[minmax(64px,.45fr)_minmax(360px,3fr)_minmax(100px,.65fr)] items-end gap-4 sm:grid">
            <div className="pb-2">
              <Metric label="GEAR" value={`${telemetry.gear + 1}`} />
            </div>
            <InstrumentCluster
              rpm={telemetry.rpm}
              redline={tunedCar.redline}
              speedMph={displayedSpeed}
              innerArc={tachInnerArc}
              outerArcDelta={tachOuterArcDelta}
              lowBarWidth={tachLowBarWidth}
              highBarWidth={tachHighBarWidth}
              barGap={tachBarGap}
            />
            <div className="pb-2 text-right">
              <Metric label="LONGITUDINAL G" value={(telemetry.acceleration / 9.81).toFixed(2)} suffix="G" accent />
            </div>
          </div>
          <TouchControls setInput={setInput} />
        </section> : (
          <div className="min-h-0 lg:col-span-2">
            <EngineWorkbench
              car={tunedCar}
              rpm={telemetry.rpm}
              throttle={telemetry.throttle}
              horsepower={telemetry.horsepower}
              torqueNm={telemetry.torqueNm}
              qualities={engineQualities}
              tuning={engineSound}
            />
          </div>
        )}

        {view === "drive" && <aside className="grid min-h-0 content-start gap-4 lg:overflow-y-auto lg:pr-1">
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-zinc-950/80 p-3 ring-1 ring-white/10">
            <Metric label="TORQUE NOW" value={Math.round(displayTorque(telemetry.torqueNm)).toString()} suffix="lb-ft" />
            <Metric label="POWER NOW" value={Math.round(telemetry.horsepower).toString()} suffix="hp" accent />
            <Metric label="FIRING RATE" value={Math.round(engineQualities.firingFrequencyHz).toString()} suffix="Hz" />
            <Metric label="TORQUE PULSE" value={(engineQualities.torqueRipple * 100).toFixed(1)} suffix="%" accent />
            <Metric label={benchmark.label} value={displayedSpeed < benchmark.target ? "RUNNING" : "COMPLETE"} />
            <Metric label="DISTANCE" value={displayDistance(telemetry.distance).toFixed(2)} suffix="mi" />
          </div>
          <DynoChart car={tunedCar} rpm={telemetry.rpm} />
          <CarSelector active={car} onSelect={selectCar} />
          <div className="flex items-start gap-2 border-t border-white/10 pt-3">
            <Gauge className="size-4 h-lh shrink-0 stroke-zinc-500" />
            <div className="grid gap-1">
              <p className="text-base text-pretty text-zinc-500 sm:text-sm">
                Wheel force uses live torque × gear ratio. Horsepower describes how long that force can be sustained as speed and RPM rise.
              </p>
              <p className="text-base text-zinc-600 sm:text-sm">
                3D models by <a className="text-zinc-400 underline decoration-zinc-700 underline-offset-2 hover:text-zinc-200" href="https://sketchfab.com/4130ff15fe394c239cc064b5286c43" target="_blank" rel="noreferrer">Zorg_Sinister on Sketchfab</a> · CC BY 4.0
              </p>
            </div>
          </div>
        </aside>}
      </div>
    </main>
  )
}
