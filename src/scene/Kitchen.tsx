import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { KitchenRun } from '../config/types'
import { KITCHEN_DEPTH } from '../lib/geometry'

const MODULE = 0.62
const PLINTH = 0.08
const BASE_TOP = 0.86
const TOP_THICKNESS = 0.04
const WORKTOP_TOP = BASE_TOP + TOP_THICKNESS
const WORKTOP_DEPTH = KITCHEN_DEPTH + 0.025
const UPPER_FROM = 1.45
const UPPER_TO = 2.15
const UPPER_DEPTH = 0.35

const worktop = new THREE.MeshStandardMaterial({
  color: '#dcd9d0',
  roughness: 0.32,
  envMapIntensity: 0.7,
})
const backsplash = new THREE.MeshStandardMaterial({
  color: '#e8e6df',
  roughness: 0.55,
  envMapIntensity: 0.45,
})
const dark = new THREE.MeshStandardMaterial({
  color: '#25272a',
  roughness: 0.65,
  envMapIntensity: 0.35,
})
const handleMat = new THREE.MeshStandardMaterial({
  color: '#323539',
  roughness: 0.28,
  metalness: 0.75,
  envMapIntensity: 0.9,
})
const steel = new THREE.MeshStandardMaterial({
  color: '#c2c6ca',
  roughness: 0.24,
  metalness: 0.82,
  envMapIntensity: 1.0,
})
const chrome = new THREE.MeshStandardMaterial({
  color: '#d8dce0',
  roughness: 0.16,
  metalness: 0.9,
  envMapIntensity: 1.15,
})
const cooktopMat = new THREE.MeshStandardMaterial({
  color: '#191b1e',
  roughness: 0.12,
  metalness: 0.15,
  envMapIntensity: 0.95,
})
const burnerMat = new THREE.MeshStandardMaterial({
  color: '#63686f',
  emissive: '#3e180f',
  emissiveIntensity: 0.4,
  roughness: 0.35,
})
const ledMat = new THREE.MeshStandardMaterial({
  color: '#fff4de',
  emissive: '#ffe7bd',
  emissiveIntensity: 1.6,
  roughness: 0.25,
})

const box = new THREE.BoxGeometry(1, 1, 1)

type MaterialKey =
  | 'front'
  | 'worktop'
  | 'backsplash'
  | 'dark'
  | 'handle'
  | 'steel'
  | 'chrome'
  | 'cooktop'
  | 'led'

interface BoxPart {
  pos: [number, number, number]
  size: [number, number, number]
  material: MaterialKey
}

interface SinkSpec {
  cx: number
  cz: number
  w: number
  d: number
  bowlDepth: number
  faucetZ: number
}

interface CooktopSpec {
  cx: number
  cz: number
  w: number
  d: number
  burners: { dx: number; dz: number; radius: number }[]
}

interface BuiltRun {
  parts: BoxPart[]
  sink: SinkSpec | null
  cooktop: CooktopSpec | null
}

/** Детали одного ряда в локальных координатах: x — вдоль стены, z — от стены в комнату. */
function buildRun(length: number, primary: boolean): BuiltRun {
  const parts: BoxPart[] = []
  const count = Math.max(1, Math.round(length / MODULE))
  const m = length / count
  const gap = 0.008
  // в основном ряду последний модуль — высокая колонна под холодильник
  const tallIndex = primary && count >= 3 ? count - 1 : -1
  const lowLength = tallIndex >= 0 ? m * tallIndex : length
  const hasAppliances = primary && count >= 2

  const sinkW = Math.min(m * 0.68, 0.5)
  const sinkD = 0.4
  const bowlDepth = 0.13
  const sinkCx = m * 0.5
  const sinkCz = KITCHEN_DEPTH / 2

  for (let i = 0; i < count; i++) {
    const x = m * (i + 0.5)
    if (i === tallIndex) {
      // Колонна холодильника со швом между камерами и вертикальной ручкой
      const splitY = 0.88
      parts.push({
        pos: [x, (PLINTH + splitY - 0.004) / 2, KITCHEN_DEPTH / 2],
        size: [m - gap, splitY - 0.004 - PLINTH, KITCHEN_DEPTH],
        material: 'front',
      })
      parts.push({
        pos: [x, (splitY + 0.004 + UPPER_TO) / 2, KITCHEN_DEPTH / 2],
        size: [m - gap, UPPER_TO - (splitY + 0.004), KITCHEN_DEPTH],
        material: 'front',
      })
      parts.push({
        pos: [x, PLINTH / 2, KITCHEN_DEPTH / 2 - 0.025],
        size: [m - gap, PLINTH, KITCHEN_DEPTH - 0.05],
        material: 'dark',
      })
      parts.push({ pos: [x - m * 0.34, 1.32, KITCHEN_DEPTH + 0.012], size: [0.016, 0.48, 0.018], material: 'handle' })
      parts.push({ pos: [x - m * 0.34, 0.62, KITCHEN_DEPTH + 0.012], size: [0.016, 0.3, 0.018], material: 'handle' })
      continue
    }

    if (hasAppliances && i === 0) {
      // Под мойкой оставляем нишу сверху для глубокой чаши
      const lowerH = BASE_TOP - bowlDepth - PLINTH
      parts.push({
        pos: [x, PLINTH + lowerH / 2, KITCHEN_DEPTH / 2],
        size: [m - gap, lowerH, KITCHEN_DEPTH],
        material: 'front',
      })
      // Передняя фальш-панель и боковые стенки модуля вокруг чаши
      parts.push({
        pos: [x, BASE_TOP - bowlDepth / 2, KITCHEN_DEPTH - 0.012],
        size: [m - gap, bowlDepth, 0.024],
        material: 'front',
      })
      parts.push({
        pos: [x - (m - gap) / 2 + 0.015, BASE_TOP - bowlDepth / 2, KITCHEN_DEPTH / 2],
        size: [0.03, bowlDepth, KITCHEN_DEPTH],
        material: 'front',
      })
      parts.push({
        pos: [x + (m - gap) / 2 - 0.015, BASE_TOP - bowlDepth / 2, KITCHEN_DEPTH / 2],
        size: [0.03, bowlDepth, KITCHEN_DEPTH],
        material: 'front',
      })
    } else {
      parts.push({
        pos: [x, (PLINTH + BASE_TOP) / 2, KITCHEN_DEPTH / 2],
        size: [m - gap, BASE_TOP - PLINTH, KITCHEN_DEPTH],
        material: 'front',
      })
    }

    // Ручка нижнего модуля
    parts.push({
      pos: [x, BASE_TOP - 0.065, KITCHEN_DEPTH + 0.012],
      size: [m * 0.48, 0.014, 0.018],
      material: 'handle',
    })
    // Верхний навесной шкаф
    parts.push({
      pos: [x, (UPPER_FROM + UPPER_TO) / 2, UPPER_DEPTH / 2],
      size: [m - gap, UPPER_TO - UPPER_FROM, UPPER_DEPTH],
      material: 'front',
    })
  }

  // Утопленный тёмный цоколь
  parts.push({
    pos: [lowLength / 2, PLINTH / 2, KITCHEN_DEPTH / 2 - 0.032],
    size: [lowLength, PLINTH, KITCHEN_DEPTH - 0.064],
    material: 'dark',
  })

  // Столешница со свесом; если есть мойка — вырезаем проём под чашу
  const wtY = BASE_TOP + TOP_THICKNESS / 2
  if (hasAppliances) {
    const sLeft = sinkCx - sinkW / 2
    const sRight = sinkCx + sinkW / 2
    const sBack = sinkCz - sinkD / 2
    const sFront = sinkCz + sinkD / 2

    if (sLeft > 0.005) {
      parts.push({
        pos: [sLeft / 2, wtY, WORKTOP_DEPTH / 2],
        size: [sLeft, TOP_THICKNESS, WORKTOP_DEPTH],
        material: 'worktop',
      })
    }
    if (lowLength - sRight > 0.005) {
      parts.push({
        pos: [(sRight + lowLength) / 2, wtY, WORKTOP_DEPTH / 2],
        size: [lowLength - sRight, TOP_THICKNESS, WORKTOP_DEPTH],
        material: 'worktop',
      })
    }
    if (sBack > 0.005) {
      parts.push({
        pos: [sinkCx, wtY, sBack / 2],
        size: [sinkW, TOP_THICKNESS, sBack],
        material: 'worktop',
      })
    }
    if (WORKTOP_DEPTH - sFront > 0.005) {
      parts.push({
        pos: [sinkCx, wtY, (sFront + WORKTOP_DEPTH) / 2],
        size: [sinkW, TOP_THICKNESS, WORKTOP_DEPTH - sFront],
        material: 'worktop',
      })
    }
  } else {
    parts.push({
      pos: [lowLength / 2, wtY, WORKTOP_DEPTH / 2],
      size: [lowLength, TOP_THICKNESS, WORKTOP_DEPTH],
      material: 'worktop',
    })
  }

  // Фартук
  parts.push({
    pos: [lowLength / 2, (WORKTOP_TOP + UPPER_FROM) / 2, 0.009],
    size: [lowLength, UPPER_FROM - WORKTOP_TOP, 0.018],
    material: 'backsplash',
  })

  // Тёплая LED-подсветка под верхними шкафами
  parts.push({
    pos: [lowLength / 2, UPPER_FROM - 0.004, UPPER_DEPTH * 0.35],
    size: [Math.max(0.1, lowLength - 0.04), 0.006, 0.022],
    material: 'led',
  })

  let sink: SinkSpec | null = null
  let cooktop: CooktopSpec | null = null

  if (hasAppliances) {
    // Врезная мойка с глубокой чашей (бортик, 4 стенки и дно)
    const rim = 0.024
    const wallT = 0.008
    const rimY = WORKTOP_TOP + 0.0025
    const wallY = WORKTOP_TOP - bowlDepth / 2 + 0.002
    const wallH = bowlDepth + 0.002

    // Фланец мойки по периметру
    parts.push(
      { pos: [sinkCx, rimY, sinkCz - sinkD / 2 - rim / 2], size: [sinkW + rim * 2, 0.005, rim], material: 'steel' },
      { pos: [sinkCx, rimY, sinkCz + sinkD / 2 + rim / 2], size: [sinkW + rim * 2, 0.005, rim], material: 'steel' },
      { pos: [sinkCx - sinkW / 2 - rim / 2, rimY, sinkCz], size: [rim, 0.005, sinkD], material: 'steel' },
      { pos: [sinkCx + sinkW / 2 + rim / 2, rimY, sinkCz], size: [rim, 0.005, sinkD], material: 'steel' },
    )
    // Глубокая чаша
    parts.push(
      { pos: [sinkCx, wallY, sinkCz - sinkD / 2 + wallT / 2], size: [sinkW, wallH, wallT], material: 'steel' },
      { pos: [sinkCx, wallY, sinkCz + sinkD / 2 - wallT / 2], size: [sinkW, wallH, wallT], material: 'steel' },
      { pos: [sinkCx - sinkW / 2 + wallT / 2, wallY, sinkCz], size: [wallT, wallH, sinkD - wallT * 2], material: 'steel' },
      { pos: [sinkCx + sinkW / 2 - wallT / 2, wallY, sinkCz], size: [wallT, wallH, sinkD - wallT * 2], material: 'steel' },
      { pos: [sinkCx, WORKTOP_TOP - bowlDepth + 0.004, sinkCz], size: [sinkW, 0.008, sinkD], material: 'steel' },
    )

    const faucetZ = sinkCz - sinkD / 2 - 0.032
    // Рычажок смесителя
    parts.push({
      pos: [sinkCx + 0.025, WORKTOP_TOP + 0.045, faucetZ],
      size: [0.032, 0.011, 0.011],
      material: 'chrome',
    })

    sink = {
      cx: sinkCx,
      cz: sinkCz,
      w: sinkW,
      d: sinkD,
      bowlDepth,
      faucetZ,
    }

    // Варочная панель на втором модуле
    const ctW = Math.min(m * 0.78, 0.58)
    const ctD = 0.46
    const ctCx = m * 1.5
    const ctCz = KITCHEN_DEPTH / 2
    parts.push({
      pos: [ctCx, WORKTOP_TOP + 0.005, ctCz],
      size: [ctW, 0.01, ctD],
      material: 'cooktop',
    })

    const ox = ctW * 0.24
    const oz = ctD * 0.23
    cooktop = {
      cx: ctCx,
      cz: ctCz,
      w: ctW,
      d: ctD,
      burners: [
        { dx: -ox, dz: -oz, radius: 0.072 },
        { dx: ox, dz: -oz, radius: 0.088 },
        { dx: -ox, dz: oz, radius: 0.082 },
        { dx: ox, dz: oz, radius: 0.062 },
      ],
    }
  }

  return { parts, sink, cooktop }
}

function Run({ run, primary, front }: { run: KitchenRun; primary: boolean; front: THREE.Material }) {
  const { built, angle, flip } = useMemo(() => {
    const dx = run.to[0] - run.from[0]
    const dz = run.to[1] - run.from[1]
    const a = Math.atan2(-dz, dx)
    // локальная ось z после поворота; если она смотрит в стену — зеркалим
    const localZ = [Math.sin(a), Math.cos(a)]
    const dot = localZ[0] * run.facing[0] + localZ[1] * run.facing[1]
    return { built: buildRun(Math.hypot(dx, dz), primary), angle: a, flip: dot < 0 ? -1 : 1 }
  }, [run, primary])

  const materials: Record<MaterialKey, THREE.Material> = {
    front,
    worktop,
    backsplash,
    dark,
    handle: handleMat,
    steel,
    chrome,
    cooktop: cooktopMat,
    led: ledMat,
  }

  const { parts, sink, cooktop } = built

  return (
    <group position={[run.from[0], 0, run.from[1]]} rotation={[0, angle, 0]}>
      {parts.map((p, i) => (
        <mesh
          key={i}
          geometry={box}
          material={materials[p.material]}
          position={[p.pos[0], p.pos[1], p.pos[2] * flip]}
          scale={p.size}
          castShadow={p.material !== 'led'}
          receiveShadow
        />
      ))}

      {sink && (
        <group>
          {/* Слив в чаше мойки */}
          <mesh
            position={[sink.cx, WORKTOP_TOP - sink.bowlDepth + 0.01, sink.cz * flip]}
            material={dark}
          >
            <cylinderGeometry args={[0.028, 0.028, 0.004, 18]} />
          </mesh>
          {/* Основание и стойка дугообразного смесителя */}
          <mesh
            position={[sink.cx, WORKTOP_TOP + 0.008, sink.faucetZ * flip]}
            material={chrome}
            castShadow
          >
            <cylinderGeometry args={[0.022, 0.024, 0.016, 18]} />
          </mesh>
          <mesh
            position={[sink.cx, WORKTOP_TOP + 0.08, sink.faucetZ * flip]}
            material={chrome}
            castShadow
          >
            <cylinderGeometry args={[0.011, 0.012, 0.14, 16]} />
          </mesh>
          {/* Дугообразный излив */}
          <mesh
            position={[sink.cx, WORKTOP_TOP + 0.15, (sink.faucetZ + 0.062) * flip]}
            rotation={[0, flip < 0 ? -Math.PI / 2 : Math.PI / 2, 0]}
            material={chrome}
            castShadow
          >
            <torusGeometry args={[0.062, 0.01, 10, 20, Math.PI]} />
          </mesh>
          {/* Аэратор на конце излива */}
          <mesh
            position={[sink.cx, WORKTOP_TOP + 0.142, (sink.faucetZ + 0.124) * flip]}
            material={chrome}
            castShadow
          >
            <cylinderGeometry args={[0.012, 0.011, 0.018, 16]} />
          </mesh>
        </group>
      )}

      {cooktop && (
        <group>
          {cooktop.burners.map((b, i) => (
            <group
              key={i}
              position={[cooktop.cx + b.dx, WORKTOP_TOP + 0.011, (cooktop.cz + b.dz) * flip]}
            >
              <mesh rotation={[-Math.PI / 2, 0, 0]} material={burnerMat}>
                <ringGeometry args={[b.radius - 0.008, b.radius, 28]} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} material={burnerMat}>
                <ringGeometry args={[b.radius * 0.42 - 0.004, b.radius * 0.42, 20]} />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </group>
  )
}

export function Kitchen({ runs, frontColor }: { runs: KitchenRun[]; frontColor: string }) {
  const front = useMemo(
    () => new THREE.MeshStandardMaterial({ color: frontColor, roughness: 0.48, envMapIntensity: 0.45 }),
    [frontColor],
  )

  useEffect(() => {
    return () => {
      front.dispose()
    }
  }, [front])

  return (
    <group onClick={(e) => e.stopPropagation()} onPointerMove={(e) => e.stopPropagation()}>
      {runs.map((run, i) => (
        <Run key={i} run={run} primary={i === 0} front={front} />
      ))}
    </group>
  )
}
