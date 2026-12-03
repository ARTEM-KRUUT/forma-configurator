import { useMemo } from 'react'
import * as THREE from 'three'
import type { FurnitureDef, FurnitureType } from '../config/types'

/**
 * Мебель собрана из боксов. Она нужна только для масштаба и ориентации,
 * поэтому нейтральная и не настраивается.
 */

const box = new THREE.BoxGeometry(1, 1, 1)
const materials = {
  fabric: new THREE.MeshStandardMaterial({ color: '#b5b0a6', roughness: 0.92, envMapIntensity: 0.3 }),
  linen: new THREE.MeshStandardMaterial({ color: '#ecebe6', roughness: 0.92, envMapIntensity: 0.3 }),
  accent: new THREE.MeshStandardMaterial({ color: '#9c988e', roughness: 0.92, envMapIntensity: 0.3 }),
  wood: new THREE.MeshStandardMaterial({ color: '#c2ad90', roughness: 0.65, envMapIntensity: 0.45 }),
  white: new THREE.MeshStandardMaterial({ color: '#f1f0ed', roughness: 0.88, envMapIntensity: 0.32 }),
  ceramic: new THREE.MeshStandardMaterial({ color: '#f4f4f1', roughness: 0.22, envMapIntensity: 0.7 }),
  cabinet: new THREE.MeshStandardMaterial({ color: '#d5cfc3', roughness: 0.65, envMapIntensity: 0.4 }),
  grey: new THREE.MeshStandardMaterial({ color: '#8d9093', roughness: 0.52, envMapIntensity: 0.45 }),
  dark: new THREE.MeshStandardMaterial({ color: '#45484c', roughness: 0.55, envMapIntensity: 0.4 }),
  metal: new THREE.MeshStandardMaterial({
    color: '#d2d6da',
    roughness: 0.18,
    metalness: 0.88,
    envMapIntensity: 1.1,
  }),
  mirror: new THREE.MeshStandardMaterial({
    color: '#dce7ec',
    roughness: 0.06,
    metalness: 0.65,
    envMapIntensity: 1.3,
  }),
}

interface Part {
  pos: [number, number, number]
  size: [number, number, number]
  material: keyof typeof materials
}

/** Детали в локальных координатах: центр в основании, перед предмета смотрит по +z. */
function buildParts(type: FurnitureType, [w, d, h]: [number, number, number]): Part[] {
  switch (type) {
    case 'bed':
      return [
        { pos: [0, h * 0.28, 0], size: [w, h * 0.56, d], material: 'wood' },
        { pos: [0, h * 0.75, 0.03], size: [w - 0.08, h * 0.38, d - 0.1], material: 'linen' },
        { pos: [0, h * 0.77, d * 0.18], size: [w - 0.05, h * 0.4, d * 0.44], material: 'accent' },
        { pos: [0, h * 0.95, -d / 2 + 0.03], size: [w, h * 1.9, 0.06], material: 'wood' },
        { pos: [-w * 0.23, h * 0.94 + 0.05, -d / 2 + 0.28], size: [w * 0.36, 0.1, 0.32], material: 'white' },
        { pos: [w * 0.23, h * 0.94 + 0.05, -d / 2 + 0.28], size: [w * 0.36, 0.1, 0.32], material: 'white' },
      ]
    case 'sofa': {
      const footH = Math.min(0.06, h * 0.1)
      const bodyH = h - footH
      const armW = Math.min(0.16, w * 0.12)
      const innerW = w - armW * 2
      const cushionW = (innerW - 0.016) / 2
      const seatH = bodyH * 0.22
      const seatY = footH + bodyH * 0.28 + seatH / 2
      const feet: Part[] = [-1, 1].flatMap((sx) =>
        [-1, 1].map<Part>((sz) => ({
          pos: [sx * (w / 2 - 0.12), footH / 2, sz * (d / 2 - 0.12)],
          size: [0.05, footH, 0.05],
          material: 'dark',
        })),
      )
      const seatCushions: Part[] = [-1, 1].map((sx) => ({
        pos: [sx * (cushionW / 2 + 0.008), seatY, 0.08],
        size: [cushionW, seatH, d - 0.2],
        material: 'fabric',
      }))
      const backCushions: Part[] = [-1, 1].map((sx) => ({
        pos: [sx * (cushionW / 2 + 0.008), footH + bodyH * 0.72, -d / 2 + 0.22],
        size: [cushionW, bodyH * 0.44, 0.13],
        material: 'fabric',
      }))
      return [
        ...feet,
        { pos: [0, footH + bodyH * 0.14, 0], size: [w - 0.04, bodyH * 0.28, d - 0.02], material: 'fabric' },
        ...seatCushions,
        { pos: [0, footH + bodyH * 0.5, -d / 2 + 0.08], size: [w, bodyH, 0.16], material: 'fabric' },
        ...backCushions,
        { pos: [-w / 2 + armW / 2, footH + bodyH * 0.34, 0], size: [armW, bodyH * 0.68, d], material: 'fabric' },
        { pos: [w / 2 - armW / 2, footH + bodyH * 0.34, 0], size: [armW, bodyH * 0.68, d], material: 'fabric' },
      ]
    }
    case 'table': {
      const leg = 0.05
      const legs: Part[] = [-1, 1].flatMap((sx) =>
        [-1, 1].map<Part>((sz) => ({
          pos: [sx * (w / 2 - 0.06), (h - 0.04) / 2, sz * (d / 2 - 0.06)],
          size: [leg, h - 0.04, leg],
          material: 'grey',
        })),
      )
      const chairs: Part[] = []
      if (h >= 0.7) {
        if (w >= d) {
          for (const sz of [-1, 1]) {
            const seatZ = sz * (d / 2 - 0.13)
            chairs.push(
              { pos: [0, 0.44, seatZ], size: [0.38, 0.032, 0.34], material: 'wood' },
              { pos: [0, 0.63, sz * (d / 2 + 0.025)], size: [0.38, 0.36, 0.03], material: 'wood' },
            )
            for (const cx of [-1, 1]) {
              for (const cz of [-1, 1]) {
                chairs.push({
                  pos: [cx * 0.16, 0.215, seatZ + cz * 0.14],
                  size: [0.028, 0.43, 0.028],
                  material: 'grey',
                })
              }
            }
          }
        } else {
          for (const sx of [-1, 1]) {
            const seatX = sx * (w / 2 - 0.13)
            chairs.push(
              { pos: [seatX, 0.44, 0], size: [0.34, 0.032, 0.38], material: 'wood' },
              { pos: [sx * (w / 2 + 0.025), 0.63, 0], size: [0.03, 0.36, 0.38], material: 'wood' },
            )
            for (const cx of [-1, 1]) {
              for (const cz of [-1, 1]) {
                chairs.push({
                  pos: [seatX + cx * 0.14, 0.215, cz * 0.16],
                  size: [0.028, 0.43, 0.028],
                  material: 'grey',
                })
              }
            }
          }
        }
      }
      return [{ pos: [0, h - 0.02, 0], size: [w, 0.04, d], material: 'wood' }, ...legs, ...chairs]
    }
    case 'cabinet': {
      const plinth = 0.06
      const bodyH = h - plinth
      const handleY = Math.min(h - 0.15, Math.max(plinth + 0.3, h * 0.52))
      const handleH = Math.min(0.32, bodyH * 0.25)
      return [
        { pos: [0, plinth / 2, -0.015], size: [w - 0.02, plinth, d - 0.03], material: 'dark' },
        { pos: [0, plinth + bodyH / 2, 0], size: [w, bodyH, d], material: 'cabinet' },
        { pos: [0, plinth + bodyH / 2, d / 2 + 0.002], size: [0.008, bodyH - 0.02, 0.004], material: 'dark' },
        { pos: [-0.05, handleY, d / 2 + 0.01], size: [0.014, handleH, 0.02], material: 'dark' },
        { pos: [0.05, handleY, d / 2 + 0.01], size: [0.014, handleH, 0.02], material: 'dark' },
      ]
    }
    case 'bathtub': {
      const wallT = 0.07
      const baseH = h * 0.24
      const wallH = h - baseH
      const wallY = baseH + wallH / 2
      const tapParts: Part[] =
        w >= d
          ? [
              { pos: [-w / 2 + wallT / 2, h + 0.05, 0], size: [0.035, 0.1, 0.035], material: 'metal' },
              { pos: [-w / 2 + wallT / 2 + 0.045, h + 0.09, 0], size: [0.11, 0.024, 0.028], material: 'metal' },
            ]
          : [
              { pos: [0, h + 0.05, -d / 2 + wallT / 2], size: [0.035, 0.1, 0.035], material: 'metal' },
              { pos: [0, h + 0.09, -d / 2 + wallT / 2 + 0.045], size: [0.028, 0.024, 0.11], material: 'metal' },
            ]
      return [
        { pos: [0, baseH / 2, 0], size: [w, baseH, d], material: 'ceramic' },
        { pos: [0, baseH + 0.004, 0], size: [w - wallT * 2, 0.008, d - wallT * 2], material: 'grey' },
        { pos: [0, wallY, -d / 2 + wallT / 2], size: [w, wallH, wallT], material: 'ceramic' },
        { pos: [0, wallY, d / 2 - wallT / 2], size: [w, wallH, wallT], material: 'ceramic' },
        { pos: [-w / 2 + wallT / 2, wallY, 0], size: [wallT, wallH, d - wallT * 2], material: 'ceramic' },
        { pos: [w / 2 - wallT / 2, wallY, 0], size: [wallT, wallH, d - wallT * 2], material: 'ceramic' },
        ...tapParts,
      ]
    }
    case 'toilet':
      return [
        { pos: [0, h * 0.44, 0.09], size: [w * 0.88, h * 0.88, d - 0.2], material: 'ceramic' },
        { pos: [0, h * 0.91, 0.09], size: [w * 0.92, h * 0.08, d - 0.18], material: 'ceramic' },
        { pos: [0, h * 0.95, -d / 2 + 0.09], size: [w, h * 1.9, 0.18], material: 'ceramic' },
        { pos: [0, h * 1.9 + 0.008, -d / 2 + 0.09], size: [0.045, 0.016, 0.045], material: 'metal' },
      ]
    case 'sink':
      return [
        { pos: [0, h / 2, 0], size: [w, h, d], material: 'wood' },
        { pos: [0, h + 0.02, 0], size: [w, 0.04, d], material: 'ceramic' },
        { pos: [0, h + 0.043, 0.02], size: [w * 0.62, 0.006, d * 0.54], material: 'grey' },
        { pos: [0, h + 0.085, -d / 2 + 0.06], size: [0.025, 0.09, 0.025], material: 'metal' },
        { pos: [0, h + 0.125, -d / 2 + 0.1], size: [0.024, 0.02, 0.09], material: 'metal' },
        { pos: [0, 1.365, -d / 2 + 0.015], size: [w * 0.88, 0.63, 0.02], material: 'mirror' },
      ]
  }
}

function Item({ item }: { item: FurnitureDef }) {
  const parts = useMemo(() => buildParts(item.type, item.size), [item])
  return (
    <group
      position={[item.at[0], 0, item.at[1]]}
      rotation={[0, ((item.rotation ?? 0) * Math.PI) / 180, 0]}
    >
      {parts.map((p, i) => (
        <mesh
          key={i}
          geometry={box}
          material={materials[p.material]}
          position={p.pos}
          scale={p.size}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  )
}

export function Furniture({ items }: { items: FurnitureDef[] }) {
  return (
    <group onClick={(e) => e.stopPropagation()} onPointerMove={(e) => e.stopPropagation()}>
      {items.map((item, i) => (
        <Item key={i} item={item} />
      ))}
    </group>
  )
}
