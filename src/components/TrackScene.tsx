import { memo, Suspense, useEffect, useMemo, useRef, type MutableRefObject } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { Float, useGLTF } from "@react-three/drei"
import { EffectComposer } from "@react-three/postprocessing"
import * as THREE from "three"
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js"
import { SpeedMotionBlur } from "@/components/SpeedMotionBlur"
import type { CarSpec } from "@/game/cars"
import type { Telemetry } from "@/game/physics"
import type { BodyMotionTuning } from "@/game/useCarTuning"

type TrackSceneProps = { car: CarSpec; telemetryRef: MutableRefObject<Telemetry>; bodyMotionRef: MutableRefObject<BodyMotionTuning> }
type SceneProps = { car: CarSpec; telemetryRef: MutableRefObject<Telemetry>; bodyMotionRef: MutableRefObject<BodyMotionTuning> }
type BenchmarkWindow = Window & { __torqueZeroBenchmark?: { scene: THREE.Scene; renderer: THREE.WebGLRenderer } }

const modelUrl = (file: string) => new URL(`models/${file}`, document.baseURI).href
const CAR_LAYER = 1
const SUN_LAYER = 2
const WORLD_LAYER = 0
const enableCarLayer = (object: THREE.Object3D) => object.layers.enable(CAR_LAYER)
const worldDepthMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, depthTest: true })
const renderCrispLayers = (gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => {
  const previousLayerMask = camera.layers.mask
  const previousBackground = scene.background
  const previousAutoClear = gl.autoClear
  const previousOverrideMaterial = scene.overrideMaterial

  scene.background = null
  gl.autoClear = false

  // Restore the moving world's depth without touching the composited blur.
  gl.clearDepth()
  camera.layers.set(WORLD_LAYER)
  scene.overrideMaterial = worldDepthMaterial
  gl.render(scene, camera)

  // The sun stays sharp, but the restored depth lets buildings occlude it.
  scene.overrideMaterial = null
  camera.layers.set(SUN_LAYER)
  gl.render(scene, camera)

  // The player car is camera foreground and should remain fully crisp.
  gl.clearDepth()
  camera.layers.set(CAR_LAYER)
  gl.render(scene, camera)

  gl.autoClear = previousAutoClear
  scene.background = previousBackground
  scene.overrideMaterial = previousOverrideMaterial
  camera.layers.mask = previousLayerMask
}
const CAR_MODELS = {
  comet: { url: modelUrl("synkro.glb"), yaw: Math.PI / 2 },
  vortex: { url: modelUrl("rd-02.glb"), yaw: Math.PI },
  titan: { url: modelUrl("piledriver.glb"), yaw: Math.PI / 2 },
} as const

const CarModel = memo(function CarModel({ car }: Pick<SceneProps, "car">) {
  const config = CAR_MODELS[car.id as keyof typeof CAR_MODELS]
  const { scene } = useGLTF(config.url)
  const normalized = useMemo(() => {
    const object = clone(scene)
    object.traverse((child) => {
      child.layers.set(CAR_LAYER)
      if (!(child instanceof THREE.Mesh)) return
      child.geometry = child.geometry.clone()
      child.material = Array.isArray(child.material)
        ? child.material.map((material) => material.clone())
        : child.material.clone()
    })
    object.updateMatrixWorld(true)
    const bounds = new THREE.Box3().setFromObject(object)
    const size = bounds.getSize(new THREE.Vector3())
    const center = bounds.getCenter(new THREE.Vector3())
    const scale = 4.2 / Math.max(size.x, size.z)
    return {
      object,
      scale,
      offset: [-center.x, -bounds.min.y, -center.z] as [number, number, number],
    }
  }, [scene])

  return (
    <group name="player-car-model" rotation={[0, config.yaw, 0]} scale={normalized.scale} dispose={null}>
      <primitive object={normalized.object} position={normalized.offset} dispose={null} />
    </group>
  )
})

function LoadingCar({ car }: Pick<SceneProps, "car">) {
  return (
    <mesh rotation={[0, 0, Math.PI]} onUpdate={(mesh) => mesh.layers.set(CAR_LAYER)}>
      <coneGeometry args={[1.12, 3.8, 4]} />
      <meshStandardMaterial color={car.color} emissive={car.color} emissiveIntensity={0.24} roughness={0.32} metalness={0.82} />
    </mesh>
  )
}

function HoverCar({ car, telemetryRef, bodyMotionRef }: SceneProps) {
  const group = useRef<THREE.Group>(null)
  const previousLateral = useRef(0)
  useFrame((_, delta) => {
    if (!group.current) return
    const telemetry = telemetryRef.current
    const bodyMotion = bodyMotionRef.current
    const safeDelta = Number.isFinite(delta) ? Math.max(delta, 0.001) : 0.016
    const lateral = Number.isFinite(telemetry.lateral) ? telemetry.lateral : 0
    const acceleration = Number.isFinite(telemetry.acceleration) ? telemetry.acceleration : 0
    const previous = Number.isFinite(previousLateral.current) ? previousLateral.current : lateral
    const lateralVelocity = (lateral - previous) / safeDelta
    const pitchStrength = Number.isFinite(bodyMotion.pitchStrength) ? bodyMotion.pitchStrength : 0.12
    const rollStrength = Number.isFinite(bodyMotion.rollStrength) ? bodyMotion.rollStrength : 0.035
    const yawStrength = Number.isFinite(bodyMotion.yawStrength) ? bodyMotion.yawStrength : 0.025
    const response = Number.isFinite(bodyMotion.response) ? Math.max(0.1, bodyMotion.response) : 7
    previousLateral.current = lateral

    if (!Number.isFinite(group.current.position.x)) group.current.position.x = 0
    if (!Number.isFinite(group.current.rotation.x)) group.current.rotation.x = 0
    if (!Number.isFinite(group.current.rotation.y)) group.current.rotation.y = 0
    if (!Number.isFinite(group.current.rotation.z)) group.current.rotation.z = 0

    const pitch = THREE.MathUtils.clamp((acceleration / 9.81) * pitchStrength, -0.2, 0.2)
    const roll = THREE.MathUtils.clamp(-lateralVelocity * rollStrength, -0.25, 0.25)
    const yaw = THREE.MathUtils.clamp(-lateralVelocity * yawStrength, -0.35, 0.35)
    group.current.position.x = THREE.MathUtils.damp(group.current.position.x, lateral * 0.72, 8, safeDelta)
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, pitch, response * 0.75, safeDelta)
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, yaw, response, safeDelta)
    group.current.rotation.z = THREE.MathUtils.damp(group.current.rotation.z, roll, response, safeDelta)
  })

  return (
    <group ref={group} name="player-car" position={[0, 0.08, 4.4]}>
      <Suspense fallback={<LoadingCar car={car} />}>
        <CarModel car={car} />
      </Suspense>
      <pointLight position={[0, 0.45, 1.7]} color={car.color} intensity={3.5} distance={6} onUpdate={enableCarLayer} />
    </group>
  )
}

function MovingWorld({ telemetryRef }: Pick<SceneProps, "telemetryRef">) {
  const sceneryNearZ = 18
  const sceneryFarZ = -235
  const sceneryLoopLength = sceneryNearZ - sceneryFarZ
  const roadMarkers = useRef<THREE.Group>(null)
  const speedLines = useRef<THREE.Group>(null)
  const roadLeft = useRef<THREE.InstancedMesh>(null)
  const roadRight = useRef<THREE.InstancedMesh>(null)
  const roadCenter = useRef<THREE.InstancedMesh>(null)
  const towerEven = useRef<THREE.InstancedMesh>(null)
  const towerOdd = useRef<THREE.InstancedMesh>(null)
  const bandsEven = useRef<THREE.InstancedMesh>(null)
  const bandsOdd = useRef<THREE.InstancedMesh>(null)
  const streakCyan = useRef<THREE.InstancedMesh>(null)
  const streakPink = useRef<THREE.InstancedMesh>(null)
  const streakCyanMaterial = useRef<THREE.MeshBasicMaterial>(null)
  const streakPinkMaterial = useRef<THREE.MeshBasicMaterial>(null)
  const transformRef = useRef(new THREE.Object3D())
  const towers = useMemo(() => Array.from({ length: 22 }, (_, i) => ({
    index: i,
    x: (i % 2 ? 1 : -1) * (8 + (i % 4) * 2.2),
    z: 8 - i * 11,
    height: 2.5 + ((i * 17) % 8),
  })), [])
  const streaks = useMemo(() => Array.from({ length: 20 }, (_, i) => ({
    index: i,
    x: ((i * 41) % 100) / 8 - 6.25,
    y: 0.6 + ((i * 29) % 50) / 18,
    z: 8 - i * 7.5,
  })), [])
  const evenTowers = useMemo(() => towers.filter((tower) => tower.index % 2 === 0), [towers])
  const oddTowers = useMemo(() => towers.filter((tower) => tower.index % 2 === 1), [towers])
  const cyanStreaks = useMemo(() => streaks.filter((streak) => streak.index % 3 !== 0), [streaks])
  const pinkStreaks = useMemo(() => streaks.filter((streak) => streak.index % 3 === 0), [streaks])

  useEffect(() => {
    const transform = transformRef.current
    const markerMeshes = [roadLeft.current, roadRight.current, roadCenter.current]
    if (markerMeshes.some((mesh) => !mesh)) return
    for (let i = 0; i < 20; i += 1) {
      transform.rotation.set(-Math.PI / 2, 0, 0)
      transform.scale.set(1, 1, 1)
      transform.position.set(-4.3, 0, 8 - i * 12)
      transform.updateMatrix()
      roadLeft.current!.setMatrixAt(i, transform.matrix)
      transform.position.x = 4.3
      transform.updateMatrix()
      roadRight.current!.setMatrixAt(i, transform.matrix)
      transform.position.x = 0
      transform.updateMatrix()
      roadCenter.current!.setMatrixAt(i, transform.matrix)
    }
    markerMeshes.forEach((mesh) => { if (mesh) mesh.instanceMatrix.needsUpdate = true })
  }, [])

  useEffect(() => {
    [towerEven.current, towerOdd.current, bandsEven.current, bandsOdd.current, streakCyan.current, streakPink.current]
      .forEach((mesh) => mesh?.instanceMatrix.setUsage(THREE.DynamicDrawUsage))
  }, [])

  const updateTowers = (list: typeof towers, body: THREE.InstancedMesh | null, bands: THREE.InstancedMesh | null, distance: number) => {
    if (!body || !bands) return
    const transform = transformRef.current
    list.forEach((tower, towerIndex) => {
      const z = ((tower.z + distance - sceneryFarZ) % sceneryLoopLength) + sceneryFarZ
      transform.rotation.set(0, 0, 0)
      transform.position.set(tower.x, tower.height / 2, z)
      transform.scale.set(1.5 + (tower.index % 3), tower.height, 1.5 + (tower.index % 2))
      transform.updateMatrix()
      body.setMatrixAt(towerIndex, transform.matrix)
      for (let band = 0; band < 3; band += 1) {
        transform.position.set(tower.x, 1 + band * 1.45, z + 0.81 + (tower.index % 2) * 0.5)
        transform.scale.set(0.7 + (tower.index % 3), 0.06, 0.03)
        transform.updateMatrix()
        bands.setMatrixAt(towerIndex * 3 + band, transform.matrix)
      }
    })
    body.instanceMatrix.needsUpdate = true
    bands.instanceMatrix.needsUpdate = true
  }

  const updateStreaks = (list: typeof streaks, mesh: THREE.InstancedMesh | null, intensity: number) => {
    if (!mesh) return
    const transform = transformRef.current
    list.forEach((streak, index) => {
      transform.rotation.set(0, 0, 0)
      transform.position.set(streak.x, streak.y, streak.z)
      transform.scale.set(0.025, 0.025, 1 + intensity * 7)
      transform.updateMatrix()
      mesh.setMatrixAt(index, transform.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }

  useFrame(() => {
    const telemetry = telemetryRef.current
    if (roadMarkers.current) roadMarkers.current.position.z = telemetry.distance % 12
    updateTowers(evenTowers, towerEven.current, bandsEven.current, telemetry.distance)
    updateTowers(oddTowers, towerOdd.current, bandsOdd.current, telemetry.distance)
    if (speedLines.current) {
      speedLines.current.position.z = telemetry.distance % 7.5
      const intensity = THREE.MathUtils.clamp((telemetry.speedMps - 25) / 45, 0, 1)
      updateStreaks(cyanStreaks, streakCyan.current, intensity)
      updateStreaks(pinkStreaks, streakPink.current, intensity)
      if (streakCyanMaterial.current) streakCyanMaterial.current.opacity = intensity * 0.55
      if (streakPinkMaterial.current) streakPinkMaterial.current.opacity = intensity * 0.55
    }
  })

  return (
    <>
      <mesh position={[0, -0.02, -105]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[14, 230]} />
        <meshStandardMaterial color="#181824" roughness={0.92} metalness={0.1} />
      </mesh>
      <mesh position={[0, -0.055, -105]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[80, 230]} />
        <meshStandardMaterial color="#07070c" roughness={1} />
      </mesh>
      <group ref={roadMarkers}>
        <instancedMesh ref={roadLeft} args={[undefined, undefined, 20]} frustumCulled={false}>
          <planeGeometry args={[0.12, 5.8]} /><meshBasicMaterial color="#18d7ff" toneMapped={false} />
        </instancedMesh>
        <instancedMesh ref={roadRight} args={[undefined, undefined, 20]} frustumCulled={false}>
          <planeGeometry args={[0.12, 5.8]} /><meshBasicMaterial color="#ff3d9a" toneMapped={false} />
        </instancedMesh>
        <instancedMesh ref={roadCenter} args={[undefined, undefined, 20]} frustumCulled={false}>
          <planeGeometry args={[0.06, 2.8]} /><meshBasicMaterial color="#d8f8ff" transparent opacity={0.7} toneMapped={false} />
        </instancedMesh>
      </group>
      <instancedMesh ref={towerEven} args={[undefined, undefined, evenTowers.length]} frustumCulled={false}>
        <boxGeometry /><meshStandardMaterial color="#1b1025" emissive="#26091d" emissiveIntensity={0.8} />
      </instancedMesh>
      <instancedMesh ref={towerOdd} args={[undefined, undefined, oddTowers.length]} frustumCulled={false}>
        <boxGeometry /><meshStandardMaterial color="#121326" emissive="#071b2a" emissiveIntensity={0.8} />
      </instancedMesh>
      <instancedMesh ref={bandsEven} args={[undefined, undefined, evenTowers.length * 3]} frustumCulled={false}>
        <boxGeometry /><meshBasicMaterial color="#ff3d9a" toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={bandsOdd} args={[undefined, undefined, oddTowers.length * 3]} frustumCulled={false}>
        <boxGeometry /><meshBasicMaterial color="#18d7ff" toneMapped={false} />
      </instancedMesh>
      <group ref={speedLines}>
        <instancedMesh ref={streakCyan} args={[undefined, undefined, cyanStreaks.length]} frustumCulled={false}>
          <boxGeometry />
          <meshBasicMaterial ref={streakCyanMaterial} color="#9dfcff" transparent opacity={0} depthWrite={false} toneMapped={false} />
        </instancedMesh>
        <instancedMesh ref={streakPink} args={[undefined, undefined, pinkStreaks.length]} frustumCulled={false}>
          <boxGeometry />
          <meshBasicMaterial ref={streakPinkMaterial} color="#ff84c1" transparent opacity={0} depthWrite={false} toneMapped={false} />
        </instancedMesh>
      </group>
    </>
  )
}

function CrispOverlay() {
  const { gl, scene, camera } = useThree()

  useFrame(() => renderCrispLayers(gl, scene, camera), 2)

  return null
}

const Scene = memo(function Scene({ car, telemetryRef, bodyMotionRef }: SceneProps) {
  return (
    <>
      <color attach="background" args={["#080713"]} />
      <fog attach="fog" args={["#15102d", 45, 180]} />
      <ambientLight intensity={0.55} onUpdate={enableCarLayer} />
      <hemisphereLight args={["#b8e7ff", "#16091c", 1.4]} onUpdate={enableCarLayer} />
      <directionalLight position={[4, 10, 6]} intensity={2.2} color="#dbeaff" onUpdate={enableCarLayer} />
      <MovingWorld telemetryRef={telemetryRef} />
      <HoverCar car={car} telemetryRef={telemetryRef} bodyMotionRef={bodyMotionRef} />
      <Float speed={1.2} rotationIntensity={0.05} floatIntensity={0.15}>
        <mesh position={[-19, 16, -90]} onUpdate={(mesh) => mesh.layers.set(SUN_LAYER)}>
          <sphereGeometry args={[8, 32, 32]} />
          <meshBasicMaterial color="#ff367f" toneMapped={false} />
        </mesh>
      </Float>
      <EffectComposer multisampling={0}>
        <SpeedMotionBlur telemetryRef={telemetryRef} tuningRef={bodyMotionRef} />
      </EffectComposer>
      <CrispOverlay />
    </>
  )
})

export const TrackScene = memo(function TrackScene({ car, telemetryRef, bodyMotionRef }: TrackSceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 4.2, 11.5], fov: 61 }}
      dpr={[1, 1.25]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      onCreated={({ scene, gl }) => {
        if (!new URLSearchParams(window.location.search).has("benchmark")) return
        ;(window as BenchmarkWindow).__torqueZeroBenchmark = { scene, renderer: gl }
      }}
    >
      <Scene car={car} telemetryRef={telemetryRef} bodyMotionRef={bodyMotionRef} />
    </Canvas>
  )
})
