import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { getApartment, getLayout, options } from '../config'
import type { GroupId, LayoutDef } from '../config/types'
import { getBounds, roomLabelPoint, type Bounds } from '../lib/geometry'
import { useCameraStore } from '../store/cameraStore'
import { useConfigStore } from '../store/configStore'
import { FloorMarkers } from './FloorMarkers'
import { Floors } from './Floors'
import { Furniture } from './Furniture'
import { Kitchen } from './Kitchen'
import { RoomLabelProjector } from './RoomLabels'
import { Walls } from './Walls'

function useOption(group: GroupId) {
  const id = useConfigStore((s) => s.selection[group])
  const list = options.groups[group].options
  return list.find((o) => o.id === id) ?? list[0]
}

/** В режиме «План» мебель сплющивается в контуры на полу, чтобы вид сверху читался как чертёж. */
function FlattenInPlan({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const scale = useRef(1)
  useFrame((_, dt) => {
    const target = useCameraStore.getState().mode === 'plan' ? 0.03 : 1
    scale.current += (target - scale.current) * Math.min(1, dt * 7)
    if (ref.current) ref.current.scale.y = scale.current
  })
  return (
    <group ref={ref} position={[0, 0.004, 0]}>
      {children}
    </group>
  )
}

/** Потолочная плита и встроенные споты над комнатами, появляющиеся только в режиме «Внутри». */
function InteriorCeiling({
  bounds,
  wallHeight,
  layout,
}: {
  bounds: Bounds
  wallHeight: number
  layout: LayoutDef
}) {
  const groupRef = useRef<THREE.Group>(null)
  const ceilingMatRef = useRef<THREE.MeshStandardMaterial>(null)
  const light1Ref = useRef<THREE.PointLight>(null)
  const light2Ref = useRef<THREE.PointLight>(null)
  const alphaRef = useRef(0)

  const spotMaterials = useMemo(
    () => ({
      trim: new THREE.MeshStandardMaterial({
        color: '#dedcd6',
        roughness: 0.42,
        metalness: 0.25,
        transparent: true,
        opacity: 0,
      }),
      diffuser: new THREE.MeshStandardMaterial({
        color: '#fff9ef',
        emissive: '#fff6e5',
        emissiveIntensity: 0,
        roughness: 0.3,
        transparent: true,
        opacity: 0,
      }),
    }),
    [],
  )

  useEffect(() => {
    return () => {
      spotMaterials.trim.dispose()
      spotMaterials.diffuser.dispose()
    }
  }, [spotMaterials])

  const spots = useMemo(
    () => layout.rooms.map((room) => ({ id: room.id, pos: roomLabelPoint(room) })),
    [layout],
  )

  const lightPositions = useMemo<[number, number, number][]>(() => {
    const y = wallHeight - 0.28
    if (bounds.w >= bounds.d) {
      return [
        [bounds.cx - bounds.w * 0.24, y, bounds.cz],
        [bounds.cx + bounds.w * 0.24, y, bounds.cz],
      ]
    }
    return [
      [bounds.cx, y, bounds.cz - bounds.d * 0.24],
      [bounds.cx, y, bounds.cz + bounds.d * 0.24],
    ]
  }, [bounds, wallHeight])

  useFrame((_, dt) => {
    const target = useCameraStore.getState().mode === 'inside' ? 1 : 0
    alphaRef.current += (target - alphaRef.current) * Math.min(1, dt * 7)
    const a = alphaRef.current

    if (groupRef.current) {
      groupRef.current.visible = a > 0.01
    }
    if (ceilingMatRef.current) {
      ceilingMatRef.current.opacity = a
    }
    spotMaterials.trim.opacity = a
    spotMaterials.diffuser.opacity = a
    spotMaterials.diffuser.emissiveIntensity = 1.3 * a
    if (light1Ref.current) light1Ref.current.intensity = 1.15 * a
    if (light2Ref.current) light2Ref.current.intensity = 1.15 * a
  })

  return (
    <group ref={groupRef} visible={false}>
      {/* потолок виден только снизу, сверху сквозь него видно квартиру */}
      <mesh position={[bounds.cx, wallHeight, bounds.cz]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[bounds.w, bounds.d]} />
        <meshStandardMaterial
          ref={ceilingMatRef}
          color="#f4f3ef"
          roughness={0.92}
          envMapIntensity={0.35}
          transparent
          opacity={0}
        />
      </mesh>

      {spots.map((spot) => (
        <group key={spot.id} position={[spot.pos[0], wallHeight, spot.pos[1]]}>
          <mesh position={[0, -0.004, 0]} material={spotMaterials.trim}>
            <cylinderGeometry args={[0.078, 0.078, 0.008, 20]} />
          </mesh>
          <mesh position={[0, -0.005, 0]} material={spotMaterials.diffuser}>
            <cylinderGeometry args={[0.054, 0.054, 0.01, 20]} />
          </mesh>
        </group>
      ))}

      <pointLight ref={light1Ref} position={lightPositions[0]} color="#fff4e0" intensity={0} distance={11} decay={1.4} />
      <pointLight ref={light2Ref} position={lightPositions[1]} color="#fff4e0" intensity={0} distance={11} decay={1.4} />
    </group>
  )
}

/** Вся квартира: геометрия из конфига, материалы из текущего выбора. */
export function Apartment() {
  const apartmentId = useConfigStore((s) => s.apartmentId)
  const layoutId = useConfigStore((s) => s.selection.layout)
  const apartment = getApartment(apartmentId)
  const layout = getLayout(apartment, layoutId)
  const bounds = useMemo(() => getBounds(apartment), [apartment])

  const floor = useOption('floor')
  const walls = useOption('walls')
  const doors = useOption('doors')
  const kitchenLayout = useOption('kitchenLayout')
  const kitchenFronts = useOption('kitchenFronts')

  return (
    <group>
      {/* двухъярусный подиум архитектурного макета под квартирой */}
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

      <InteriorCeiling bounds={bounds} wallHeight={apartment.wallHeight} layout={layout} />

      <Floors apartmentId={apartment.id} layout={layout} floor={floor} options={options} />
      <Walls apartment={apartment} layout={layout} wallColor={walls.color} doorColor={doors.color} />
      <FlattenInPlan>
        <Kitchen runs={layout.kitchen[kitchenLayout.id]?.runs ?? []} frontColor={kitchenFronts.color} />
        <Furniture items={layout.furniture} />
      </FlattenInPlan>
      <FloorMarkers layout={layout} />
      <RoomLabelProjector layout={layout} />
    </group>
  )
}
