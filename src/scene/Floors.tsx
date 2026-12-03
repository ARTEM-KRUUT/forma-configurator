import { useMemo } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { LayoutDef, OptionDef, OptionsConfig, RoomDef } from '../config/types'
import { getFloorPbrMaps } from '../lib/textures'
import { useCameraStore } from '../store/cameraStore'

/** Точка под курсором на полу в режиме «Внутри». Читается в FloorMarkers без ререндеров. */
export const floorHover: { point: THREE.Vector3 | null } = { point: null }

function RoomFloor({ room, color, texture }: { room: RoomDef; color: string; texture: 'planks' | 'tiles' }) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape()
    room.polygon.forEach(([x, z], i) => {
      // y фигуры = -z сцены: после поворота на -90° нормаль смотрит вверх
      if (i === 0) shape.moveTo(x, -z)
      else shape.lineTo(x, -z)
    })
    shape.closePath()
    return new THREE.ShapeGeometry(shape)
  }, [room])

  const maps = useMemo(() => getFloorPbrMaps(texture, color), [texture, color])

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    const { mode, moveTo } = useCameraStore.getState()
    if (mode !== 'inside') return
    e.stopPropagation()
    // если палец или мышь сдвинулись — это был поворот головы, а не клик
    if (e.delta > 6) return
    moveTo([e.point.x, e.point.z], 'floor')
  }

  const handleMove = (e: ThreeEvent<PointerEvent>) => {
    if (useCameraStore.getState().mode !== 'inside') return
    e.stopPropagation()
    floorHover.point = e.point.clone()
  }

  return (
    <mesh
      geometry={geometry}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
      onClick={handleClick}
      onPointerMove={handleMove}
      onPointerOut={() => {
        floorHover.point = null
      }}
    >
      <meshStandardMaterial
        map={maps.map}
        bumpMap={maps.bumpMap}
        bumpScale={texture === 'tiles' ? 0.008 : 0.005}
        roughnessMap={maps.roughnessMap}
        roughness={texture === 'tiles' ? 0.68 : 0.62}
        envMapIntensity={0.65}
      />
    </mesh>
  )
}

export function Floors({
  apartmentId,
  layout,
  floor,
  options,
}: {
  apartmentId: string
  layout: LayoutDef
  floor: OptionDef
  options: OptionsConfig
}) {
  return (
    <group>
      {layout.rooms.map((room) => (
        <RoomFloor
          key={`${apartmentId}:${layout.id}:${room.id}`}
          room={room}
          color={room.wet ? options.wetFloor.color : floor.color}
          texture={room.wet ? options.wetFloor.texture : (floor.texture ?? 'planks')}
        />
      ))}
    </group>
  )
}
