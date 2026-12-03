import { useEffect, useMemo, useState } from 'react'
import { OrbitControls } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { apartmentList, getApartment, options } from '../config'
import { getBounds } from '../lib/geometry'
import { calcPrice, formatPrice } from '../lib/price'
import { useCameraStore } from '../store/cameraStore'
import { useConfigStore } from '../store/configStore'
import { Floors } from './Floors'
import { Furniture } from './Furniture'
import { Kitchen } from './Kitchen'
import { Walls } from './Walls'

function PbrEnvironment() {
  const { gl, scene } = useThree()

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    pmrem.compileEquirectangularShader()
    const envScene = new RoomEnvironment()
    const envRT = pmrem.fromScene(envScene, 0.04)
    const prevEnv = scene.environment
    const prevIntensity = scene.environmentIntensity

    scene.environment = envRT.texture
    scene.environmentIntensity = 0.55

    return () => {
      if (scene.environment === envRT.texture) {
        scene.environment = prevEnv
        scene.environmentIntensity = prevIntensity
      }
      envRT.dispose()
      envScene.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])

  return null
}

export function HeroShowcase3D({ className = '' }: { className?: string }) {
  const [aptId, setAptId] = useState('two-room-55')
  const [pkgId, setPkgId] = useState('warm')

  // Walls and Floors read camera mode from cameraStore; ensure overview mode for the hero showcase.
  useEffect(() => {
    if (useCameraStore.getState().mode !== 'overview') {
      useCameraStore.setState({ mode: 'overview', roomId: null, notice: null })
    }
  }, [])

  const apt = getApartment(aptId)
  const layout = apt.layouts[0]
  const pkg = options.packages.find((p) => p.id === pkgId) ?? options.packages[0]
  const bounds = useMemo(() => getBounds(apt), [apt])

  const floorOpt = options.groups.floor.options.find((o) => o.id === pkg.floor) ?? options.groups.floor.options[0]
  const wallsOpt = options.groups.walls.options.find((o) => o.id === pkg.walls) ?? options.groups.walls.options[0]
  const doorsOpt = options.groups.doors.options.find((o) => o.id === pkg.doors) ?? options.groups.doors.options[0]
  const kitchenLayout = options.groups.kitchenLayout.options[0]
  const kitchenFronts = options.groups.kitchenFronts.options[0]

  const price = useMemo(
    () =>
      calcPrice(apt, options, {
        layout: layout.id,
        floor: pkg.floor,
        walls: pkg.walls,
        doors: pkg.doors,
        kitchenLayout: kitchenLayout.id,
        kitchenFronts: kitchenFronts.id,
      }),
    [apt, layout.id, pkg.floor, pkg.walls, pkg.doors, kitchenLayout.id, kitchenFronts.id],
  )

  const ringInner = Math.max(bounds.w, bounds.d) * 0.62
  const ringOuter = Math.max(bounds.w, bounds.d) * 0.635

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-line bg-[#efede8] shadow-[0_20px_50px_rgba(13,27,42,0.10)] ${className}`}
    >
      <Canvas
        shadows="soft"
        dpr={[1, 2]}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        camera={{ fov: 38, near: 0.1, far: 100, position: [11.5, 10, 12.5] }}
        style={{ touchAction: 'none' }}
      >
        <color attach="background" args={['#efede8']} />
        <PbrEnvironment />
        <ambientLight intensity={0.22} />
        <hemisphereLight args={['#fffaf2', '#cbc5b9', 0.58]} />
        <directionalLight
          castShadow
          position={[9, 15, 11]}
          intensity={1.45}
          color="#fff2dc"
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
          shadow-camera-left={-12}
          shadow-camera-right={12}
          shadow-camera-top={12}
          shadow-camera-bottom={-12}
          shadow-camera-near={1}
          shadow-camera-far={40}
        />
        <directionalLight position={[-8, 9, -7]} intensity={0.42} color="#e5eef8" />

        <group key={apt.id} position={[-bounds.cx, 0, -bounds.cz]}>
          <mesh position={[bounds.cx, -0.125, bounds.cz]} receiveShadow>
            <boxGeometry args={[bounds.w + 0.65, 0.22, bounds.d + 0.65]} />
            <meshStandardMaterial color="#dcdad3" roughness={0.88} envMapIntensity={0.35} />
          </mesh>
          <mesh position={[bounds.cx, -0.24, bounds.cz]}>
            <boxGeometry args={[bounds.w + 0.45, 0.02, bounds.d + 0.45]} />
            <meshStandardMaterial color="#9da09b" roughness={0.88} envMapIntensity={0.3} />
          </mesh>
          <mesh position={[bounds.cx, -0.3, bounds.cz]}>
            <boxGeometry args={[bounds.w + 0.35, 0.12, bounds.d + 0.35]} />
            <meshStandardMaterial color="#b6b8b3" roughness={0.88} envMapIntensity={0.3} />
          </mesh>

          <Floors apartmentId={apt.id} layout={layout} floor={floorOpt} options={options} />
          <Walls apartment={apt} layout={layout} wallColor={wallsOpt.color} doorColor={doorsOpt.color} />
          <Kitchen runs={layout.kitchen[kitchenLayout.id]?.runs ?? []} frontColor={kitchenFronts.color} />
          <Furniture items={layout.furniture} />
        </group>

        <mesh position={[0, -0.37, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[ringInner, ringOuter, 72]} />
          <meshBasicMaterial color="#c5c2ba" transparent opacity={0.45} />
        </mesh>

        <OrbitControls
          makeDefault
          autoRotate
          autoRotateSpeed={0.55}
          enablePan={false}
          enableZoom={false}
          minPolarAngle={0.35}
          maxPolarAngle={1.25}
          target={[0, 0.7, 0]}
        />
      </Canvas>

      {/* Top HUD pill */}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2 sm:inset-x-4 sm:top-4">
        <span className="rounded-lg border border-line/80 bg-white/92 px-3 py-1.5 text-xs font-medium text-muted shadow-xs backdrop-blur-md">
          Живой 3D-макет · покрутите мышью
        </span>
      </div>

      {/* Bottom frosted-glass controls */}
      <div className="pointer-events-auto absolute inset-x-3 bottom-3 rounded-xl border border-line bg-white/95 p-3 shadow-[0_8px_24px_rgba(13,27,42,0.06)] sm:inset-x-4 sm:bottom-4">
        <div className="flex flex-wrap gap-1.5">
          {apartmentList.map((item) => {
            const active = item.id === apt.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAptId(item.id)}
                className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  active
                    ? 'bg-navy text-white'
                    : 'bg-surface/90 text-ink hover:bg-accent-soft hover:text-accent'
                }`}
              >
                {item.title.replace(' квартира', '')} · {Math.round(item.area)} м²
              </button>
            )
          })}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {options.packages.map((p) => {
              const active = p.id === pkg.id
              const pFloor = options.groups.floor.options.find((o) => o.id === p.floor)?.color ?? '#ccc'
              const pWalls = options.groups.walls.options.find((o) => o.id === p.walls)?.color ?? '#eee'
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPkgId(p.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    active
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-white/80 text-ink hover:border-muted/60'
                  }`}
                >
                  <span className="inline-flex items-center -space-x-1" aria-hidden="true">
                    <span
                      className="size-2.5 rounded-full border border-black/15"
                      style={{ backgroundColor: pFloor }}
                    />
                    <span
                      className="size-2.5 rounded-full border border-black/15"
                      style={{ backgroundColor: pWalls }}
                    />
                  </span>
                  {p.title}
                </button>
              )
            })}
          </div>

          <div className="ml-auto flex items-center gap-3">
            <div className="text-right">
              <span className="block text-[11px] text-muted">
                Ремонт под ключ
              </span>
              <span className="text-[14px] font-semibold tabular-nums text-ink sm:text-[15px]">
                от {formatPrice(price.total)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => useConfigStore.getState().openPreset(apt.id, layout.id, pkg.id)}
              className="h-9 cursor-pointer rounded-lg bg-navy px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-navy-light"
            >
              Собрать в 3D
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
