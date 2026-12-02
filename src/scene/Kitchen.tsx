import { useMemo } from 'react'
import * as THREE from 'three'
import type { KitchenRun } from '../config/types'
import { KITCHEN_DEPTH } from '../lib/geometry'

const MODULE = 0.62
const PLINTH = 0.08
const BASE_TOP = 0.86
const TOP_THICKNESS = 0.04
const UPPER_FROM = 1.45
const UPPER_TO = 2.15
const UPPER_DEPTH = 0.35

const worktop = new THREE.MeshStandardMaterial({ color: '#d8d5cd', roughness: 0.6 })
const backsplash = new THREE.MeshStandardMaterial({ color: '#e8e6df', roughness: 0.85 })
const dark = new THREE.MeshStandardMaterial({ color: '#2f3134', roughness: 0.5 })
const steel = new THREE.MeshStandardMaterial({ color: '#a9adb0', roughness: 0.35, metalness: 0.3 })
const box = new THREE.BoxGeometry(1, 1, 1)

interface Part {
  pos: [number, number, number]
  size: [number, number, number]
  material: 'front' | 'worktop' | 'backsplash' | 'dark' | 'steel'
}

/** Детали одного ряда в локальных координатах: x — вдоль стены, z — от стены в комнату. */
function runParts(length: number, primary: boolean): Part[] {
  const parts: Part[] = []
  const count = Math.max(1, Math.round(length / MODULE))
  const m = length / count
  const gap = 0.008
  // в основном ряду последний модуль — высокая колонна под холодильник
  const tallIndex = primary && count >= 3 ? count - 1 : -1
  const lowLength = tallIndex >= 0 ? m * tallIndex : length

  for (let i = 0; i < count; i++) {
    const x = m * (i + 0.5)
    if (i === tallIndex) {
      parts.push({
        pos: [x, (PLINTH + UPPER_TO) / 2, KITCHEN_DEPTH / 2],
        size: [m - gap, UPPER_TO - PLINTH, KITCHEN_DEPTH],
        material: 'front',
      })
      parts.push({ pos: [x - m * 0.32, 1.1, KITCHEN_DEPTH + 0.012], size: [0.02, 0.5, 0.02], material: 'dark' })
      continue
    }
    parts.push({
      pos: [x, (PLINTH + BASE_TOP) / 2, KITCHEN_DEPTH / 2],
      size: [m - gap, BASE_TOP - PLINTH, KITCHEN_DEPTH],
      material: 'front',
    })
    parts.push({
      pos: [x, BASE_TOP - 0.07, KITCHEN_DEPTH + 0.012],
      size: [m * 0.5, 0.016, 0.02],
      material: 'dark',
    })
    parts.push({
      pos: [x, (UPPER_FROM + UPPER_TO) / 2, UPPER_DEPTH / 2],
      size: [m - gap, UPPER_TO - UPPER_FROM, UPPER_DEPTH],
      material: 'front',
    })
  }

  // цоколь, столешница и фартук одной деталью на весь низкий участок
  parts.push({
    pos: [lowLength / 2, PLINTH / 2, KITCHEN_DEPTH / 2 - 0.03],
    size: [lowLength, PLINTH, KITCHEN_DEPTH - 0.06],
    material: 'dark',
  })
  parts.push({
    pos: [lowLength / 2, BASE_TOP + TOP_THICKNESS / 2, (KITCHEN_DEPTH + 0.02) / 2],
    size: [lowLength, TOP_THICKNESS, KITCHEN_DEPTH + 0.02],
    material: 'worktop',
  })
  parts.push({
    pos: [lowLength / 2, (BASE_TOP + TOP_THICKNESS + UPPER_FROM) / 2, 0.009],
    size: [lowLength, UPPER_FROM - (BASE_TOP + TOP_THICKNESS), 0.018],
    material: 'backsplash',
  })

  if (primary && count >= 2) {
    const y = BASE_TOP + TOP_THICKNESS + 0.006
    parts.push({ pos: [m * 0.5, y, KITCHEN_DEPTH / 2], size: [m * 0.7, 0.012, 0.42], material: 'steel' })
    parts.push({
      pos: [m * 0.5, BASE_TOP + TOP_THICKNESS + 0.12, KITCHEN_DEPTH / 2 - 0.17],
      size: [0.028, 0.24, 0.028],
      material: 'steel',
    })
    parts.push({
      pos: [m * 0.5, BASE_TOP + TOP_THICKNESS + 0.23, KITCHEN_DEPTH / 2 - 0.1],
      size: [0.024, 0.024, 0.15],
      material: 'steel',
    })
    parts.push({
      pos: [m * 0.5, BASE_TOP + TOP_THICKNESS + 0.205, KITCHEN_DEPTH / 2 - 0.035],
      size: [0.022, 0.035, 0.022],
      material: 'steel',
    })
    parts.push({ pos: [m * 1.5, y, KITCHEN_DEPTH / 2], size: [m * 0.8, 0.012, 0.48], material: 'dark' })
  }
  return parts
}

function Run({ run, primary, front }: { run: KitchenRun; primary: boolean; front: THREE.Material }) {
  const { parts, angle, flip } = useMemo(() => {
    const dx = run.to[0] - run.from[0]
    const dz = run.to[1] - run.from[1]
    const a = Math.atan2(-dz, dx)
    // локальная ось z после поворота; если она смотрит в стену — зеркалим
    const localZ = [Math.sin(a), Math.cos(a)]
    const dot = localZ[0] * run.facing[0] + localZ[1] * run.facing[1]
    return { parts: runParts(Math.hypot(dx, dz), primary), angle: a, flip: dot < 0 ? -1 : 1 }
  }, [run, primary])

  const materials = { front, worktop, backsplash, dark, steel }

  return (
    <group position={[run.from[0], 0, run.from[1]]} rotation={[0, angle, 0]}>
      {parts.map((p, i) => (
        <mesh
          key={i}
          geometry={box}
          material={materials[p.material]}
          position={[p.pos[0], p.pos[1], p.pos[2] * flip]}
          scale={p.size}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  )
}

export function Kitchen({ runs, frontColor }: { runs: KitchenRun[]; frontColor: string }) {
  const front = useMemo(
    () => new THREE.MeshStandardMaterial({ color: frontColor, roughness: 0.55 }),
    [frontColor],
  )
  return (
    <group onClick={(e) => e.stopPropagation()} onPointerMove={(e) => e.stopPropagation()}>
      {runs.map((run, i) => (
        <Run key={i} run={run} primary={i === 0} front={front} />
      ))}
    </group>
  )
}
