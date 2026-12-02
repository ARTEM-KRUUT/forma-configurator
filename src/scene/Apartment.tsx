import { useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { getApartment, getLayout, options } from '../config'
import type { GroupId } from '../config/types'
import { getBounds } from '../lib/geometry'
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
        <meshStandardMaterial color="#d6d8d4" roughness={0.95} />
      </mesh>
      <mesh position={[bounds.cx, -0.3, bounds.cz]}>
        <boxGeometry args={[bounds.w + 0.35, 0.12, bounds.d + 0.35]} />
        <meshStandardMaterial color="#adb1ae" roughness={1} />
      </mesh>

      {/* потолок виден только снизу, сверху сквозь него видно квартиру */}
      <mesh position={[bounds.cx, apartment.wallHeight, bounds.cz]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[bounds.w, bounds.d]} />
        <meshStandardMaterial color="#f6f6f4" roughness={1} />
      </mesh>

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
