import type { ApartmentDef, Opening, Vec2, WallDef } from '../config/types'
import { buildApartmentFromWalls, type RoomHint } from './roomDetect'

export type LayerRole =
  | 'ext'
  | 'int'
  | 'wall'
  | 'door'
  | 'window'
  | 'opening_mix'
  | 'rooms'
  | 'ignore'
  | 'generic'

export interface RawCadSegment {
  layer: string
  x1: number
  y1: number
  x2: number
  y2: number
  roleOverride?: LayerRole
}

export interface RawCadArc {
  layer: string
  cx: number
  cy: number
  r: number
}

export interface RawCadText {
  layer: string
  x: number
  y: number
  text: string
  roleOverride?: LayerRole
}

export interface CadImportOptions {
  id?: string
  title?: string
  wallHeight?: number
  source?: 'dxf' | 'dwg'
  unitScaleOverride?: number
  layerOverrides?: Record<string, LayerRole>
  collapseDoubleLines?: boolean
  ignoreLayers?: Set<string>
}

export interface DxfImportResult {
  apartment: ApartmentDef
  warnings: string[]
  stats: {
    scaleToMeters: number
    shellWalls: number
    interiorWalls: number
    doors: number
    windows: number
    rooms: number
  }
}

interface MeterSegment {
  role: 'ext' | 'int' | 'wall' | 'generic' | 'door' | 'window' | 'opening_mix'
  from: Vec2
  to: Vec2
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

export function classifyLayer(layerName: string): LayerRole {
  const s = layerName.trim()
  if (!s) return 'generic'
  if (/^defpoints$/i.test(s)) return 'ignore'
  if (/(^|[_\-\s\d])(rooms?|rooms?_text|a-area|помещ|комнат)/i.test(s)) return 'rooms'
  if (/room|area/i.test(s) && !/wall|door|win/i.test(s)) return 'rooms'
  if (/^a-cl$/i.test(s)) return 'ignore'
  if (
    /(kitch|furn|dims?|hatch|plumb|san|fixt|elec|ceil|light|grid|title|border|anno|symb|view|viewport|размер|мебел|кухн|штрих)/i.test(
      s,
    )
  ) {
    return 'ignore'
  }
  const hasDoor = /(^|[_\-\s\d])doors?($|[_\-\s\d])|a-door|двер/i.test(s) || /door/i.test(s)
  const hasWin = /(^|[_\-\s\d])win(dows?)?($|[_\-\s\d])|a-win|a-glaz|окн|окон/i.test(s) || /wind/i.test(s)
  if (hasDoor && hasWin) return 'opening_mix'
  if (hasDoor) return 'door'
  if (hasWin) return 'window'

  if (/^(01_)?walls?_ext$/i.test(s) || /(^|[_\-\s\d])ext($|[_\-\s\d])|shell|наруж/i.test(s)) {
    return 'ext'
  }
  if (
    /^(02_)?walls?_int$/i.test(s) ||
    /(^|[_\-\s\d])int($|[_\-\s\d])|partition|перегород|внутр/i.test(s)
  ) {
    return 'int'
  }
  if (/wall|a-wall|стен/i.test(s)) return 'wall'
  return 'generic'
}

export function normalizeRoomTitle(raw: string): string {
  const s = raw.replace(/\s+/g, ' ').trim()
  if (!s) return s
  const upper = s.toUpperCase()
  if (/^(MASTER\s+)?BED\s*ROOM\b/.test(upper)) {
    return upper.includes('MASTER') ? 'Мастер-спальня' : 'Спальня'
  }
  if (/^(LIVING\s*ROOM|LIVING|LOUNGE|FAMILY\s*ROOM)\b/.test(upper)) return 'Гостиная'
  if (/^(KITCHENETTE|KITCHEN\s*DINING|KITCHEN)\b/.test(upper)) return 'Кухня'
  if (/^(BATH\s*ROOM|BATHROOM|TOILET|WC|RESTROOM|LAVATORY|SHOWER)\b/.test(upper)) return 'Санузел'
  if (/^(HALL|HALLWAY|FOYER|ENTRY|ENTRYWAY|CORRIDOR|VESTIBULE)\b/.test(upper)) return 'Прихожая'
  if (/^(CLOSET|WALK.?IN|WARDROBE|STORAGE|PANTRY)\b/.test(upper)) return 'Гардеробная'
  if (/^(DINING\s*ROOM|DINING)\b/.test(upper)) return 'Столовая'
  if (/^(STUDY|OFFICE|CABINET)\b/.test(upper)) return 'Кабинет'
  if (/^(BALCONY|LOGGIA|TERRACE)\b/.test(upper)) return 'Лоджия'
  if (/^(STUDIO)\b/.test(upper)) return 'Студия'
  return s
}

export function cleanMtext(raw: string): string {
  let out = raw
  out = out.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  out = out.replace(/%%d/gi, '°').replace(/%%p/gi, '±').replace(/%%c/gi, 'Ø')
  out = out.replace(/\\P/g, ' ').replace(/\\~/g, ' ').replace(/\\p[^;]*;/g, ' ')
  out = out.replace(/\\[fCHWTQA][^;]*;/g, '')
  out = out.replace(/\\[LlOoKk]/g, '')
  out = out.replace(/\\S([^;^]*)\^([^;]*);/g, '$1/$2')
  out = out.replace(/[{}]/g, '')
  return out.replace(/\s+/g, ' ').trim()
}

export function looksLikeRoomLabel(text: string): boolean {
  const s = text.trim()
  if (s.length < 2 || s.length > 42) return false
  if (/^[\d.,\s+\-*/×xXм²m2°±Ø=]+$/i.test(s)) return false
  if (/^(s|h|пл|отм)\s*=/i.test(s)) return false
  if (/^\d+([.,]\d+)?\s*(м2|м²|мм|см|м|sf|sq\.?\s*ft)$/i.test(s)) return false
  if (/(ground|first|second|typical)?\s*floor\s*plan|scale\s*1\s*:|dwg|section|elevation/i.test(s)) return false
  return /[а-яёa-z]/i.test(s)
}

function parseDxfEntities(dxfText: string): {
  segments: RawCadSegment[]
  arcs: RawCadArc[]
  texts: RawCadText[]
} {
  const lines = dxfText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
  const pairs: { code: number; val: string }[] = []
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i].trim())
    if (!Number.isFinite(code)) continue
    pairs.push({ code, val: lines[i + 1].trim() })
  }

  let startIdx = 0
  let endIdx = pairs.length
  for (let i = 0; i + 1 < pairs.length; i++) {
    if (pairs[i].code === 0 && pairs[i].val === 'SECTION' && pairs[i + 1].code === 2 && pairs[i + 1].val === 'ENTITIES') {
      startIdx = i + 2
      for (let j = startIdx; j < pairs.length; j++) {
        if (pairs[j].code === 0 && pairs[j].val === 'ENDSEC') {
          endIdx = j
          break
        }
      }
      break
    }
  }

  const segments: RawCadSegment[] = []
  const arcs: RawCadArc[] = []
  const texts: RawCadText[] = []

  let entityType = ''
  let layer = '0'
  let flags = 0
  let x1: number | null = null
  let y1: number | null = null
  let x2: number | null = null
  let y2: number | null = null
  let radius: number | null = null
  let polyVerts: { x: number; y: number }[] = []
  let pendingX: number | null = null
  let textParts: string[] = []
  let textMain = ''
  let inPolyline = false
  let polylineLayer = '0'
  let polylineFlags = 0
  let polylineVerts: { x: number; y: number }[] = []

  const flushEntity = () => {
    if (!entityType) return
    const role = classifyLayer(layer)

    if (entityType === 'LINE') {
      if (role !== 'ignore' && role !== 'rooms' && x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        segments.push({ layer, x1, y1, x2, y2 })
      }
    } else if (entityType === 'LWPOLYLINE') {
      if (pendingX !== null) {
        polyVerts.push({ x: pendingX, y: 0 })
        pendingX = null
      }
      if (role !== 'ignore' && role !== 'rooms' && polyVerts.length >= 2) {
        const closed = (flags & 1) !== 0
        const count = closed ? polyVerts.length : polyVerts.length - 1
        for (let k = 0; k < count; k++) {
          const a = polyVerts[k]
          const b = polyVerts[(k + 1) % polyVerts.length]
          segments.push({ layer, x1: a.x, y1: a.y, x2: b.x, y2: b.y })
        }
      }
    } else if (entityType === 'ARC') {
      if (x1 !== null && y1 !== null && radius !== null && radius > 0) {
        arcs.push({ layer, cx: x1, cy: y1, r: radius })
      }
    } else if (entityType === 'VERTEX' && inPolyline) {
      if (x1 !== null && y1 !== null) {
        polylineVerts.push({ x: x1, y: y1 })
      }
    } else if (entityType === 'TEXT' || entityType === 'MTEXT') {
      const combined = cleanMtext([...textParts, textMain].join(''))
      if (x1 !== null && y1 !== null && combined) {
        texts.push({ layer, x: x1, y: y1, text: combined })
      }
    }
  }

  for (let i = startIdx; i < endIdx; i++) {
    const { code, val } = pairs[i]
    if (code === 0) {
      flushEntity()

      if (val === 'POLYLINE') {
        inPolyline = true
        polylineLayer = '0'
        polylineFlags = 0
        polylineVerts = []
      } else if (val === 'SEQEND' && inPolyline) {
        const role = classifyLayer(polylineLayer)
        if (role !== 'ignore' && role !== 'rooms' && polylineVerts.length >= 2) {
          const closed = (polylineFlags & 1) !== 0
          const count = closed ? polylineVerts.length : polylineVerts.length - 1
          for (let k = 0; k < count; k++) {
            const a = polylineVerts[k]
            const b = polylineVerts[(k + 1) % polylineVerts.length]
            segments.push({ layer: polylineLayer, x1: a.x, y1: a.y, x2: b.x, y2: b.y })
          }
        }
        inPolyline = false
        polylineVerts = []
      }

      entityType = val
      layer = '0'
      flags = 0
      x1 = null
      y1 = null
      x2 = null
      y2 = null
      radius = null
      polyVerts = []
      pendingX = null
      textParts = []
      textMain = ''
      continue
    }

    if (entityType === 'POLYLINE') {
      if (code === 8) polylineLayer = val
      else if (code === 70) polylineFlags = Number(val) || 0
      continue
    }

    if (code === 8) {
      layer = val
    } else if (code === 70) {
      flags = Number(val) || 0
    } else if (code === 10) {
      const num = Number(val)
      if (Number.isFinite(num)) {
        if (entityType === 'LWPOLYLINE') {
          if (pendingX !== null) polyVerts.push({ x: pendingX, y: 0 })
          pendingX = num
        } else {
          x1 = num
        }
      }
    } else if (code === 20) {
      const num = Number(val)
      if (Number.isFinite(num)) {
        if (entityType === 'LWPOLYLINE') {
          if (pendingX !== null) {
            polyVerts.push({ x: pendingX, y: num })
            pendingX = null
          }
        } else {
          y1 = num
        }
      }
    } else if (code === 11) {
      const num = Number(val)
      if (Number.isFinite(num)) x2 = num
    } else if (code === 21) {
      const num = Number(val)
      if (Number.isFinite(num)) y2 = num
    } else if (code === 40 && entityType === 'ARC') {
      const num = Number(val)
      if (Number.isFinite(num)) radius = num
    } else if (code === 3 && entityType === 'MTEXT') {
      textParts.push(val)
    } else if (code === 1 && (entityType === 'TEXT' || entityType === 'MTEXT')) {
      textMain = val
    }
  }
  flushEntity()

  return { segments, arcs, texts }
}

function pointToLinePerp(p: Vec2, origin: Vec2, dir: Vec2): { perp: number; along: number } {
  const dx = p[0] - origin[0]
  const dz = p[1] - origin[1]
  const along = dx * dir[0] + dz * dir[1]
  const perp = Math.abs(dx * -dir[1] + dz * dir[0])
  return { perp, along }
}

function pointToLineSigned(p: Vec2, origin: Vec2, dir: Vec2): { signedPerp: number; along: number } {
  const dx = p[0] - origin[0]
  const dz = p[1] - origin[1]
  const along = dx * dir[0] + dz * dir[1]
  const signedPerp = dx * -dir[1] + dz * dir[0]
  return { signedPerp, along }
}

interface CollinearGroup {
  role: 'ext' | 'int' | 'wall' | 'generic'
  origin: Vec2
  dir: Vec2
  thicknessHint?: number
  intervals: { t0: number; t1: number }[]
}

function buildCollinearGroups(segments: MeterSegment[]): CollinearGroup[] {
  const groups: CollinearGroup[] = []

  for (const seg of segments) {
    if (seg.role !== 'ext' && seg.role !== 'int' && seg.role !== 'wall' && seg.role !== 'generic') continue
    const dx = seg.to[0] - seg.from[0]
    const dz = seg.to[1] - seg.from[1]
    const len = Math.hypot(dx, dz)
    if (len < 0.005) continue

    let ux = dx / len
    let uz = dz / len
    if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uz < 0)) {
      ux = -ux
      uz = -uz
    }

    let targetGroup: CollinearGroup | null = null
    for (const g of groups) {
      if (g.role !== seg.role) continue
      const cross = Math.abs(g.dir[0] * uz - g.dir[1] * ux)
      if (cross > Math.sin((2 * Math.PI) / 180)) continue
      const d1 = pointToLinePerp(seg.from, g.origin, g.dir).perp
      const d2 = pointToLinePerp(seg.to, g.origin, g.dir).perp
      if (d1 <= 0.05 && d2 <= 0.05) {
        targetGroup = g
        break
      }
    }

    if (!targetGroup) {
      targetGroup = {
        role: seg.role,
        origin: seg.from,
        dir: [ux, uz],
        intervals: [],
      }
      groups.push(targetGroup)
    }

    const a1 = pointToLinePerp(seg.from, targetGroup.origin, targetGroup.dir).along
    const a2 = pointToLinePerp(seg.to, targetGroup.origin, targetGroup.dir).along
    targetGroup.intervals.push({ t0: Math.min(a1, a2), t1: Math.max(a1, a2) })
  }

  return groups
}

function mergeTouchingIntervals(intervals: { t0: number; t1: number }[], gapTol = 0.05): { t0: number; t1: number }[] {
  if (intervals.length === 0) return []
  const sorted = [...intervals].sort((a, b) => a.t0 - b.t0)
  const out: { t0: number; t1: number }[] = [{ ...sorted[0] }]
  for (let i = 1; i < sorted.length; i++) {
    const iv = sorted[i]
    const prev = out[out.length - 1]
    if (iv.t0 - prev.t1 <= gapTol) {
      prev.t1 = Math.max(prev.t1, iv.t1)
    } else {
      out.push({ ...iv })
    }
  }
  return out
}

function overlapIntervals(a: { t0: number; t1: number }[], b: { t0: number; t1: number }[]): number {
  let sum = 0
  for (const ia of a) {
    for (const ib of b) {
      const ov = Math.min(ia.t1, ib.t1) - Math.max(ia.t0, ib.t0)
      if (ov > 0) sum += ov
    }
  }
  return sum
}

/**
 * Схлопывает двойные параллельные линии CAD-стен (на расстоянии 0.08..0.44 м)
 * в единые осевые линии стены с реальной толщиной.
 */
function collapseDoubleWallGroups(groups: CollinearGroup[], force?: boolean): CollinearGroup[] {
  const maxCosAngle = Math.sin((2 * Math.PI) / 180)
  interface PairCandidate {
    i: number
    j: number
    dist: number
    overlap: number
    score: number
  }
  const candidates: PairCandidate[] = []

  const spansByGroup = groups.map((g) => mergeTouchingIntervals(g.intervals, 0.25))

  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const ga = groups[i]
      const gb = groups[j]
      const cross = Math.abs(ga.dir[0] * gb.dir[1] - ga.dir[1] * gb.dir[0])
      if (cross > maxCosAngle) continue
      const p = pointToLinePerp(gb.origin, ga.origin, ga.dir)
      if (p.perp < 0.08 || p.perp > 0.44) continue
      const shiftedB = spansByGroup[j].map((iv) => {
        const pt0: Vec2 = [gb.origin[0] + gb.dir[0] * iv.t0, gb.origin[1] + gb.dir[1] * iv.t0]
        const pt1: Vec2 = [gb.origin[0] + gb.dir[0] * iv.t1, gb.origin[1] + gb.dir[1] * iv.t1]
        const a0 = pointToLinePerp(pt0, ga.origin, ga.dir).along
        const a1 = pointToLinePerp(pt1, ga.origin, ga.dir).along
        return { t0: Math.min(a0, a1), t1: Math.max(a0, a1) }
      })
      const ov = overlapIntervals(spansByGroup[i], shiftedB)
      if (ov < 0.28) continue
      candidates.push({ i, j, dist: p.perp, overlap: ov, score: ov / (0.05 + p.perp) })
    }
  }

  // Если не запрошено принудительно — включаем схлопывание только когда явно присутствуют >= 2 пар двойных линий
  if (!force && candidates.length < 2) {
    return groups
  }

  candidates.sort((a, b) => b.score - a.score)
  const used = new Set<number>()
  const result: CollinearGroup[] = []

  for (const pair of candidates) {
    if (used.has(pair.i) || used.has(pair.j)) continue
    used.add(pair.i)
    used.add(pair.j)

    const ga = groups[pair.i]
    const gb = groups[pair.j]
    const signed = pointToLineSigned(gb.origin, ga.origin, ga.dir).signedPerp
    const nx = -ga.dir[1]
    const nz = ga.dir[0]
    const centerOrigin: Vec2 = [
      round3(ga.origin[0] + nx * (signed / 2)),
      round3(ga.origin[1] + nz * (signed / 2)),
    ]

    const projA = ga.intervals.map((iv) => {
      const p0: Vec2 = [ga.origin[0] + ga.dir[0] * iv.t0, ga.origin[1] + ga.dir[1] * iv.t0]
      const p1: Vec2 = [ga.origin[0] + ga.dir[0] * iv.t1, ga.origin[1] + ga.dir[1] * iv.t1]
      const a0 = pointToLinePerp(p0, centerOrigin, ga.dir).along
      const a1 = pointToLinePerp(p1, centerOrigin, ga.dir).along
      return { t0: Math.min(a0, a1), t1: Math.max(a0, a1) }
    })
    const projB = gb.intervals.map((iv) => {
      const p0: Vec2 = [gb.origin[0] + gb.dir[0] * iv.t0, gb.origin[1] + gb.dir[1] * iv.t0]
      const p1: Vec2 = [gb.origin[0] + gb.dir[0] * iv.t1, gb.origin[1] + gb.dir[1] * iv.t1]
      const a0 = pointToLinePerp(p0, centerOrigin, ga.dir).along
      const a1 = pointToLinePerp(p1, centerOrigin, ga.dir).along
      return { t0: Math.min(a0, a1), t1: Math.max(a0, a1) }
    })

    // Сливаем обе грани: внутри стены короткие разрывы шириной в стык <= 0.16 м (от примыкания перегородок) схлопываем
    const mergedBoth = mergeTouchingIntervals([...projA, ...projB], 0.17)
    const role = ga.role === 'ext' || gb.role === 'ext' ? 'ext' : ga.role === 'int' || gb.role === 'int' ? 'int' : ga.role

    result.push({
      role,
      origin: centerOrigin,
      dir: ga.dir,
      thicknessHint: round3(pair.dist),
      intervals: mergedBoth,
    })
  }

  for (let i = 0; i < groups.length; i++) {
    if (!used.has(i)) result.push(groups[i])
  }

  return result
}

interface OpeningCandidate {
  kind: 'door' | 'window' | 'opening_mix'
  from: Vec2
  to: Vec2
  len: number
}

function hasNearbyArc(mid: Vec2, openingLen: number, arcs: MeterArc[]): boolean {
  for (const arc of arcs) {
    if (arc.r < 0.45 || arc.r > 1.45) continue
    if (Math.abs(arc.r - openingLen) > 0.45) continue
    const d = Math.hypot(mid[0] - arc.cx, mid[1] - arc.cy)
    if (d <= arc.r + 0.35) return true
  }
  return false
}

interface MeterArc {
  cx: number
  cy: number
  r: number
}

function extractWallDefFromGroup(
  group: CollinearGroup,
  openingCandidates: OpeningCandidate[],
  arcs: MeterArc[],
  hasExplicitOpenings: boolean,
  hasExplicitWallLayers: boolean,
): { from: Vec2; to: Vec2; role: 'ext' | 'int' | 'wall' | 'generic'; thicknessHint?: number; openings: Opening[] }[] {
  const maxAngleSin = Math.sin((12 * Math.PI) / 180)
  const perpTolerance = Math.max(0.18, (group.thicknessHint ?? 0.2) * 0.7 + 0.08)

  interface ProjectedOpening {
    kind: 'door' | 'window'
    t0: number
    t1: number
  }
  const lineOpenings: ProjectedOpening[] = []

  for (const op of openingCandidates) {
    if (op.len < 0.45 || op.len > 3.5) continue
    const dx = op.to[0] - op.from[0]
    const dz = op.to[1] - op.from[1]
    const ux = dx / op.len
    const uz = dz / op.len
    const cross = Math.abs(group.dir[0] * uz - group.dir[1] * ux)
    if (cross > maxAngleSin) continue
    const p1 = pointToLinePerp(op.from, group.origin, group.dir)
    const p2 = pointToLinePerp(op.to, group.origin, group.dir)
    if (p1.perp > perpTolerance || p2.perp > perpTolerance) continue
    const t0 = Math.min(p1.along, p2.along)
    const t1 = Math.max(p1.along, p2.along)
    if (t1 - t0 < 0.45) continue

    let resolvedKind: 'door' | 'window'
    if (op.kind === 'opening_mix') {
      const midPt: Vec2 = [(op.from[0] + op.to[0]) / 2, (op.from[1] + op.to[1]) / 2]
      if (hasNearbyArc(midPt, t1 - t0, arcs) || group.role === 'int') {
        resolvedKind = 'door'
      } else {
        resolvedKind = 'window'
      }
    } else {
      resolvedKind = op.kind
    }
    lineOpenings.push({ kind: resolvedKind, t0, t1 })
  }

  // Дедупликация параллельных линий одного проёма
  lineOpenings.sort((a, b) => a.t0 - b.t0)
  const dedupOpenings: ProjectedOpening[] = []
  for (const op of lineOpenings) {
    const prev = dedupOpenings[dedupOpenings.length - 1]
    if (
      prev &&
      (Math.min(prev.t1, op.t1) - Math.max(prev.t0, op.t0) > 0.15 ||
        Math.abs((prev.t0 + prev.t1) / 2 - (op.t0 + op.t1) / 2) < 0.25)
    ) {
      prev.t0 = Math.min(prev.t0, op.t0)
      prev.t1 = Math.max(prev.t1, op.t1)
      if (op.kind === 'door') prev.kind = 'door'
    } else {
      dedupOpenings.push({ ...op })
    }
  }

  const sorted = [...group.intervals].sort((a, b) => a.t0 - b.t0)
  const mergedWalls: { t0: number; t1: number; implicitOpenings: ProjectedOpening[] }[] = []

  for (const iv of sorted) {
    const prev = mergedWalls[mergedWalls.length - 1]
    if (!prev) {
      mergedWalls.push({ t0: iv.t0, t1: iv.t1, implicitOpenings: [] })
      continue
    }

    const gap = iv.t0 - prev.t1
    if (gap <= 0.12) {
      prev.t1 = Math.max(prev.t1, iv.t1)
      continue
    }

    const bridgingOpening = dedupOpenings.find((op) => {
      const overlap = Math.min(op.t1, iv.t0) - Math.max(op.t0, prev.t1)
      return overlap >= Math.min(0.35, gap * 0.5) && gap <= 3.8
    })

    if (bridgingOpening) {
      prev.t1 = Math.max(prev.t1, iv.t1)
      continue
    }

    if ((!hasExplicitOpenings || !hasExplicitWallLayers) && gap >= 0.6 && gap <= 2.2) {
      const midAlong = (prev.t1 + iv.t0) / 2
      const gapMid: Vec2 = [
        group.origin[0] + group.dir[0] * midAlong,
        group.origin[1] + group.dir[1] * midAlong,
      ]
      const isDoor = hasNearbyArc(gapMid, gap, arcs) || group.role === 'int' || (group.role !== 'ext' && gap <= 1.15)
      prev.implicitOpenings.push({
        kind: isDoor ? 'door' : 'window',
        t0: prev.t1,
        t1: iv.t0,
      })
      prev.t1 = Math.max(prev.t1, iv.t1)
      continue
    }

    mergedWalls.push({ t0: iv.t0, t1: iv.t1, implicitOpenings: [] })
  }

  return mergedWalls
    .filter((w) => w.t1 - w.t0 >= 0.08)
    .map((w) => {
      const from: Vec2 = [
        round3(group.origin[0] + group.dir[0] * w.t0),
        round3(group.origin[1] + group.dir[1] * w.t0),
      ]
      const to: Vec2 = [
        round3(group.origin[0] + group.dir[0] * w.t1),
        round3(group.origin[1] + group.dir[1] * w.t1),
      ]
      const wallLen = w.t1 - w.t0
      const wallOps: Opening[] = []

      const allAttached = [
        ...dedupOpenings.filter((op) => op.t0 >= w.t0 - 0.18 && op.t1 <= w.t1 + 0.18),
        ...w.implicitOpenings,
      ].sort((a, b) => a.t0 - b.t0)

      for (const op of allAttached) {
        const s0 = Math.max(0, op.t0 - w.t0)
        const s1 = Math.min(wallLen, op.t1 - w.t0)
        const width = round3(s1 - s0)
        if (width < 0.45 || width > 3.5) continue
        const prev = wallOps[wallOps.length - 1]
        if (prev && s0 < prev.offset + prev.width - 0.05) continue
        if (op.kind === 'window') {
          wallOps.push({
            type: 'window',
            offset: round3(s0),
            width,
            sill: 0.8,
            height: 1.5,
          })
        } else {
          wallOps.push({
            type: 'door',
            offset: round3(s0),
            width,
            height: 2.1,
          })
        }
      }

      return { from, to, role: group.role, thicknessHint: group.thicknessHint, openings: wallOps }
    })
}

function rayHitsSegment(origin: Vec2, dir: Vec2, a: Vec2, b: Vec2): boolean {
  const rx = dir[0]
  const rz = dir[1]
  const sx = b[0] - a[0]
  const sz = b[1] - a[1]
  const denom = rx * sz - rz * sx
  if (Math.abs(denom) < 1e-8) return false
  const qpx = a[0] - origin[0]
  const qpz = a[1] - origin[1]
  const t = (qpx * sz - qpz * sx) / denom
  const u = (qpx * rz - qpz * rx) / denom
  return t > 0.05 && u >= -0.02 && u <= 1.02
}

interface MergedWall {
  from: Vec2
  to: Vec2
  role: 'ext' | 'int' | 'wall' | 'generic'
  thicknessHint?: number
  openings: Opening[]
}

/** Дотягивает концы стен (особенно после схлопывания двойных линий) до ближайших осевых стен (до 0.25 м). */
function snapMergedWallEndpoints(walls: MergedWall[], maxSnap = 0.24): void {
  const endpoints: ('from' | 'to')[] = ['from', 'to']
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i]
    const wdx = w.to[0] - w.from[0]
    const wdz = w.to[1] - w.from[1]
    const wlen = Math.hypot(wdx, wdz)
    if (wlen < 0.05) continue
    const ux = wdx / wlen
    const uz = wdz / wlen

    for (const end of endpoints) {
      const p = w[end]
      const sign = end === 'from' ? -1 : 1
      // Сначала проверяем, не попадает ли конец уже точно на другую стену
      let onWall = false
      for (let j = 0; j < walls.length; j++) {
        if (i === j) continue
        const ow = walls[j]
        const odx = ow.to[0] - ow.from[0]
        const odz = ow.to[1] - ow.from[1]
        const olen = Math.hypot(odx, odz)
        if (olen < 0.05) continue
        const t = ((p[0] - ow.from[0]) * odx + (p[1] - ow.from[1]) * odz) / (olen * olen)
        if (t < -0.02 || t > 1.02) continue
        const px = ow.from[0] + odx * t
        const pz = ow.from[1] + odz * t
        if (Math.hypot(p[0] - px, p[1] - pz) <= 0.03) {
          onWall = true
          break
        }
      }
      if (onWall) continue

      // Ищем ближайшую почти перпендикулярную стену по ходу продолжения отрезка (или чуть назад)
      let bestDist = maxSnap
      let bestPt: Vec2 | null = null
      for (let j = 0; j < walls.length; j++) {
        if (i === j) continue
        const ow = walls[j]
        const odx = ow.to[0] - ow.from[0]
        const odz = ow.to[1] - ow.from[1]
        const olen = Math.hypot(odx, odz)
        if (olen < 0.05) continue
        const denom = ux * odz - uz * odx
        if (Math.abs(denom) < 0.25) continue
        const qpx = ow.from[0] - p[0]
        const qpz = ow.from[1] - p[1]
        const t = (qpx * odz - qpz * odx) / denom
        const u = (qpx * uz - qpz * ux) / denom
        if (u < -0.05 || u > 1.05) continue
        // Проекция по оси стены (вперёд — до maxSnap, чуть назад — до 0.12)
        if (sign * t > -0.12 && Math.abs(t) <= bestDist) {
          bestDist = Math.abs(t)
          bestPt = [round3(p[0] + ux * t), round3(p[1] + uz * t)]
        }
      }

      if (bestPt) {
        const shift = Math.hypot(bestPt[0] - p[0], bestPt[1] - p[1])
        if (end === 'from') {
          // Если сдвигаем начало стены назад, сдвигаем offset проёмов, чтобы они не уехали
          const dirSigned = (bestPt[0] - p[0]) * ux + (bestPt[1] - p[1]) * uz
          if (Math.abs(dirSigned) > 0.001) {
            for (const op of w.openings) {
              op.offset = round3(Math.max(0.02, op.offset - dirSigned))
            }
          }
        }
        if (shift <= maxSnap) {
          w[end] = bestPt
        }
      }
    }
  }
}

function classifyGenericWallsAsShellOrInt(
  walls: MergedWall[],
): { shell: MergedWall[]; interior: MergedWall[] } {
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const w of walls) {
    for (const p of [w.from, w.to]) {
      minX = Math.min(minX, p[0])
      maxX = Math.max(maxX, p[0])
      minZ = Math.min(minZ, p[1])
      maxZ = Math.max(maxZ, p[1])
    }
  }

  const shell: MergedWall[] = []
  const interior: MergedWall[] = []

  for (let i = 0; i < walls.length; i++) {
    const w = walls[i]
    const onBboxEdge =
      (Math.abs(w.from[0] - minX) <= 0.16 && Math.abs(w.to[0] - minX) <= 0.16) ||
      (Math.abs(w.from[0] - maxX) <= 0.16 && Math.abs(w.to[0] - maxX) <= 0.16) ||
      (Math.abs(w.from[1] - minZ) <= 0.16 && Math.abs(w.to[1] - minZ) <= 0.16) ||
      (Math.abs(w.from[1] - maxZ) <= 0.16 && Math.abs(w.to[1] - maxZ) <= 0.16)

    if (onBboxEdge) {
      shell.push(w)
      continue
    }

    const dx = w.to[0] - w.from[0]
    const dz = w.to[1] - w.from[1]
    const len = Math.hypot(dx, dz) || 1
    const nx = -dz / len
    const nz = dx / len
    const mid: Vec2 = [(w.from[0] + w.to[0]) / 2, (w.from[1] + w.to[1]) / 2]

    let hitsPlus = 0
    let hitsMinus = 0
    for (let j = 0; j < walls.length; j++) {
      if (i === j) continue
      if (rayHitsSegment(mid, [nx, nz], walls[j].from, walls[j].to)) hitsPlus++
      if (rayHitsSegment(mid, [-nx, -nz], walls[j].from, walls[j].to)) hitsMinus++
    }

    if (hitsPlus === 0 || hitsMinus === 0) {
      shell.push(w)
    } else {
      interior.push(w)
    }
  }

  return { shell, interior }
}

/** Склеивает соседние вертикальные однострочные подписи в координатах метров (+y вниз): LIVING + ROOM -> Гостиная. */
function mergeStackedTexts(texts: { role: LayerRole; layer: string; x: number; y: number; text: string }[]) {
  const used = new Set<number>()
  const merged: { role: LayerRole; layer: string; x: number; y: number; text: string }[] = []

  const sorted = texts
    .map((t, idx) => ({ ...t, idx }))
    .sort((a, b) => a.y - b.y || a.x - b.x)

  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]
    if (used.has(a.idx)) continue
    let combined = a.text
    let cx = a.x
    let cy = a.y
    used.add(a.idx)

    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j]
      if (used.has(b.idx)) continue
      const dx = Math.abs(b.x - a.x)
      const dy = b.y - a.y
      if (dx <= 0.45 && dy > 0.05 && dy <= 0.55) {
        combined = `${combined} ${b.text}`
        cy = (a.y + b.y) / 2
        cx = (a.x + b.x) / 2
        used.add(b.idx)
        break
      }
    }

    merged.push({
      role: a.role,
      layer: a.layer,
      x: cx,
      y: cy,
      text: normalizeRoomTitle(combined),
    })
  }

  return merged
}

export function buildApartmentFromRawCad(
  rawSegments: RawCadSegment[],
  rawArcs: RawCadArc[],
  rawTexts: RawCadText[],
  opts?: CadImportOptions,
): DxfImportResult {
  const warnings: string[] = []
  const overrides = opts?.layerOverrides ?? {}

  const resolveRole = (layer: string, explicit?: LayerRole): LayerRole =>
    overrides[layer] ?? explicit ?? classifyLayer(layer)

  const classifiedSegs = rawSegments
    .filter((s) => !opts?.ignoreLayers?.has(s.layer))
    .map((s) => ({ ...s, role: resolveRole(s.layer, s.roleOverride) }))
    .filter((s) => s.role !== 'ignore' && s.role !== 'rooms')

  const classifiedTexts = rawTexts
    .filter((t) => !opts?.ignoreLayers?.has(t.layer))
    .map((t) => ({ ...t, role: resolveRole(t.layer, t.roleOverride) }))
    .filter((t) => t.role !== 'ignore')

  if (classifiedSegs.length === 0) {
    throw new Error('В чертеже не найдено отрезков стен. Проверьте включённые слои.')
  }

  // Если есть явные слои стен ('ext', 'int', 'wall'), отбрасываем случайный мусор с 'generic'-слоёв (например '0')
  const hasAnyExplicitWallLayer = classifiedSegs.some(
    (s) => s.role === 'ext' || s.role === 'int' || s.role === 'wall',
  )
  const effectiveSegs = hasAnyExplicitWallLayer
    ? classifiedSegs.filter((s) => s.role !== 'generic')
    : classifiedSegs

  const wallLikeRaw = effectiveSegs.filter(
    (s) => s.role !== 'door' && s.role !== 'window' && s.role !== 'opening_mix',
  )
  const boundsSource = wallLikeRaw.length > 0 ? wallLikeRaw : effectiveSegs

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const s of boundsSource) {
    minX = Math.min(minX, s.x1, s.x2)
    maxX = Math.max(maxX, s.x1, s.x2)
    minY = Math.min(minY, s.y1, s.y2)
    maxY = Math.max(maxY, s.y1, s.y2)
  }

  const maxSpan = Math.max(maxX - minX, maxY - minY)
  if (maxSpan <= 1e-6) {
    throw new Error('Геометрия в чертеже имеет нулевой размер.')
  }

  let scale: number
  if (opts?.unitScaleOverride && opts.unitScaleOverride > 0) {
    scale = opts.unitScaleOverride
  } else {
    scale = maxSpan > 100 ? 0.001 : maxSpan > 50 ? 0.01 : 1.0
  }

  if (scale !== 0.001 && !opts?.unitScaleOverride) {
    warnings.push(
      scale === 0.01
        ? 'Единицы чертежа определены как сантиметры (масштаб 0.01).'
        : 'Единицы чертежа определены как метры (масштаб 1.0).',
    )
  }

  const toMeters = (X: number, Y: number): Vec2 => [round3((X - minX) * scale), round3((maxY - Y) * scale)]

  const meterSegs: MeterSegment[] = effectiveSegs
    .map((s): MeterSegment => ({
      role: s.role === 'ignore' || s.role === 'rooms' ? 'generic' : s.role,
      from: toMeters(s.x1, s.y1),
      to: toMeters(s.x2, s.y2),
    }))
    .filter((s) => Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) >= 0.005)

  const meterArcs: MeterArc[] = rawArcs
    .map((a) => {
      const center = toMeters(a.cx, a.cy)
      return { cx: center[0], cy: center[1], r: round3(a.r * scale) }
    })
    .filter((a) => a.r >= 0.3 && a.r <= 2.5)

  const openingCandidates: OpeningCandidate[] = []
  const wallSegs: MeterSegment[] = []

  for (const s of meterSegs) {
    const len = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1])
    if (s.role === 'door' || s.role === 'window' || s.role === 'opening_mix') {
      openingCandidates.push({ kind: s.role, from: s.from, to: s.to, len })
    } else {
      wallSegs.push(s)
    }
  }

  if (wallSegs.length === 0) {
    throw new Error('В чертеже не найдено линий стен (проверьте назначение слоёв).')
  }

  const hasExplicitWallSplit = wallSegs.some((s) => s.role === 'ext' || s.role === 'int')
  const hasExplicitOpenings = openingCandidates.length > 0

  if (!hasExplicitWallSplit && !hasAnyExplicitWallLayer) {
    warnings.push('Слои стен не размечены, контур определён автоматически.')
  }
  if (!hasExplicitOpenings) {
    warnings.push('Слои дверей и окон не найдены, разрывы в стенах распознаны как проёмы.')
  }

  const rawGroups = buildCollinearGroups(wallSegs)
  const collapsedGroups = collapseDoubleWallGroups(rawGroups, opts?.collapseDoubleLines)
  const hadDoubleWalls = collapsedGroups.length < rawGroups.length
  if (hadDoubleWalls) {
    warnings.push('Двойные линии стен объединены в осевые линии с учётом толщины.')
  }

  const merged = collapsedGroups.flatMap((g) =>
    extractWallDefFromGroup(g, openingCandidates, meterArcs, hasExplicitOpenings, hasExplicitWallSplit),
  )

  if (hadDoubleWalls) {
    snapMergedWallEndpoints(merged, 0.25)
  }

  const explicitShell = merged.filter((w) => w.role === 'ext')
  const explicitInt = merged.filter((w) => w.role === 'int')
  const unassignedWalls = merged.filter((w) => w.role === 'generic' || w.role === 'wall')

  let shellRaw = explicitShell
  let interiorRaw = explicitInt

  if (explicitShell.length === 0) {
    const split = classifyGenericWallsAsShellOrInt(unassignedWalls)
    shellRaw = split.shell
    interiorRaw = [...explicitInt, ...split.interior]
  } else if (unassignedWalls.length > 0) {
    interiorRaw = [...explicitInt, ...unassignedWalls]
  }

  const shellWalls: WallDef[] = shellRaw.map((w, idx) => ({
    id: `shell-${idx + 1}`,
    from: w.from,
    to: w.to,
    thickness: w.thicknessHint ? Math.max(0.14, Math.min(0.45, w.thicknessHint)) : 0.3,
    ...(w.openings.length > 0 ? { openings: w.openings } : {}),
  }))

  const interiorWalls: WallDef[] = interiorRaw.map((w, idx) => ({
    id: `wall-${idx + 1}`,
    from: w.from,
    to: w.to,
    thickness: w.thicknessHint ? Math.max(0.08, Math.min(0.24, w.thicknessHint)) : 0.12,
    ...(w.openings.length > 0 ? { openings: w.openings } : {}),
  }))

  // Помечаем первую дверь на наружной стене как входную
  let hasEntrance = false
  for (const w of shellWalls) {
    for (const op of w.openings ?? []) {
      if (op.type === 'door') {
        op.entrance = true
        hasEntrance = true
        break
      }
    }
    if (hasEntrance) break
  }

  // Подписи комнат в метрах + склейка двустрочных названий вроде LIVING / ROOM
  const meterTexts = classifiedTexts.map((t) => {
    const [mx, mz] = toMeters(t.x, t.y)
    return {
      role: t.role,
      layer: t.layer,
      x: mx,
      y: mz,
      text: t.text,
    }
  })
  const mergedTexts = mergeStackedTexts(meterTexts)
  const roomHints: RoomHint[] = []
  for (const t of mergedTexts) {
    if (t.role === 'rooms' || looksLikeRoomLabel(t.text)) {
      roomHints.push({ position: [t.x, t.y], title: t.text })
    }
  }

  const apartment = buildApartmentFromWalls({
    id: opts?.id,
    title: opts?.title ?? (opts?.source === 'dwg' ? 'Квартира из DWG' : 'Квартира из DXF'),
    source: opts?.source ?? 'dxf',
    wallHeight: opts?.wallHeight ?? 2.8,
    shellWalls,
    interiorWalls,
    roomHints,
  })

  const allWalls = [...shellWalls, ...interiorWalls]
  let doors = 0
  let windows = 0
  for (const w of allWalls) {
    for (const op of w.openings ?? []) {
      if (op.type === 'door') doors += 1
      else if (op.type === 'window') windows += 1
    }
  }

  const rooms = apartment.layouts[0]?.rooms.length ?? 0
  if (rooms <= 1 && interiorWalls.length > 0) {
    warnings.push('Контур внутренних стен не замкнулся на комнаты, применён общий габарит.')
  }

  return {
    apartment,
    warnings,
    stats: {
      scaleToMeters: scale,
      shellWalls: shellWalls.length,
      interiorWalls: interiorWalls.length,
      doors,
      windows,
      rooms,
    },
  }
}

export function importDxf(
  dxfText: string,
  opts?: { id?: string; title?: string; wallHeight?: number },
): DxfImportResult {
  if (!dxfText || !dxfText.trim()) {
    throw new Error('Файл DXF пуст.')
  }

  const { segments, arcs, texts } = parseDxfEntities(dxfText)
  if (segments.length === 0) {
    throw new Error('В DXF-файле не найдено отрезков стен (LINE, LWPOLYLINE, POLYLINE).')
  }

  return buildApartmentFromRawCad(segments, arcs, texts, {
    ...opts,
    source: 'dxf',
  })
}
