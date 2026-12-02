import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { LayoutDef } from '../config/types'
import { roomLabelPoint } from '../lib/geometry'

/**
 * Реестр DOM-подписей комнат. Сами кнопки рисует ui/RoomLabelsOverlay поверх канваса,
 * а проектор внутри сцены каждый кадр двигает их в нужное место экрана.
 */
export const labelElements = new Map<string, HTMLElement>()

const v = new THREE.Vector3()

export function RoomLabelProjector({ layout }: { layout: LayoutDef }) {
  useFrame(({ camera, size }) => {
    for (const room of layout.rooms) {
      const el = labelElements.get(room.id)
      if (!el) continue
      const [x, z] = roomLabelPoint(room)
      v.set(x, 0.3, z).project(camera)
      const visible = v.z > -1 && v.z < 1
      el.style.opacity = visible ? '1' : '0'
      el.style.transform = `translate(-50%, -50%) translate(${((v.x + 1) / 2) * size.width}px, ${
        ((1 - v.y) / 2) * size.height
      }px)`
    }
  })
  return null
}
