import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { LayoutDef } from '../config/types'
import { useCameraStore } from '../store/cameraStore'
import { floorHover } from './Floors'

export const ACCENT = '#1E5FA8'
const ignoreRaycast = () => null

/**
 * Подсказки для перемещения в режиме «Внутри»:
 * кольцо под курсором («сюда можно встать») и метки в соседних комнатах.
 */
export function FloorMarkers({ layout }: { layout: LayoutDef }) {
  const mode = useCameraStore((s) => s.mode)
  const roomId = useCameraStore((s) => s.roomId)
  const ring = useRef<THREE.Mesh>(null)

  useEffect(() => {
    if (mode !== 'inside') {
      floorHover.point = null
      document.body.style.cursor = ''
    }
  }, [mode])

  useFrame(() => {
    const mesh = ring.current
    if (!mesh) return
    const p = floorHover.point
    if (mode === 'inside' && p) {
      mesh.visible = true
      mesh.position.set(p.x, 0.02, p.z)
    } else {
      mesh.visible = false
    }
  })

  return (
    <group>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false} raycast={ignoreRaycast}>
        <ringGeometry args={[0.15, 0.21, 40]} />
        <meshBasicMaterial color={ACCENT} transparent opacity={0.9} depthWrite={false} />
      </mesh>

      {mode === 'inside' &&
        layout.rooms
          .filter((room) => room.id !== roomId)
          .map((room) => (
            <group
              key={room.id}
              position={[room.viewpoint[0], 0.015, room.viewpoint[1]]}
              rotation={[-Math.PI / 2, 0, 0]}
              onClick={(e) => {
                e.stopPropagation()
                if (e.delta > 6) return
                useCameraStore.getState().goToRoom(room.id, 'marker')
              }}
              onPointerOver={() => {
                document.body.style.cursor = 'pointer'
              }}
              onPointerOut={() => {
                document.body.style.cursor = ''
              }}
            >
              <mesh>
                <circleGeometry args={[0.3, 40]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
              </mesh>
              <mesh position={[0, 0, 0.002]}>
                <ringGeometry args={[0.3, 0.36, 40]} />
                <meshBasicMaterial color={ACCENT} />
              </mesh>
              <mesh position={[0, 0, 0.003]}>
                <circleGeometry args={[0.09, 24]} />
                <meshBasicMaterial color={ACCENT} />
              </mesh>
            </group>
          ))}
    </group>
  )
}
