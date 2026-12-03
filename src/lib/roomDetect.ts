import type {
  ApartmentDef,
  FocusPoint,
  FurnitureDef,
  KitchenRun,
  LayoutDef,
  RoomDef,
  Vec2,
  WallDef,
} from '../config/types'
import {
  clampToRoom,
  furnitureRect,
  kitchenRunRect,
  pointInPolygon,
  polygonArea,
  roomLabelPoint,
  type Rect,
} from './geometry'

export interface RoomHint {
  position: Vec2
  title: string
}

const SNAP_TOL = 0.08
const COLLINEAR_EPS = 0.005
const MIN_ROOM_AREA = 0.8
const WET_NAME_RE = /санузел|ванн|туал|душ|мокр/i

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

function pointToSegmentDist(p: Vec2, a: Vec2, b: Vec2): { dist: number; t: number; proj: Vec2 } {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const lenSq = dx * dx + dz * dz
  if (lenSq < 1e-10) {
    return { dist: dist(p, a), t: 0, proj: [a[0], a[1]] }
  }
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / lenSq))
  const proj: Vec2 = [a[0] + dx * t, a[1] + dz * t]
  return { dist: dist(p, proj), t, proj }
}

function segmentIntersection(
  a1: Vec2,
  a2: Vec2,
  b1: Vec2,
  b2: Vec2,
  tol = 0.02,
): Vec2 | null {
  const r: Vec2 = [a2[0] - a1[0], a2[1] - a1[1]]
  const s: Vec2 = [b2[0] - b1[0], b2[1] - b1[1]]
  const rLen = Math.hypot(r[0], r[1])
  const sLen = Math.hypot(s[0], s[1])
  if (rLen < 1e-6 || sLen < 1e-6) return null

  const denom = r[0] * s[1] - r[1] * s[0]
  if (Math.abs(denom) / (rLen * sLen) < 0.01) {
    return null
  }
  const qpx = b1[0] - a1[0]
  const qpz = b1[1] - a1[1]
  const t = (qpx * s[1] - qpz * s[0]) / denom
  const u = (qpx * r[1] - qpz * r[0]) / denom
  const tMargin = tol / rLen
  const uMargin = tol / sLen
  if (t >= -tMargin && t <= 1 + tMargin && u >= -uMargin && u <= 1 + uMargin) {
    const tc = Math.max(0, Math.min(1, t))
    return [a1[0] + r[0] * tc, a1[1] + r[1] * tc]
  }
  return null
}

function simplifyCollinear(poly: Vec2[]): Vec2[] {
  let pts = poly.map((p): Vec2 => [round3(p[0]), round3(p[1])])
  let changed = true
  while (changed && pts.length > 3) {
    changed = false
    const nextPts: Vec2[] = []
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i - 1 + pts.length) % pts.length]
      const curr = pts[i]
      const next = pts[(i + 1) % pts.length]
      const dx = next[0] - prev[0]
      const dz = next[1] - prev[1]
      const len = Math.hypot(dx, dz)
      if (len < 1e-6) {
        changed = true
        continue
      }
      const cross = Math.abs((curr[0] - prev[0]) * dz - (curr[1] - prev[1]) * dx) / len
      const dot = (curr[0] - prev[0]) * dx + (curr[1] - prev[1]) * dz
      if (cross < COLLINEAR_EPS && dot >= -1e-4 && dot <= len * len + 1e-4) {
        changed = true
        continue
      }
      nextPts.push(curr)
    }
    pts = nextPts
  }
  return pts
}

function distToPolygonEdges(p: Vec2, polygon: Vec2[]): number {
  let best = Infinity
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    const d = pointToSegmentDist(p, a, b).dist
    if (d < best) best = d
  }
  return best
}

function rectCorners(r: Rect): Vec2[] {
  return [
    [r.minX, r.minZ],
    [r.maxX, r.minZ],
    [r.maxX, r.maxZ],
    [r.minX, r.maxZ],
  ]
}

function rectsOverlap(a: Rect, b: Rect, pad = 0): boolean {
  return (
    a.minX < b.maxX + pad &&
    a.maxX + pad > b.minX &&
    a.minZ < b.maxZ + pad &&
    a.maxZ + pad > b.minZ
  )
}

function bestInteriorPoint(
  polygon: Vec2[],
  obstacles: Rect[] = [],
  margin = 0.35,
): Vec2 {
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const [x, z] of polygon) {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minZ = Math.min(minZ, z)
    maxZ = Math.max(maxZ, z)
  }

  const searchGrid = (step: number): Vec2 | null => {
    let bestPt: Vec2 | null = null
    let bestScore = -Infinity
    for (let x = minX + step / 2; x < maxX; x += step) {
      for (let z = minZ + step / 2; z < maxZ; z += step) {
        const pt: Vec2 = [round3(x), round3(z)]
        if (!pointInPolygon(pt, polygon)) continue
        let wallDist = distToPolygonEdges(pt, polygon)
        for (const r of obstacles) {
          const dx = Math.max(r.minX - pt[0], 0, pt[0] - r.maxX)
          const dz = Math.max(r.minZ - pt[1], 0, pt[1] - r.maxZ)
          const obsDist = dx === 0 && dz === 0 ? -0.5 : Math.hypot(dx, dz)
          wallDist = Math.min(wallDist, obsDist)
        }
        if (wallDist > bestScore) {
          bestScore = wallDist
          bestPt = pt
        }
      }
    }
    return bestPt
  }

  const candidate =
    searchGrid(0.25) ??
    searchGrid(0.1) ??
    [(minX + maxX) / 2, (minZ + maxZ) / 2]

  const clamped =
    clampToRoom(polygon, candidate, margin, obstacles) ??
    clampToRoom(polygon, candidate, 0.2, obstacles) ??
    clampToRoom(polygon, candidate, 0.08, obstacles)

  if (clamped) return [round3(clamped[0]), round3(clamped[1])]
  return [round3(candidate[0]), round3(candidate[1])]
}

interface WallSegmentMeta {
  wall: WallDef
  exterior: boolean
  a: Vec2
  b: Vec2
}

interface RoomOpeningsInfo {
  hasEntrance: boolean
  windowCount: number
  doorCount: number
  windowCenters: Vec2[]
  doorCenters: Vec2[]
}

function collectRoomOpenings(polygon: Vec2[], allWalls: WallSegmentMeta[]): RoomOpeningsInfo {
  const info: RoomOpeningsInfo = {
    hasEntrance: false,
    windowCount: 0,
    doorCount: 0,
    windowCenters: [],
    doorCenters: [],
  }

  for (const { wall } of allWalls) {
    const dx = wall.to[0] - wall.from[0]
    const dz = wall.to[1] - wall.from[1]
    const len = Math.hypot(dx, dz)
    if (len < 1e-4) continue
    const nx = -dz / len
    const nz = dx / len

    for (const op of wall.openings ?? []) {
      const midOffset = op.offset + op.width / 2
      const mx = wall.from[0] + (dx / len) * midOffset
      const mz = wall.from[1] + (dz / len) * midOffset
      const probes: Vec2[] = [
        [mx + nx * 0.35, mz + nz * 0.35],
        [mx - nx * 0.35, mz - nz * 0.35],
        [mx + nx * 0.18, mz + nz * 0.18],
        [mx - nx * 0.18, mz - nz * 0.18],
      ]
      const touches =
        probes.some((p) => pointInPolygon(p, polygon)) ||
        distToPolygonEdges([mx, mz], polygon) <= 0.15

      if (!touches) continue
      const center: Vec2 = [round3(mx), round3(mz)]
      if (op.type === 'window') {
        info.windowCount += 1
        info.windowCenters.push(center)
      } else if (op.type === 'door') {
        info.doorCount += 1
        info.doorCenters.push(center)
        if (op.entrance) info.hasEntrance = true
      }
    }
  }

  return info
}

function idBaseForTitle(title: string): string {
  if (/прихож|холл|коридор/i.test(title)) return 'hall'
  if (WET_NAME_RE.test(title)) return 'bath'
  if (/кухн.*гостин|студи/i.test(title)) return 'living'
  if (/кухн/i.test(title)) return 'kitchen'
  if (/гостин|зал/i.test(title)) return 'living'
  if (/спальн/i.test(title)) return 'bedroom'
  if (/кабинет/i.test(title)) return 'study'
  if (/детск/i.test(title)) return 'kids'
  if (/гардероб|кладов/i.test(title)) return 'wardrobe'
  if (/балкон|лодж/i.test(title)) return 'balcony'
  return 'room'
}

export function detectRooms(
  shellWalls: WallDef[],
  interiorWalls: WallDef[],
  hints: RoomHint[] = [],
): RoomDef[] {
  const allMeta: WallSegmentMeta[] = [
    ...shellWalls.map((wall) => ({ wall, exterior: true, a: wall.from, b: wall.to })),
    ...interiorWalls.map((wall) => ({ wall, exterior: false, a: wall.from, b: wall.to })),
  ].filter((m) => dist(m.a, m.b) >= 0.05)

  // 1. Кластеризация вершин (приоритет наружных углов)
  const vertices: Vec2[] = []
  const snapPoint = (p: Vec2): number => {
    let bestIdx = -1
    let bestD = SNAP_TOL
    for (let i = 0; i < vertices.length; i++) {
      const d = dist(p, vertices[i])
      if (d <= bestD) {
        bestD = d
        bestIdx = i
      }
    }
    if (bestIdx >= 0) return bestIdx
    vertices.push([round3(p[0]), round3(p[1])])
    return vertices.length - 1
  }

  // Сначала добавляем вершины наружного контура, затем перегородок
  const segEndpoints: [number, number][] = allMeta.map((m) => [snapPoint(m.a), snapPoint(m.b)])

  // 2. Проекция T-стыков: вершина в пределах SNAP_TOL от чужого сегмента садится на линию сегмента
  for (let vi = 0; vi < vertices.length; vi++) {
    const p = vertices[vi]
    for (let si = 0; si < allMeta.length; si++) {
      const [u, v] = segEndpoints[si]
      if (u === vi || v === vi) continue
      const va = vertices[u]
      const vb = vertices[v]
      const segLen = dist(va, vb)
      if (segLen < 0.05) continue
      const res = pointToSegmentDist(p, va, vb)
      if (res.dist <= SNAP_TOL && res.t * segLen > 0.02 && (1 - res.t) * segLen > 0.02) {
        vertices[vi] = [round3(res.proj[0]), round3(res.proj[1])]
      }
    }
  }

  // 3. Пересечения отрезков и разбиение на элементарные рёбра графа
  const splitVerticesForSeg: Set<number>[] = allMeta.map((_, idx) => {
    const [u, v] = segEndpoints[idx]
    return new Set([u, v])
  })

  for (let i = 0; i < allMeta.length; i++) {
    const [u1, v1] = segEndpoints[i]
    const a1 = vertices[u1]
    const a2 = vertices[v1]

    for (let vi = 0; vi < vertices.length; vi++) {
      if (vi === u1 || vi === v1) continue
      const res = pointToSegmentDist(vertices[vi], a1, a2)
      if (res.dist <= SNAP_TOL) {
        splitVerticesForSeg[i].add(vi)
      }
    }

    for (let j = i + 1; j < allMeta.length; j++) {
      const [u2, v2] = segEndpoints[j]
      const b1 = vertices[u2]
      const b2 = vertices[v2]
      const inter = segmentIntersection(a1, a2, b1, b2, 0.04)
      if (inter) {
        const idx = snapPoint(inter)
        splitVerticesForSeg[i].add(idx)
        splitVerticesForSeg[j].add(idx)
      }
    }
  }

  const edgeSet = new Set<string>()
  const edgePairs: [number, number][] = []
  const addEdge = (u: number, v: number) => {
    if (u === v || dist(vertices[u], vertices[v]) < 0.02) return
    const key = u < v ? `${u}:${v}` : `${v}:${u}`
    if (edgeSet.has(key)) return
    edgeSet.add(key)
    edgePairs.push([u, v])
  }

  for (let i = 0; i < allMeta.length; i++) {
    const [u, v] = segEndpoints[i]
    const start = vertices[u]
    const end = vertices[v]
    const dx = end[0] - start[0]
    const dz = end[1] - start[1]
    const lenSq = dx * dx + dz * dz
    if (lenSq < 1e-6) continue

    const ordered = [...splitVerticesForSeg[i]].sort((a, b) => {
      const ta = ((vertices[a][0] - start[0]) * dx + (vertices[a][1] - start[1]) * dz) / lenSq
      const tb = ((vertices[b][0] - start[0]) * dx + (vertices[b][1] - start[1]) * dz) / lenSq
      return ta - tb
    })

    for (let k = 0; k < ordered.length - 1; k++) {
      addEdge(ordered[k], ordered[k + 1])
    }
  }

  // 4. Итеративно удаляем висячие хвосты (degree < 2)
  let activeEdges = edgePairs.slice()
  let pruned = true
  while (pruned) {
    pruned = false
    const deg = new Map<number, number>()
    for (const [u, v] of activeEdges) {
      deg.set(u, (deg.get(u) ?? 0) + 1)
      deg.set(v, (deg.get(v) ?? 0) + 1)
    }
    const nextEdges = activeEdges.filter(([u, v]) => (deg.get(u) ?? 0) >= 2 && (deg.get(v) ?? 0) >= 2)
    if (nextEdges.length !== activeEdges.length) {
      activeEdges = nextEdges
      pruned = true
    }
  }

  // 5. Построение ориентированных полурёбер и поиск минимальных граней
  interface HalfEdge {
    id: number
    u: number
    v: number
    angle: number
    twin: number
  }

  const halfEdges: HalfEdge[] = []
  const outgoing = new Map<number, HalfEdge[]>()
  for (const [u, v] of activeEdges) {
    const pu = vertices[u]
    const pv = vertices[v]
    const id1 = halfEdges.length
    const id2 = id1 + 1
    const h1: HalfEdge = {
      id: id1,
      u,
      v,
      angle: Math.atan2(pv[1] - pu[1], pv[0] - pu[0]),
      twin: id2,
    }
    const h2: HalfEdge = {
      id: id2,
      u: v,
      v: u,
      angle: Math.atan2(pu[1] - pv[1], pu[0] - pv[0]),
      twin: id1,
    }
    halfEdges.push(h1, h2)
    if (!outgoing.has(u)) outgoing.set(u, [])
    if (!outgoing.has(v)) outgoing.set(v, [])
    outgoing.get(u)!.push(h1)
    outgoing.get(v)!.push(h2)
  }

  const indexInOutgoing = new Map<number, number>()
  for (const list of outgoing.values()) {
    list.sort((a, b) => a.angle - b.angle)
    list.forEach((he, idx) => indexInOutgoing.set(he.id, idx))
  }

  const visited = new Uint8Array(halfEdges.length)
  const rawPolygons: Vec2[][] = []

  for (let startId = 0; startId < halfEdges.length; startId++) {
    if (visited[startId]) continue
    const cycle: HalfEdge[] = []
    let currId = startId
    let valid = true
    const maxSteps = halfEdges.length + 2

    while (!visited[currId]) {
      if (cycle.length > maxSteps) {
        valid = false
        break
      }
      visited[currId] = 1
      const he = halfEdges[currId]
      cycle.push(he)
      const list = outgoing.get(he.v)
      if (!list || list.length === 0) {
        valid = false
        break
      }
      const revIdx = indexInOutgoing.get(he.twin)!
      const nextHe = list[(revIdx - 1 + list.length) % list.length]
      currId = nextHe.id
      if (currId === startId) break
    }

    if (!valid || currId !== startId || cycle.length < 3) continue
    const poly = simplifyCollinear(cycle.map((he) => vertices[he.u]))
    if (poly.length < 3) continue
    const area = polygonArea(poly)
    if (area <= 0 || area < MIN_ROOM_AREA) continue
    rawPolygons.push(poly)
  }

  // Если какая-то грань содержит внутри себя другие найденные комнаты, это внешняя оболочка — убираем её
  let polygons = rawPolygons
  if (polygons.length > 1) {
    const samplePts = polygons.map((p) => bestInteriorPoint(p, [], 0.05))
    polygons = polygons.filter((poly, i) => {
      const containsOther = samplePts.some((pt, j) => j !== i && pointInPolygon(pt, poly))
      return !containsOther
    })
    if (polygons.length === 0) polygons = rawPolygons
  }

  // Fallback по габариту стен, если граней не найдено
  if (polygons.length === 0 && allMeta.length > 0) {
    let minX = Infinity
    let maxX = -Infinity
    let minZ = Infinity
    let maxZ = -Infinity
    for (const m of allMeta) {
      for (const pt of [m.a, m.b]) {
        minX = Math.min(minX, pt[0])
        maxX = Math.max(maxX, pt[0])
        minZ = Math.min(minZ, pt[1])
        maxZ = Math.max(maxZ, pt[1])
      }
    }
    if (maxX - minX >= 0.5 && maxZ - minZ >= 0.5) {
      polygons = [
        [
          [round3(minX), round3(minZ)],
          [round3(maxX), round3(minZ)],
          [round3(maxX), round3(maxZ)],
          [round3(minX), round3(maxZ)],
        ],
      ]
    }
  }

  // 6. Анализ проёмов и подписей для каждой комнаты
  interface DraftRoom {
    polygon: Vec2[]
    area: number
    info: RoomOpeningsInfo
    title: string | null
    wet: boolean
    isEntranceHall: boolean
  }

  const drafts: DraftRoom[] = polygons.map((polygon) => {
    const area = Math.abs(polygonArea(polygon))
    const info = collectRoomOpenings(polygon, allMeta)

    // Подбираем ближайшую к центру подпись внутри полигона
    const matchingHints = hints.filter((h) => pointInPolygon(h.position, polygon))
    let matchedTitle: string | null = null
    if (matchingHints.length === 1) {
      matchedTitle = matchingHints[0].title.trim()
    } else if (matchingHints.length > 1) {
      const xs = polygon.map((p) => p[0])
      const zs = polygon.map((p) => p[1])
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2
      const cz = (Math.min(...zs) + Math.max(...zs)) / 2
      matchingHints.sort((a, b) => dist(a.position, [cx, cz]) - dist(b.position, [cx, cz]))
      matchedTitle = matchingHints[0].title.trim()
    }

    return {
      polygon,
      area,
      info,
      title: matchedTitle || null,
      wet: matchedTitle ? WET_NAME_RE.test(matchedTitle) : false,
      isEntranceHall: info.hasEntrance,
    }
  })

  // 7. Автоназначение названий безымянным комнатам
  for (const d of drafts) {
    if (!d.title && d.info.hasEntrance) {
      d.title = 'Прихожая'
    }
  }

  let bathCount = drafts.filter((d) => d.wet).length
  for (const d of drafts) {
    if (!d.title && d.info.windowCount === 0 && d.area >= 1.8 && d.area <= 8.5) {
      bathCount += 1
      d.title = bathCount === 1 ? 'Санузел' : `Санузел ${bathCount}`
      d.wet = true
    }
  }

  const hasExplicitKitchen = drafts.some((d) => d.title && /кухн|студи/i.test(d.title))
  const hasExplicitLiving = drafts.some((d) => d.title && /гостин/i.test(d.title))
  const unnamedWindowed = drafts
    .filter((d) => !d.title && d.info.windowCount > 0)
    .sort((a, b) => b.area - a.area)

  if (unnamedWindowed.length > 0 && !hasExplicitKitchen) {
    if (drafts.length >= 4 && unnamedWindowed.length >= 3 && !hasExplicitLiving) {
      unnamedWindowed[0].title = 'Гостиная'
      unnamedWindowed[1].title = 'Кухня'
    } else if (drafts.length >= 4 && hasExplicitLiving) {
      unnamedWindowed[0].title = 'Кухня'
    } else {
      unnamedWindowed[0].title = 'Кухня-гостиная'
    }
  }

  let roomSeq = 0
  let bedroomAssigned = drafts.some((d) => d.title && /спальн/i.test(d.title))
  for (const d of drafts) {
    if (!d.title) {
      if (!bedroomAssigned && (d.info.windowCount > 0 || d.area >= 7)) {
        d.title = 'Спальня'
        bedroomAssigned = true
      } else {
        roomSeq += 1
        d.title = `Комната ${roomSeq}`
      }
    }
    d.wet = WET_NAME_RE.test(d.title)
  }

  // 8. Уникальные id (обязательно 'hall' для входной комнаты или первой прихожей)
  const usedIds = new Set<string>()
  const assignedIds: string[] = new Array(drafts.length).fill('')

  const hallIdx =
    drafts.findIndex((d) => d.isEntranceHall) >= 0
      ? drafts.findIndex((d) => d.isEntranceHall)
      : drafts.findIndex((d) => d.title && /прихож|холл|коридор/i.test(d.title))

  if (hallIdx >= 0) {
    assignedIds[hallIdx] = 'hall'
    usedIds.add('hall')
  }

  for (let i = 0; i < drafts.length; i++) {
    if (assignedIds[i]) continue
    const base = idBaseForTitle(drafts[i].title ?? 'room')
    let candidate = base
    let suffix = 2
    while (usedIds.has(candidate)) {
      candidate = `${base}-${suffix}`
      suffix += 1
    }
    assignedIds[i] = candidate
    usedIds.add(candidate)
  }

  // 9. Безопасные viewpoint и lookAt
  return drafts.map((d, idx): RoomDef => {
    const viewpoint = bestInteriorPoint(d.polygon, [], 0.35)
    let lookAt: Vec2 | null = null

    if (d.info.windowCenters.length > 0) {
      const wc = d.info.windowCenters[0]
      const vx = wc[0] - viewpoint[0]
      const vz = wc[1] - viewpoint[1]
      const dLen = Math.hypot(vx, vz)
      if (dLen >= 0.5) {
        lookAt = [round3(wc[0]), round3(wc[1])]
      }
    }

    if (!lookAt) {
      let bestVertex = d.polygon[0]
      let bestDist = -1
      for (const v of d.polygon) {
        const dv = dist(v, viewpoint)
        if (dv > bestDist) {
          bestDist = dv
          bestVertex = v
        }
      }
      const dx = bestVertex[0] - viewpoint[0]
      const dz = bestVertex[1] - viewpoint[1]
      const len = Math.hypot(dx, dz) || 1
      const step = Math.min(1.5, Math.max(0.8, len * 0.7))
      lookAt = [round3(viewpoint[0] + (dx / len) * step), round3(viewpoint[1] + (dz / len) * step)]
    }

    return {
      id: assignedIds[idx],
      title: d.title ?? `Комната ${idx + 1}`,
      polygon: d.polygon,
      viewpoint,
      lookAt,
      ...(d.wet ? { wet: true } : {}),
    }
  })
}

interface WallEdgeCandidate {
  a: Vec2
  b: Vec2
  length: number
  dir: Vec2
  inward: Vec2
  thickness: number
  freeStart: number
  freeEnd: number
  freeLen: number
}

function findEdgeCandidatesForRoom(
  room: RoomDef,
  allWalls: { wall: WallDef; exterior: boolean }[],
): WallEdgeCandidate[] {
  const poly = room.polygon
  const sign = polygonArea(poly) >= 0 ? 1 : -1
  const candidates: WallEdgeCandidate[] = []

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const length = Math.hypot(dx, dz)
    if (length < 0.8) continue
    const ux = dx / length
    const uz = dz / length
    const inward: Vec2 = [(-uz) * sign, ux * sign]

    // Найти пересекающиеся стены и проёмы на этой грани
    let maxThickness = 0.12
    const blocked: [number, number][] = []

    for (const { wall } of allWalls) {
      const wdx = wall.to[0] - wall.from[0]
      const wdz = wall.to[1] - wall.from[1]
      const wlen = Math.hypot(wdx, wdz)
      if (wlen < 0.05) continue

      const dA = pointToSegmentDist(a, wall.from, wall.to).dist
      const dB = pointToSegmentDist(b, wall.from, wall.to).dist
      const dW1 = pointToSegmentDist(wall.from, a, b).dist
      const dW2 = pointToSegmentDist(wall.to, a, b).dist
      const cross = Math.abs((ux * wdz - uz * wdx) / wlen)
      if (cross > 0.08) continue
      if (Math.min(dA, dW1) > 0.16 && Math.min(dB, dW2) > 0.16) continue
      const midEdge: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const midWall: Vec2 = [(wall.from[0] + wall.to[0]) / 2, (wall.from[1] + wall.to[1]) / 2]
      if (
        pointToSegmentDist(midEdge, wall.from, wall.to).dist > 0.16 &&
        pointToSegmentDist(midWall, a, b).dist > 0.16
      ) {
        continue
      }

      maxThickness = Math.max(maxThickness, wall.thickness)
      for (const op of wall.openings ?? []) {
        const s0 =
          ((wall.from[0] + (wdx / wlen) * op.offset - a[0]) * ux +
            (wall.from[1] + (wdz / wlen) * op.offset - a[1]) * uz)
        const s1 =
          ((wall.from[0] + (wdx / wlen) * (op.offset + op.width) - a[0]) * ux +
            (wall.from[1] + (wdz / wlen) * (op.offset + op.width) - a[1]) * uz)
        const lo = Math.max(0, Math.min(s0, s1) - 0.15)
        const hi = Math.min(length, Math.max(s0, s1) + 0.15)
        if (hi > lo) blocked.push([lo, hi])
      }
    }

    // Вычислить свободные интервалы вдоль грани с отступом 0.16 м от углов
    const pad = 0.16
    blocked.sort((m, n) => m[0] - n[0])
    let cursor = pad
    const intervals: [number, number][] = []
    for (const [b0, b1] of blocked) {
      if (b0 > cursor) intervals.push([cursor, Math.min(length - pad, b0)])
      cursor = Math.max(cursor, b1)
    }
    if (cursor < length - pad) intervals.push([cursor, length - pad])

    let bestInterval: [number, number] = [pad, length - pad]
    let bestLen = -1
    for (const [s0, s1] of intervals) {
      if (s1 - s0 > bestLen) {
        bestLen = s1 - s0
        bestInterval = [s0, s1]
      }
    }

    if (bestLen < 0.6 && length >= 1.6) {
      bestInterval = [pad, length - pad]
      bestLen = length - pad * 2
    }

    candidates.push({
      a,
      b,
      length,
      dir: [ux, uz],
      inward,
      thickness: maxThickness,
      freeStart: bestInterval[0],
      freeEnd: bestInterval[1],
      freeLen: Math.max(0, bestLen),
    })
  }

  return candidates
}

function buildKitchenRuns(
  rooms: RoomDef[],
  allWalls: { wall: WallDef; exterior: boolean }[],
): { kitchenRoom: RoomDef; linear: KitchenRun[]; corner: KitchenRun[] } {
  const dryRooms = rooms.filter((r) => !r.wet)
  const kitchenRoom =
    rooms.find((r) => /кухн/i.test(r.title)) ??
    rooms.find((r) => /гостин|студи/i.test(r.title)) ??
    [...dryRooms].sort((a, b) => Math.abs(polygonArea(b.polygon)) - Math.abs(polygonArea(a.polygon)))[0] ??
    rooms[0]

  const candidates = findEdgeCandidatesForRoom(kitchenRoom, allWalls)
  const sorted = [...candidates].sort((a, b) => {
    const aGood = a.freeLen >= 1.8 ? 1 : 0
    const bGood = b.freeLen >= 1.8 ? 1 : 0
    if (aGood !== bGood) return bGood - aGood
    return b.freeLen - a.freeLen
  })

  const primary = sorted[0]
  if (!primary) {
    const c = roomLabelPoint(kitchenRoom)
    const fallbackRun: KitchenRun = {
      from: [round3(c[0] - 0.9), round3(c[1])],
      to: [round3(c[0] + 0.9), round3(c[1])],
      facing: [0, 1],
    }
    return { kitchenRoom, linear: [fallbackRun], corner: [fallbackRun] }
  }

  const runLength = Math.min(3.1, Math.max(1.2, primary.freeLen))
  const startOff = primary.freeStart
  const endOff = Math.min(primary.freeEnd, startOff + runLength)
  const wallInset = primary.thickness / 2 + 0.01

  const makeRun = (c: WallEdgeCandidate, s0: number, s1: number): KitchenRun => ({
    from: [
      round3(c.a[0] + c.dir[0] * s0 + c.inward[0] * wallInset),
      round3(c.a[1] + c.dir[1] * s0 + c.inward[1] * wallInset),
    ],
    to: [
      round3(c.a[0] + c.dir[0] * s1 + c.inward[0] * wallInset),
      round3(c.a[1] + c.dir[1] * s1 + c.inward[1] * wallInset),
    ],
    facing: [round3(c.inward[0]), round3(c.inward[1])],
  })

  const primaryRun = makeRun(primary, startOff, endOff)
  const cornerRuns: KitchenRun[] = [primaryRun]

  // Ищем смежную стену для угловой кухни
  const pIdx = candidates.indexOf(primary)
  if (pIdx >= 0 && candidates.length >= 2) {
    const prevCand = candidates[(pIdx - 1 + candidates.length) % candidates.length]
    const nextCand = candidates[(pIdx + 1) % candidates.length]

    const tryAdj = (adj: WallEdgeCandidate, nearEnd: boolean): KitchenRun | null => {
      if (adj === primary || adj.freeLen < 1.3) return null
      // Отступаем 0.68 м от угла, чтобы шкафы двух рядов не пересекались
      const adjInset = adj.thickness / 2 + 0.01
      const s0 = nearEnd ? Math.max(adj.freeStart, 0.68) : adj.freeStart
      const s1 = nearEnd
        ? Math.min(adj.freeEnd, s0 + 1.5)
        : Math.min(adj.freeEnd, adj.length - 0.68)
      const clampedS0 = nearEnd ? s0 : Math.max(adj.freeStart, s1 - 1.5)
      if (s1 - clampedS0 < 0.75) return null
      return {
        from: [
          round3(adj.a[0] + adj.dir[0] * clampedS0 + adj.inward[0] * adjInset),
          round3(adj.a[1] + adj.dir[1] * clampedS0 + adj.inward[1] * adjInset),
        ],
        to: [
          round3(adj.a[0] + adj.dir[0] * s1 + adj.inward[0] * adjInset),
          round3(adj.a[1] + adj.dir[1] * s1 + adj.inward[1] * adjInset),
        ],
        facing: [round3(adj.inward[0]), round3(adj.inward[1])],
      }
    }

    const adjRun =
      (startOff < 0.35 ? tryAdj(prevCand, false) : null) ??
      (primary.length - endOff < 0.35 ? tryAdj(nextCand, true) : null) ??
      tryAdj(nextCand, true) ??
      tryAdj(prevCand, false)

    if (adjRun) cornerRuns.push(adjRun)
  }

  return { kitchenRoom, linear: [primaryRun], corner: cornerRuns }
}

function collectDoorClearanceRects(allWalls: WallDef[]): Rect[] {
  const zones: Rect[] = []
  for (const w of allWalls) {
    const dx = w.to[0] - w.from[0]
    const dz = w.to[1] - w.from[1]
    const len = Math.hypot(dx, dz)
    if (len < 0.05) continue
    for (const op of w.openings ?? []) {
      if (op.type === 'window') continue
      const midOff = op.offset + op.width / 2
      const mx = w.from[0] + (dx / len) * midOff
      const mz = w.from[1] + (dz / len) * midOff
      const r = Math.max(0.85, op.width * 0.65)
      zones.push({ minX: mx - r, maxX: mx + r, minZ: mz - r, maxZ: mz + r })
    }
  }
  return zones
}

function canPlaceFurniture(
  item: FurnitureDef,
  room: RoomDef,
  obstacles: Rect[],
  doorZones: Rect[],
): boolean {
  const rect = furnitureRect(item)
  const corners = rectCorners(rect)
  for (const c of corners) {
    if (!pointInPolygon(c, room.polygon)) return false
    if (distToPolygonEdges(c, room.polygon) < 0.02) return false
  }
  const center: Vec2 = [item.at[0], item.at[1]]
  if (!pointInPolygon(center, room.polygon)) return false

  for (const obs of obstacles) {
    if (rectsOverlap(rect, obs, 0.12)) return false
  }
  for (const dz of doorZones) {
    if (rectsOverlap(rect, dz, 0.05)) return false
  }
  return true
}

function tryPlaceAgainstWall(
  room: RoomDef,
  type: FurnitureDef['type'],
  size: [number, number, number],
  allWalls: { wall: WallDef; exterior: boolean }[],
  obstacles: Rect[],
  doorZones: Rect[],
): FurnitureDef | null {
  const edges = findEdgeCandidatesForRoom(room, allWalls).sort((a, b) => b.freeLen - a.freeLen)
  for (const edge of edges) {
    if (edge.freeLen < size[0] * 0.85) continue
    const horizontal = Math.abs(edge.dir[0]) >= Math.abs(edge.dir[1])
    let rotation = 0
    if (horizontal) {
      rotation = edge.inward[1] >= 0 ? 0 : 180
    } else {
      rotation = edge.inward[0] >= 0 ? 90 : 270
    }
    const offsetFromWall = edge.thickness / 2 + size[1] / 2 + 0.04
    const fractions = [0.5, 0.35, 0.65]
    for (const f of fractions) {
      const along = edge.freeStart + edge.freeLen * f
      const at: Vec2 = [
        round3(edge.a[0] + edge.dir[0] * along + edge.inward[0] * offsetFromWall),
        round3(edge.a[1] + edge.dir[1] * along + edge.inward[1] * offsetFromWall),
      ]
      const candidate: FurnitureDef = { type, at, size, rotation }
      if (canPlaceFurniture(candidate, room, obstacles, doorZones)) {
        return candidate
      }
    }
  }
  return null
}

function tryPlaceInCenter(
  room: RoomDef,
  type: FurnitureDef['type'],
  size: [number, number, number],
  obstacles: Rect[],
  doorZones: Rect[],
): FurnitureDef | null {
  const c = bestInteriorPoint(room.polygon, [...obstacles, ...doorZones], 0.25)
  for (const rotation of [0, 90]) {
    const candidate: FurnitureDef = { type, at: c, size, rotation }
    if (canPlaceFurniture(candidate, room, obstacles, doorZones)) {
      return candidate
    }
  }
  return null
}

function placeBasicFurniture(
  rooms: RoomDef[],
  kitchenRoom: RoomDef,
  allWalls: { wall: WallDef; exterior: boolean }[],
  kitchenRuns: KitchenRun[],
): FurnitureDef[] {
  const furniture: FurnitureDef[] = []
  const obstacles: Rect[] = kitchenRuns.map(kitchenRunRect)
  const doorZones = collectDoorClearanceRects(allWalls.map((w) => w.wall))

  const pushItem = (item: FurnitureDef | null) => {
    if (!item) return
    furniture.push(item)
    obstacles.push(furnitureRect(item))
  }

  for (const room of rooms) {
    if (room.wet) {
      pushItem(tryPlaceAgainstWall(room, 'bathtub', [1.5, 0.7, 0.55], allWalls, obstacles, doorZones))
      pushItem(tryPlaceAgainstWall(room, 'sink', [0.55, 0.42, 0.85], allWalls, obstacles, doorZones))
      pushItem(tryPlaceAgainstWall(room, 'toilet', [0.38, 0.54, 0.45], allWalls, obstacles, doorZones))
      continue
    }

    if (/спальн/i.test(room.title)) {
      pushItem(tryPlaceAgainstWall(room, 'bed', [1.5, 2.0, 0.5], allWalls, obstacles, doorZones))
      continue
    }

    if (room.id === kitchenRoom.id || /гостин|студи/i.test(room.title)) {
      pushItem(tryPlaceAgainstWall(room, 'sofa', [1.8, 0.85, 0.8], allWalls, obstacles, doorZones))
      pushItem(tryPlaceInCenter(room, 'table', [1.0, 0.65, 0.75], obstacles, doorZones))
      continue
    }

    if (room.id === 'hall' && furniture.length < 4) {
      pushItem(tryPlaceAgainstWall(room, 'cabinet', [1.0, 0.5, 2.2], allWalls, obstacles, doorZones))
    }
  }

  return furniture
}

function roomsWord(count: number): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'комната'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'комнаты'
  return 'комнат'
}

export function buildApartmentFromWalls(params: {
  id?: string
  title: string
  source: 'dxf' | 'dwg' | 'trace'
  wallHeight: number
  shellWalls: WallDef[]
  interiorWalls: WallDef[]
  roomHints?: RoomHint[]
}): ApartmentDef {
  const { shellWalls, interiorWalls, roomHints, wallHeight, source } = params
  const rooms = detectRooms(shellWalls, interiorWalls, roomHints)

  const allWallsMeta = [
    ...shellWalls.map((wall) => ({ wall, exterior: true })),
    ...interiorWalls.map((wall) => ({ wall, exterior: false })),
  ]

  const roomsArea = rooms.reduce((sum, r) => sum + Math.abs(polygonArea(r.polygon)), 0)
  const area = round1(Math.max(1, roomsArea))
  const basePrice = Math.round((area * 62000) / 10000) * 10000

  const { kitchenRoom, linear, corner } = buildKitchenRuns(rooms, allWallsMeta)
  const cornerRects = corner.map(kitchenRunRect)
  const furniture = placeBasicFurniture(rooms, kitchenRoom, allWallsMeta, corner)
  const allObstacles: Rect[] = [...furniture.map(furnitureRect), ...cornerRects]

  // Перепроверяем viewpoint каждой комнаты с учётом расставленной мебели и кухни
  const safeRooms = rooms.map((room): RoomDef => {
    const safeVp = bestInteriorPoint(room.polygon, allObstacles, 0.4)
    let lookAt = room.lookAt
    if (dist(safeVp, lookAt) < 0.4) {
      lookAt = [round3(safeVp[0] + 1.2), round3(safeVp[1])]
    }
    return { ...room, viewpoint: safeVp, lookAt }
  })

  // Фокус на двери и на кухню
  const hallRoom = safeRooms.find((r) => r.id === 'hall') ?? safeRooms[0]
  let doorTarget: Vec2 = roomLabelPoint(hallRoom)
  let doorFrom: Vec2 = hallRoom.viewpoint

  const candidateDoorWall =
    interiorWalls.find((w) => w.openings?.some((o) => o.type === 'door')) ??
    shellWalls.find((w) => w.openings?.some((o) => o.type === 'door'))

  if (candidateDoorWall) {
    const op = candidateDoorWall.openings!.find((o) => o.type === 'door')!
    const dx = candidateDoorWall.to[0] - candidateDoorWall.from[0]
    const dz = candidateDoorWall.to[1] - candidateDoorWall.from[1]
    const len = Math.hypot(dx, dz) || 1
    const midOff = op.offset + op.width / 2
    doorTarget = [
      round3(candidateDoorWall.from[0] + (dx / len) * midOff),
      round3(candidateDoorWall.from[1] + (dz / len) * midOff),
    ]
    const nx = -dz / len
    const nz = dx / len
    const side1: Vec2 = [doorTarget[0] + nx * 1.2, doorTarget[1] + nz * 1.2]
    const side2: Vec2 = [doorTarget[0] - nx * 1.2, doorTarget[1] - nz * 1.2]
    const roomNear =
      safeRooms.find((r) => r.id === 'hall' && (pointInPolygon(side1, r.polygon) || pointInPolygon(side2, r.polygon))) ??
      safeRooms.find((r) => pointInPolygon(side1, r.polygon) || pointInPolygon(side2, r.polygon)) ??
      hallRoom
    const probe = pointInPolygon(side1, roomNear.polygon) ? side1 : side2
    doorFrom =
      clampToRoom(roomNear.polygon, probe, 0.4, allObstacles) ??
      roomNear.viewpoint
  }

  const primaryKitchen = linear[0]
  const kMid: Vec2 = [
    round3((primaryKitchen.from[0] + primaryKitchen.to[0]) / 2 + primaryKitchen.facing[0] * 0.3),
    round3((primaryKitchen.from[1] + primaryKitchen.to[1]) / 2 + primaryKitchen.facing[1] * 0.3),
  ]
  const kFromProbe: Vec2 = [
    round3(kMid[0] + primaryKitchen.facing[0] * 1.7),
    round3(kMid[1] + primaryKitchen.facing[1] * 1.7),
  ]
  const safeKitchenRoom = safeRooms.find((r) => r.id === kitchenRoom.id) ?? safeRooms[0]
  const kFrom =
    clampToRoom(safeKitchenRoom.polygon, kFromProbe, 0.4, allObstacles) ??
    safeKitchenRoom.viewpoint

  const focus: Record<string, FocusPoint> = {
    doors: {
      target: doorTarget,
      from: [round3(doorFrom[0]), round3(doorFrom[1])],
      distance: 9,
    },
    kitchen: {
      target: kMid,
      from: [round3(kFrom[0]), round3(kFrom[1])],
    },
  }

  const layoutId = 'imported-main'
  const layout: LayoutDef = {
    id: layoutId,
    title: 'Базовая планировка',
    description: `${safeRooms.length} ${roomsWord(safeRooms.length)}, площадь ${round1(area)} м²`,
    price: 0,
    rooms: safeRooms,
    walls: interiorWalls,
    kitchen: {
      linear: { runs: linear },
      corner: { runs: corner },
    },
    furniture,
    focus,
  }

  return {
    id: params.id ?? `custom-${Date.now().toString(36)}`,
    code: source === 'dwg' ? 'DWG' : source === 'dxf' ? 'DXF' : 'ПЛАН',
    title: params.title.trim() || 'Загруженная квартира',
    subtitle:
      source === 'dwg'
        ? 'Импортировано из файла AutoCAD (DWG)'
        : source === 'dxf'
          ? 'Импортировано из DXF-чертежа'
          : 'Оцифровано по подложке плана',
    floorInfo: `${safeRooms.length} ${roomsWord(safeRooms.length)} · потолки ${round2(wallHeight).toLocaleString('ru-RU')} м`,
    area,
    basePrice,
    wallHeight: round2(wallHeight),
    source,
    createdAt: new Date().toISOString(),
    baseLayoutId: layoutId,
    shell: { walls: shellWalls },
    layouts: [layout],
  }
}
