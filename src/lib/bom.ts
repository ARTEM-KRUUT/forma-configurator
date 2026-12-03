import type { ApartmentDef, LayoutDef, Opening, Selection, Vec2, WallDef } from '../config/types'
import { pointInPolygon, polygonArea } from './geometry'

export interface RoomBom {
  id: string
  title: string
  wet: boolean
  floorArea: number
  perimeter: number
  grossWallArea: number
  openingsArea: number
  netWallArea: number
  doorWidthsOnPerimeter: number
}

export interface OpeningScheduleItem {
  mark: string
  kind: 'door' | 'window' | 'opening'
  entrance?: boolean
  widthMm: number
  heightMm: number
  sillMm?: number
  wallThicknessMm: number
  count: number
  note: string
}

export interface WallDiffItem {
  id: string
  from: Vec2
  to: Vec2
  length: number
  thickness: number
  area: number
}

export interface BomReport {
  rooms: RoomBom[]
  totalFloorArea: number
  dryFloorNet: number
  dryFloorWithReserve: number
  wetTileNet: number
  wetTileWithReserve: number
  plinthNet: number
  plinthWithReserve: number
  wallPaintAreaNet: number
  paintLitersTwoCoats: number
  openings: OpeningScheduleItem[]
  doorsTotalCount: number
  windowsTotalCount: number
  kitchenLength: number
  worktopLength: number
  apronArea: number
  baseLayoutId: string
  baseLayoutTitle: string
  demolishedWalls: WallDiffItem[]
  installedWalls: WallDiffItem[]
  demolishedArea: number
  installedArea: number
}

const KITCHEN_MODULE_M = 0.62
const WALL_AXIS_TOL = 0.05
const MIN_DIFF_LEN = 0.05

function polygonPerimeter(polygon: Vec2[]): number {
  let sum = 0
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    sum += Math.hypot(b[0] - a[0], b[1] - a[1])
  }
  return sum
}

function pointToSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const lenSq = dx * dx + dz * dz
  if (lenSq < 1e-9) return Math.hypot(p[0] - a[0], p[1] - a[1])
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / lenSq))
  return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dz * t))
}

function minCollinearEdgeDistance(p: Vec2, ux: number, uz: number, polygon: Vec2[]): number {
  let best = Infinity
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    const ex = b[0] - a[0]
    const ez = b[1] - a[1]
    const elen = Math.hypot(ex, ez)
    if (elen < 1e-6) continue
    const dot = Math.abs((ex / elen) * ux + (ez / elen) * uz)
    if (dot < 0.85) continue
    const d = pointToSegmentDistance(p, a, b)
    if (d < best) best = d
  }
  return best
}

interface PositionedOpening {
  wall: WallDef
  op: Opening
  mid: Vec2
  normal: Vec2
  ux: number
  uz: number
}

function collectPositionedOpenings(walls: WallDef[]): PositionedOpening[] {
  const result: PositionedOpening[] = []
  for (const wall of walls) {
    const dx = wall.to[0] - wall.from[0]
    const dz = wall.to[1] - wall.from[1]
    const len = Math.hypot(dx, dz)
    if (len < 1e-6) continue
    const ux = dx / len
    const uz = dz / len
    const normal: Vec2 = [-uz, ux]
    for (const op of wall.openings ?? []) {
      const midOffset = op.offset + op.width / 2
      const mid: Vec2 = [wall.from[0] + ux * midOffset, wall.from[1] + uz * midOffset]
      result.push({ wall, op, mid, normal, ux, uz })
    }
  }
  return result
}

function openingBordersRoom(item: PositionedOpening, polygon: Vec2[]): boolean {
  const probe = item.wall.thickness / 2 + 0.25
  const pPlus: Vec2 = [item.mid[0] + item.normal[0] * probe, item.mid[1] + item.normal[1] * probe]
  const pMinus: Vec2 = [item.mid[0] - item.normal[0] * probe, item.mid[1] - item.normal[1] * probe]
  if (pointInPolygon(pPlus, polygon) || pointInPolygon(pMinus, polygon)) return true
  const edgeThreshold = item.wall.thickness / 2 + 0.15
  return minCollinearEdgeDistance(item.mid, item.ux, item.uz, polygon) <= edgeThreshold
}

export function openingGroupKey(op: Opening, wallThickness: number): string {
  const widthMm = Math.round(op.width * 1000)
  const heightMm = Math.round(op.height * 1000)
  const thickMm = Math.round(wallThickness * 1000)
  if (op.type === 'window') {
    const sillMm = Math.round((op.sill ?? 0.8) * 1000)
    return `window:${widthMm}x${heightMm}:s${sillMm}:t${thickMm}`
  }
  if (op.type === 'door') {
    return `door:${op.entrance ? 'ext' : 'int'}:${widthMm}x${heightMm}:t${thickMm}`
  }
  return `opening:${widthMm}x${heightMm}:t${thickMm}`
}

function buildOpeningSchedule(walls: WallDef[]): {
  openings: OpeningScheduleItem[]
  doorsTotalCount: number
  windowsTotalCount: number
} {
  type Group = {
    kind: 'door' | 'window' | 'opening'
    entrance: boolean
    widthMm: number
    heightMm: number
    sillMm?: number
    wallThicknessMm: number
    count: number
    note: string
  }

  const map = new Map<string, Group>()
  for (const wall of walls) {
    const wallThicknessMm = Math.round(wall.thickness * 1000)
    for (const op of wall.openings ?? []) {
      const key = openingGroupKey(op, wall.thickness)
      const existing = map.get(key)
      if (existing) {
        existing.count += 1
        continue
      }
      const widthMm = Math.round(op.width * 1000)
      const heightMm = Math.round(op.height * 1000)
      if (op.type === 'door') {
        map.set(key, {
          kind: 'door',
          entrance: Boolean(op.entrance),
          widthMm,
          heightMm,
          wallThicknessMm,
          count: 1,
          note: op.entrance ? 'Входная' : 'Межкомнатная',
        })
      } else if (op.type === 'window') {
        const sillMm = Math.round((op.sill ?? 0.8) * 1000)
        map.set(key, {
          kind: 'window',
          entrance: false,
          widthMm,
          heightMm,
          sillMm,
          wallThicknessMm,
          count: 1,
          note: `Подоконник ${sillMm} мм`,
        })
      } else {
        map.set(key, {
          kind: 'opening',
          entrance: false,
          widthMm,
          heightMm,
          wallThicknessMm,
          count: 1,
          note: 'Проём без полотна',
        })
      }
    }
  }

  const doors = [...map.values()]
    .filter((g) => g.kind === 'door')
    .sort((a, b) => Number(b.entrance) - Number(a.entrance) || b.widthMm - a.widthMm || b.heightMm - a.heightMm)

  const windows = [...map.values()]
    .filter((g) => g.kind === 'window')
    .sort((a, b) => b.widthMm - a.widthMm || b.heightMm - a.heightMm || (a.sillMm ?? 0) - (b.sillMm ?? 0))

  const portals = [...map.values()]
    .filter((g) => g.kind === 'opening')
    .sort((a, b) => b.widthMm - a.widthMm || b.heightMm - a.heightMm)

  const openings: OpeningScheduleItem[] = [
    ...doors.map((g, i) => ({
      mark: `Д-${i + 1}`,
      kind: g.kind,
      entrance: g.entrance,
      widthMm: g.widthMm,
      heightMm: g.heightMm,
      wallThicknessMm: g.wallThicknessMm,
      count: g.count,
      note: g.note,
    })),
    ...portals.map((g, i) => ({
      mark: `П-${i + 1}`,
      kind: g.kind,
      widthMm: g.widthMm,
      heightMm: g.heightMm,
      wallThicknessMm: g.wallThicknessMm,
      count: g.count,
      note: g.note,
    })),
    ...windows.map((g, i) => ({
      mark: `О-${i + 1}`,
      kind: g.kind,
      widthMm: g.widthMm,
      heightMm: g.heightMm,
      sillMm: g.sillMm,
      wallThicknessMm: g.wallThicknessMm,
      count: g.count,
      note: g.note,
    })),
  ]

  const doorsTotalCount = doors.reduce((sum, g) => sum + g.count, 0)
  const windowsTotalCount = windows.reduce((sum, g) => sum + g.count, 0)
  return { openings, doorsTotalCount, windowsTotalCount }
}

/** Возвращает карту: ключ группировки проёма -> марка (Д-1, О-1, П-1). */
export function buildOpeningMarkLookup(openings: OpeningScheduleItem[]): Map<string, string> {
  const lookup = new Map<string, string>()
  for (const item of openings) {
    if (item.kind === 'window') {
      lookup.set(`window:${item.widthMm}x${item.heightMm}:s${item.sillMm ?? 800}:t${item.wallThicknessMm}`, item.mark)
    } else if (item.kind === 'door') {
      lookup.set(`door:${item.entrance ? 'ext' : 'int'}:${item.widthMm}x${item.heightMm}:t${item.wallThicknessMm}`, item.mark)
    } else {
      lookup.set(`opening:${item.widthMm}x${item.heightMm}:t${item.wallThicknessMm}`, item.mark)
    }
  }
  return lookup
}

interface WallSegment1D {
  wall: WallDef
  ux: number
  uz: number
  perp: Vec2
  s0: number
  s1: number
}

function toSegment1D(wall: WallDef): WallSegment1D | null {
  const dx = wall.to[0] - wall.from[0]
  const dz = wall.to[1] - wall.from[1]
  const len = Math.hypot(dx, dz)
  if (len < MIN_DIFF_LEN) return null
  let ux = dx / len
  let uz = dz / len
  if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uz < 0)) {
    ux = -ux
    uz = -uz
  }
  const tFrom = wall.from[0] * ux + wall.from[1] * uz
  const tTo = wall.to[0] * ux + wall.to[1] * uz
  const perp: Vec2 = [wall.from[0] - ux * tFrom, wall.from[1] - uz * tFrom]
  return {
    wall,
    ux,
    uz,
    perp,
    s0: Math.min(tFrom, tTo),
    s1: Math.max(tFrom, tTo),
  }
}

function areCollinear(a: WallSegment1D, b: WallSegment1D): boolean {
  const dot = Math.abs(a.ux * b.ux + a.uz * b.uz)
  if (dot < 0.995) return false
  const nx = -a.uz
  const nz = a.ux
  const distFrom = Math.abs((b.wall.from[0] - a.wall.from[0]) * nx + (b.wall.from[1] - a.wall.from[1]) * nz)
  const distTo = Math.abs((b.wall.to[0] - a.wall.from[0]) * nx + (b.wall.to[1] - a.wall.from[1]) * nz)
  return distFrom <= WALL_AXIS_TOL && distTo <= WALL_AXIS_TOL
}

function subtractIntervals(base: [number, number], cutters: [number, number][]): [number, number][] {
  if (cutters.length === 0) return [base]
  const sorted = [...cutters].sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const seg of sorted) {
    const prev = merged[merged.length - 1]
    if (prev && seg[0] <= prev[1] + 1e-4) {
      prev[1] = Math.max(prev[1], seg[1])
    } else {
      merged.push([seg[0], seg[1]])
    }
  }
  const rest: [number, number][] = []
  let cursor = base[0]
  for (const [c0, c1] of merged) {
    if (c1 <= cursor) continue
    if (c0 >= base[1]) break
    if (c0 - cursor >= MIN_DIFF_LEN) {
      rest.push([cursor, Math.min(c0, base[1])])
    }
    cursor = Math.max(cursor, c1)
  }
  if (base[1] - cursor >= MIN_DIFF_LEN) {
    rest.push([cursor, base[1]])
  }
  return rest
}

function diffWallSets(sourceWalls: WallDef[], againstWalls: WallDef[], wallHeight: number): WallDiffItem[] {
  const sources = sourceWalls.map(toSegment1D).filter((s): s is WallSegment1D => s !== null)
  const against = againstWalls.map(toSegment1D).filter((s): s is WallSegment1D => s !== null)
  const diffs: WallDiffItem[] = []

  for (const src of sources) {
    const cutters: [number, number][] = []
    for (const oth of against) {
      if (!areCollinear(src, oth)) continue
      const p0 = oth.wall.from[0] * src.ux + oth.wall.from[1] * src.uz
      const p1 = oth.wall.to[0] * src.ux + oth.wall.to[1] * src.uz
      cutters.push([Math.min(p0, p1) - WALL_AXIS_TOL * 0.25, Math.max(p0, p1) + WALL_AXIS_TOL * 0.25])
    }
    const pieces = subtractIntervals([src.s0, src.s1], cutters)
    pieces.forEach(([s0, s1], idx) => {
      const length = s1 - s0
      if (length < MIN_DIFF_LEN) return
      const from: Vec2 = [src.perp[0] + src.ux * s0, src.perp[1] + src.uz * s0]
      const to: Vec2 = [src.perp[0] + src.ux * s1, src.perp[1] + src.uz * s1]
      diffs.push({
        id: pieces.length > 1 ? `${src.wall.id}-${idx + 1}` : src.wall.id,
        from,
        to,
        length,
        thickness: src.wall.thickness,
        area: length * wallHeight,
      })
    })
  }
  return diffs
}

export function calcBom(apartment: ApartmentDef, layout: LayoutDef, selection: Selection): BomReport {
  const allWalls = [...apartment.shell.walls, ...layout.walls]
  const positionedOpenings = collectPositionedOpenings(allWalls)

  const rooms: RoomBom[] = layout.rooms.map((room) => {
    const floorArea = Math.abs(polygonArea(room.polygon))
    const perimeter = polygonPerimeter(room.polygon)
    const grossWallArea = perimeter * apartment.wallHeight

    let openingsArea = 0
    let doorWidthsOnPerimeter = 0
    for (const item of positionedOpenings) {
      if (!openingBordersRoom(item, room.polygon)) continue
      openingsArea += item.op.width * item.op.height
      if (item.op.type === 'door' || item.op.type === 'opening') {
        doorWidthsOnPerimeter += item.op.width
      }
    }

    const netWallArea = Math.max(0, grossWallArea - openingsArea)
    return {
      id: room.id,
      title: room.title,
      wet: Boolean(room.wet),
      floorArea,
      perimeter,
      grossWallArea,
      openingsArea,
      netWallArea,
      doorWidthsOnPerimeter,
    }
  })

  const totalFloorArea = rooms.reduce((sum, r) => sum + r.floorArea, 0)
  const dryFloorNet = rooms.filter((r) => !r.wet).reduce((sum, r) => sum + r.floorArea, 0)
  const dryFloorWithReserve = dryFloorNet * 1.1
  const wetTileNet = rooms.filter((r) => r.wet).reduce((sum, r) => sum + r.floorArea, 0)
  const wetTileWithReserve = wetTileNet * 1.1
  const plinthNet = rooms
    .filter((r) => !r.wet)
    .reduce((sum, r) => sum + Math.max(0, r.perimeter - r.doorWidthsOnPerimeter), 0)
  const plinthWithReserve = plinthNet * 1.05
  const wallPaintAreaNet = rooms.reduce((sum, r) => sum + r.netWallArea, 0)
  const paintLitersTwoCoats = wallPaintAreaNet * 2 * 0.12

  const { openings, doorsTotalCount, windowsTotalCount } = buildOpeningSchedule(allWalls)

  // Длина кухни и столешницы: в основном ряду (i === 0) при >= 3 модулях крайний модуль занимает колонна холодильника (см. Kitchen.tsx).
  const runs = layout.kitchen[selection.kitchenLayout]?.runs ?? Object.values(layout.kitchen)[0]?.runs ?? []
  let kitchenLength = 0
  let worktopLength = 0
  runs.forEach((run, index) => {
    const len = Math.hypot(run.to[0] - run.from[0], run.to[1] - run.from[1])
    kitchenLength += len
    if (index === 0) {
      const count = Math.max(1, Math.round(len / KITCHEN_MODULE_M))
      const mod = len / count
      worktopLength += count >= 3 ? mod * (count - 1) : len
    } else {
      worktopLength += len
    }
  })
  const apronArea = Math.max(0, worktopLength * 0.55)

  const baseLayout =
    (apartment.baseLayoutId && apartment.layouts.find((l) => l.id === apartment.baseLayoutId)) ||
    apartment.layouts[0]

  const isBase = layout.id === baseLayout.id
  const demolishedWalls = isBase ? [] : diffWallSets(baseLayout.walls, layout.walls, apartment.wallHeight)
  const installedWalls = isBase ? [] : diffWallSets(layout.walls, baseLayout.walls, apartment.wallHeight)
  const demolishedArea = demolishedWalls.reduce((sum, w) => sum + w.area, 0)
  const installedArea = installedWalls.reduce((sum, w) => sum + w.area, 0)

  return {
    rooms,
    totalFloorArea,
    dryFloorNet,
    dryFloorWithReserve,
    wetTileNet,
    wetTileWithReserve,
    plinthNet,
    plinthWithReserve,
    wallPaintAreaNet,
    paintLitersTwoCoats,
    openings,
    doorsTotalCount,
    windowsTotalCount,
    kitchenLength,
    worktopLength,
    apronArea,
    baseLayoutId: baseLayout.id,
    baseLayoutTitle: baseLayout.title,
    demolishedWalls,
    installedWalls,
    demolishedArea,
    installedArea,
  }
}
