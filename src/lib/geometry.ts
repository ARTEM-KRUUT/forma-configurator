import type {
  ApartmentDef,
  FurnitureDef,
  KitchenRun,
  LayoutDef,
  RoomDef,
  Vec2,
  WallDef,
} from '../config/types'

export interface Bounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  cx: number
  cz: number
  w: number
  d: number
}

export function getBounds(apartment: ApartmentDef): Bounds {
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const wall of apartment.shell.walls) {
    for (const [x, z] of [wall.from, wall.to]) {
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minZ = Math.min(minZ, z)
      maxZ = Math.max(maxZ, z)
    }
  }
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
    w: maxX - minX,
    d: maxZ - minZ,
  }
}

/* ---------- Стены ---------- */

export type PieceKind = 'wall' | 'glass' | 'frame' | 'sill' | 'leaf' | 'entrance' | 'handle'

/** Бокс в локальных координатах стены: x — вдоль стены от from, y — вверх. */
export interface WallPiece {
  kind: PieceKind
  x: number
  w: number
  y0: number
  y1: number
  depth: number
  /** координата петли по x стены для распашных межкомнатных дверей */
  hingeX?: number
  /** центр проёма и нормаль стены в мировых координатах [x, z] */
  doorMid?: Vec2
  doorNormal?: Vec2
}

export interface BuiltWall {
  id: string
  exterior: boolean
  origin: Vec2
  /** поворот вокруг вертикали, при котором локальная ось x идёт вдоль стены */
  angle: number
  mid: Vec2
  /** нормаль; у наружных стен смотрит от центра квартиры */
  normal: Vec2
  pieces: WallPiece[]
}

export function buildWall(
  def: WallDef,
  height: number,
  exterior: boolean,
  center: Vec2,
): BuiltWall {
  const dx = def.to[0] - def.from[0]
  const dz = def.to[1] - def.from[1]
  const length = Math.hypot(dx, dz)
  const t = def.thickness
  // наружные стены продлеваем на полтолщины, чтобы углы сходились без щелей
  const start = exterior ? -t / 2 : 0
  const end = exterior ? length + t / 2 : length

  const wallMid: Vec2 = [(def.from[0] + def.to[0]) / 2, (def.from[1] + def.to[1]) / 2]
  let normal: Vec2 = [-dz / length, dx / length]
  if (exterior) {
    const dot = normal[0] * (wallMid[0] - center[0]) + normal[1] * (wallMid[1] - center[1])
    if (dot < 0) normal = [-normal[0], -normal[1]]
  }

  const pieces: WallPiece[] = []
  const solid = (a0: number, a1: number, y0: number, y1: number) => {
    if (a1 - a0 > 0.001 && y1 - y0 > 0.001) {
      pieces.push({ kind: 'wall', x: (a0 + a1) / 2, w: a1 - a0, y0, y1, depth: t })
    }
  }

  const openings = [...(def.openings ?? [])].sort((a, b) => a.offset - b.offset)
  let cursor = start
  for (const op of openings) {
    solid(cursor, op.offset, 0, height)
    const a0 = op.offset
    const a1 = op.offset + op.width
    const mid = (a0 + a1) / 2
    if (op.type === 'window') {
      const sill = op.sill ?? 0.8
      solid(a0, a1, 0, sill)
      solid(a0, a1, sill + op.height, height)
      pieces.push({ kind: 'glass', x: mid, w: op.width, y0: sill, y1: sill + op.height, depth: 0.02 })
      pieces.push(
        { kind: 'frame', x: a0 + 0.0225, w: 0.045, y0: sill, y1: sill + op.height, depth: 0.08 },
        { kind: 'frame', x: a1 - 0.0225, w: 0.045, y0: sill, y1: sill + op.height, depth: 0.08 },
        { kind: 'frame', x: mid, w: Math.max(0.01, op.width - 0.09), y0: sill, y1: sill + 0.045, depth: 0.08 },
        {
          kind: 'frame',
          x: mid,
          w: Math.max(0.01, op.width - 0.09),
          y0: sill + op.height - 0.045,
          y1: sill + op.height,
          depth: 0.08,
        },
        { kind: 'frame', x: mid, w: 0.045, y0: sill + 0.045, y1: sill + op.height - 0.045, depth: 0.07 },
        { kind: 'sill', x: mid, w: op.width + 0.08, y0: sill - 0.03, y1: sill + 0.01, depth: t + 0.07 },
      )
    } else {
      solid(a0, a1, op.height, height)
      if (op.type === 'door') {
        const interior = !op.entrance
        const hingeAtStart = a0 <= length - a1
        const hingeX = hingeAtStart ? a0 + 0.02 : a1 - 0.02
        const handleX = hingeAtStart ? a0 + op.width * 0.82 : a0 + op.width * 0.18
        const doorMid: Vec2 = [def.from[0] + (dx / length) * mid, def.from[1] + (dz / length) * mid]
        const portalMeta = interior ? { doorMid, doorNormal: normal } : {}
        const swingMeta = interior ? { hingeX, doorMid, doorNormal: normal } : {}
        pieces.push(
          {
            kind: op.entrance ? 'entrance' : 'leaf',
            x: mid,
            w: op.width - 0.04,
            y0: 0,
            y1: op.height - 0.02,
            depth: 0.045,
            ...swingMeta,
          },
          { kind: 'frame', x: a0 + 0.02, w: 0.04, y0: 0, y1: op.height, depth: t + 0.025, ...portalMeta },
          { kind: 'frame', x: a1 - 0.02, w: 0.04, y0: 0, y1: op.height, depth: t + 0.025, ...portalMeta },
          {
            kind: 'frame',
            x: mid,
            w: Math.max(0.01, op.width - 0.08),
            y0: op.height - 0.04,
            y1: op.height,
            depth: t + 0.025,
            ...portalMeta,
          },
          { kind: 'handle', x: handleX, w: 0.09, y0: 0.99, y1: 1.03, depth: 0.11, ...swingMeta },
        )
      } else {
        pieces.push(
          { kind: 'frame', x: a0 + 0.015, w: 0.03, y0: 0, y1: op.height, depth: t + 0.015 },
          { kind: 'frame', x: a1 - 0.015, w: 0.03, y0: 0, y1: op.height, depth: t + 0.015 },
          { kind: 'frame', x: mid, w: Math.max(0.01, op.width - 0.06), y0: op.height - 0.03, y1: op.height, depth: t + 0.015 },
        )
      }
    }
    cursor = a1
  }
  solid(cursor, end, 0, height)

  return {
    id: def.id,
    exterior,
    origin: def.from,
    angle: Math.atan2(-dz, dx),
    mid: wallMid,
    normal,
    pieces,
  }
}

/* ---------- Комнаты ---------- */

export function pointInPolygon(p: Vec2, polygon: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i]
    const [xj, zj] = polygon[j]
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) {
      inside = !inside
    }
  }
  return inside
}

export function polygonArea(polygon: Vec2[]): number {
  let sum = 0
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    sum += polygon[j][0] * polygon[i][1] - polygon[i][0] * polygon[j][1]
  }
  return sum / 2
}

export function roomAt(layout: LayoutDef, p: Vec2): RoomDef | null {
  return layout.rooms.find((room) => pointInPolygon(p, room.polygon)) ?? null
}

/** Точка для подписи комнаты: центр ограничивающего прямоугольника, если он внутри, иначе viewpoint. */
export function roomLabelPoint(room: RoomDef): Vec2 {
  const xs = room.polygon.map((p) => p[0])
  const zs = room.polygon.map((p) => p[1])
  const c: Vec2 = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...zs) + Math.max(...zs)) / 2,
  ]
  return pointInPolygon(c, room.polygon) ? c : room.viewpoint
}

export interface Rect {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export function furnitureRect(item: FurnitureDef): Rect {
  const turned = Math.round((item.rotation ?? 0) / 90) % 2 !== 0
  const w = turned ? item.size[1] : item.size[0]
  const d = turned ? item.size[0] : item.size[1]
  return {
    minX: item.at[0] - w / 2,
    maxX: item.at[0] + w / 2,
    minZ: item.at[1] - d / 2,
    maxZ: item.at[1] + d / 2,
  }
}

export const KITCHEN_DEPTH = 0.6

export function kitchenRunRect(run: KitchenRun): Rect {
  const fx = run.from[0] + run.facing[0] * KITCHEN_DEPTH
  const fz = run.from[1] + run.facing[1] * KITCHEN_DEPTH
  const tx = run.to[0] + run.facing[0] * KITCHEN_DEPTH
  const tz = run.to[1] + run.facing[1] * KITCHEN_DEPTH
  const xs = [run.from[0], run.to[0], fx, tx]
  const zs = [run.from[1], run.to[1], fz, tz]
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  }
}

/**
 * Поджимает точку внутрь комнаты: не ближе margin к стенам и вне мебели.
 * Возвращает null, если подходящего места рядом нет.
 */
export function clampToRoom(
  polygon: Vec2[],
  point: Vec2,
  margin: number,
  obstacles: Rect[] = [],
): Vec2 | null {
  const q: Vec2 = [point[0], point[1]]
  const sign = polygonArea(polygon) > 0 ? 1 : -1

  for (let iter = 0; iter < 4; iter++) {
    let moved = false
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i]
      const b = polygon[(i + 1) % polygon.length]
      const ex = b[0] - a[0]
      const ez = b[1] - a[1]
      const len = Math.hypot(ex, ez)
      // нормаль внутрь комнаты
      const nx = (-ez / len) * sign
      const nz = (ex / len) * sign
      const along = ((q[0] - a[0]) * ex + (q[1] - a[1]) * ez) / len
      if (along < -margin || along > len + margin) continue
      const dist = (q[0] - a[0]) * nx + (q[1] - a[1]) * nz
      if (dist < margin && dist > -margin) {
        q[0] += nx * (margin - dist)
        q[1] += nz * (margin - dist)
        moved = true
      }
    }
    for (const r of obstacles) {
      const pad = margin * 0.6
      if (q[0] > r.minX - pad && q[0] < r.maxX + pad && q[1] > r.minZ - pad && q[1] < r.maxZ + pad) {
        const exits: [number, Vec2][] = [
          [q[0] - (r.minX - pad), [r.minX - pad, q[1]]],
          [r.maxX + pad - q[0], [r.maxX + pad, q[1]]],
          [q[1] - (r.minZ - pad), [q[0], r.minZ - pad]],
          [r.maxZ + pad - q[1], [q[0], r.maxZ + pad]],
        ]
        exits.sort((m, n) => m[0] - n[0])
        const best = exits.find(([, p]) => pointInPolygon(p, polygon)) ?? exits[0]
        q[0] = best[1][0]
        q[1] = best[1][1]
        moved = true
      }
    }
    if (!moved) break
  }

  if (!pointInPolygon(q, polygon)) return null
  for (const r of obstacles) {
    if (q[0] > r.minX && q[0] < r.maxX && q[1] > r.minZ && q[1] < r.maxZ) return null
  }
  return q
}
