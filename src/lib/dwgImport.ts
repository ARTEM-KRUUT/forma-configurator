import type { Vec2 } from '../config/types'
import {
  buildApartmentFromRawCad,
  classifyLayer,
  cleanMtext,
  type DxfImportResult,
  type LayerRole,
  type RawCadArc,
  type RawCadSegment,
  type RawCadText,
} from './dxfImport'

export type CadUnitKey = 'auto' | 'mm' | 'cm' | 'm' | 'in' | 'ft'

export const CAD_UNIT_SCALES: Record<Exclude<CadUnitKey, 'auto'>, number> = {
  mm: 0.001,
  cm: 0.01,
  m: 1.0,
  in: 0.0254,
  ft: 0.3048,
}

export interface DwgLayerSummary {
  name: string
  count: number
  detectedRole: LayerRole
}

export interface DwgParsedDocument {
  segments: RawCadSegment[]
  allUnderlaySegments: RawCadSegment[]
  arcs: RawCadArc[]
  texts: RawCadText[]
  layers: DwgLayerSummary[]
  detectedUnit: Exclude<CadUnitKey, 'auto'>
  headerUnit: number | undefined
}

interface Pt2 {
  x: number
  y: number
}

interface AnyDwgEntity {
  type?: string
  layer?: string
  isVisible?: boolean
  startPoint?: { x?: number; y?: number }
  endPoint?: { x?: number; y?: number }
  insertionPoint?: { x?: number; y?: number }
  vertices?: { x?: number; y?: number }[]
  flag?: number
  center?: { x?: number; y?: number }
  radius?: number
  startAngle?: number
  endAngle?: number
  text?: string
  name?: string
  xScale?: number
  yScale?: number
  rotation?: number
  attribs?: AnyDwgEntity[]
}

interface AnyBlockRecord {
  name?: string
  basePoint?: { x?: number; y?: number }
  entities?: AnyDwgEntity[]
}

let libreDwgPromise: Promise<{
  dwg_read_data: (buf: ArrayBuffer, type: number) => number | undefined
  convert: (ptr: number) => unknown
  dwg_free: (ptr: number) => void
  dwgType: number
}> | null = null

async function getLibreDwg() {
  if (!libreDwgPromise) {
    libreDwgPromise = (async () => {
      const mod = await import('@mlightcad/libredwg-web')
      const nodeProc = (globalThis as { process?: { versions?: { node?: string } } }).process
      const isNode = Boolean(nodeProc?.versions?.node) && typeof window === 'undefined'
      const baseRaw =
        typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
          ? String(import.meta.env.BASE_URL)
          : '/'
      const wasmDir = isNode
        ? './node_modules/@mlightcad/libredwg-web/wasm'
        : `${baseRaw.replace(/\/+$/, '')}/wasm`
      const instance = await mod.LibreDwg.create(wasmDir)
      return {
        dwg_read_data: (buf: ArrayBuffer, type: number) => instance.dwg_read_data(buf, type),
        convert: (ptr: number) => instance.convert(ptr),
        dwg_free: (ptr: number) => instance.dwg_free(ptr),
        dwgType: mod.Dwg_File_Type.DWG,
      }
    })()
  }
  return libreDwgPromise
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000
}

function finitePt(p?: { x?: number; y?: number }): Pt2 | null {
  if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return null
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null
  return { x: p.x, y: p.y }
}

interface Mat2D {
  tx: (p: Pt2) => Pt2
  scaleAvg: number
}

const IDENTITY_MAT: Mat2D = {
  tx: (p) => p,
  scaleAvg: 1,
}

function composeTransform(parent: Mat2D, ins: AnyDwgEntity, blockBase?: Pt2): Mat2D {
  const insPt = finitePt(ins.insertionPoint) ?? { x: 0, y: 0 }
  const bx = blockBase?.x ?? 0
  const by = blockBase?.y ?? 0
  const sx = typeof ins.xScale === 'number' && Number.isFinite(ins.xScale) && ins.xScale !== 0 ? ins.xScale : 1
  const sy = typeof ins.yScale === 'number' && Number.isFinite(ins.yScale) && ins.yScale !== 0 ? ins.yScale : 1
  // В LibreDWG угол в радианах, если |rotation| > 2*PI — на всякий случай поддерживаем градусы
  const rawRot = typeof ins.rotation === 'number' && Number.isFinite(ins.rotation) ? ins.rotation : 0
  const rot = Math.abs(rawRot) > Math.PI * 2 + 0.01 ? (rawRot * Math.PI) / 180 : rawRot
  const cos = Math.cos(rot)
  const sin = Math.sin(rot)
  const localScale = (Math.abs(sx) + Math.abs(sy)) / 2

  return {
    scaleAvg: parent.scaleAvg * localScale,
    tx: (p: Pt2) => {
      const lx = (p.x - bx) * sx
      const ly = (p.y - by) * sy
      const rx = lx * cos - ly * sin + insPt.x
      const ry = lx * sin + ly * cos + insPt.y
      return parent.tx({ x: rx, y: ry })
    },
  }
}

function roleHintFromBlockName(blockName: string): LayerRole | undefined {
  if (/door|двер/i.test(blockName)) return 'door'
  if (/win|glaz|окн/i.test(blockName)) return 'window'
  return undefined
}

function unitFromBoundsAndHeader(
  segments: RawCadSegment[],
  headerInsunits?: number,
): Exclude<CadUnitKey, 'auto'> {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  const wallSegs = segments.filter((s) => {
    const r = classifyLayer(s.layer)
    return r === 'ext' || r === 'int' || r === 'wall'
  })
  const src = wallSegs.length > 0 ? wallSegs : segments
  for (const s of src) {
    minX = Math.min(minX, s.x1, s.x2)
    maxX = Math.max(maxX, s.x1, s.x2)
    minY = Math.min(minY, s.y1, s.y2)
    maxY = Math.max(maxY, s.y1, s.y2)
  }
  const maxSpan = Math.max(maxX - minX, maxY - minY)
  if (!Number.isFinite(maxSpan) || maxSpan <= 0) return 'mm'

  // Геометрический размер квартиры приоритетнее заголовочного INSUNITS (многие чертежи в метрах хранят INSUNITS=4)
  if (maxSpan > 150) {
    if (headerInsunits === 1 && maxSpan >= 100 && maxSpan <= 1500) return 'in'
    return 'mm'
  }
  if (maxSpan > 45) {
    if (headerInsunits === 2 && maxSpan <= 120) return 'ft'
    return 'cm'
  }
  if (headerInsunits === 2 && maxSpan >= 10 && maxSpan <= 80) return 'ft'
  return 'm'
}

export async function parseDwgBuffer(buffer: ArrayBuffer | Uint8Array): Promise<DwgParsedDocument> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  if (bytes.byteLength < 64) {
    throw new Error('Файл DWG повреждён или пуст.')
  }

  const headerSig = String.fromCharCode(...bytes.slice(0, 6))
  if (!headerSig.startsWith('AC10')) {
    throw new Error('Некорректный заголовок файла DWG (ожидается бинарный AutoCAD AC10xx).')
  }

  const libredwg = await getLibreDwg()
  // Копируем в свежий ArrayBuffer, чтобы slice не передавал Node Buffer целиком
  const exactArrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  const ptr = libredwg.dwg_read_data(exactArrayBuffer, libredwg.dwgType)
  if (ptr === undefined || ptr === null || ptr === 0) {
    throw new Error(`Не удалось разобрать DWG (версия ${headerSig}). Попробуйте пересохранить файл в AutoCAD 2000–2018 или DXF.`)
  }

  let db: {
    header?: { INSUNITS?: number }
    tables?: { BLOCK_RECORD?: { entries?: AnyBlockRecord[] } }
    entities?: AnyDwgEntity[]
  }
  try {
    db = libredwg.convert(ptr) as typeof db
  } finally {
    libredwg.dwg_free(ptr)
  }

  const blocks = new Map<string, AnyBlockRecord>()
  for (const rec of db.tables?.BLOCK_RECORD?.entries ?? []) {
    if (rec?.name) blocks.set(rec.name, rec)
  }

  const modelRecord = blocks.get('*Model_Space') ?? blocks.get('*MODEL_SPACE')
  const rootEntities: AnyDwgEntity[] =
    modelRecord?.entities && modelRecord.entities.length > 0 ? modelRecord.entities : (db.entities ?? [])

  const segments: RawCadSegment[] = []
  const allUnderlaySegments: RawCadSegment[] = []
  const arcs: RawCadArc[] = []
  const texts: RawCadText[] = []
  const layerCounts = new Map<string, number>()

  const incLayer = (layerName: string) => {
    layerCounts.set(layerName, (layerCounts.get(layerName) ?? 0) + 1)
  }

  const pushSegment = (
    layer: string,
    p1: Pt2,
    p2: Pt2,
    mat: Mat2D,
    roleOverride?: LayerRole,
  ) => {
    const a = mat.tx(p1)
    const b = mat.tx(p2)
    if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-5) return
    const seg: RawCadSegment = {
      layer,
      x1: round4(a.x),
      y1: round4(a.y),
      x2: round4(b.x),
      y2: round4(b.y),
      ...(roleOverride ? { roleOverride } : {}),
    }
    allUnderlaySegments.push(seg)
    segments.push(seg)
  }

  const walkEntities = (
    entities: AnyDwgEntity[],
    mat: Mat2D,
    inheritedLayer: string | undefined,
    inheritedRole: LayerRole | undefined,
    depth: number,
  ) => {
    if (depth > 6) return
    for (const ent of entities) {
      if (!ent || ent.isVisible === false) continue
      const rawLayer = ent.layer && ent.layer !== '0' ? ent.layer : (inheritedLayer ?? ent.layer ?? '0')
      const layer = rawLayer || '0'
      const roleOverride = inheritedRole

      if (ent.type === 'INSERT') {
        incLayer(layer)
        const blk = ent.name ? blocks.get(ent.name) : undefined
        const blkHint = ent.name ? roleHintFromBlockName(ent.name) : undefined
        const nextRole = roleOverride ?? (classifyLayer(layer) === 'generic' ? blkHint : undefined)
        const nextMat = composeTransform(mat, ent, finitePt(blk?.basePoint) ?? undefined)
        if (blk?.entities?.length) {
          walkEntities(blk.entities, nextMat, layer, nextRole, depth + 1)
        }
        if (ent.attribs?.length) {
          walkEntities(ent.attribs, mat, layer, nextRole, depth + 1)
        }
        continue
      }

      if (ent.type === 'VIEWPORT' || ent.type === 'HATCH') {
        incLayer(layer)
        continue
      }

      incLayer(layer)

      if (ent.type === 'LINE') {
        const p1 = finitePt(ent.startPoint)
        const p2 = finitePt(ent.endPoint)
        if (p1 && p2) pushSegment(layer, p1, p2, mat, roleOverride)
      } else if (
        ent.type === 'LWPOLYLINE' ||
        ent.type === 'POLYLINE2D' ||
        ent.type === 'POLYLINE3D' ||
        ent.type === 'POLYLINE'
      ) {
        const verts = (ent.vertices ?? []).map(finitePt).filter((v): v is Pt2 => v !== null)
        if (verts.length >= 2) {
          const closed = ((ent.flag ?? 0) & 1) !== 0
          const count = closed ? verts.length : verts.length - 1
          for (let i = 0; i < count; i++) {
            pushSegment(layer, verts[i], verts[(i + 1) % verts.length], mat, roleOverride)
          }
        }
      } else if (ent.type === 'ARC') {
        const c = finitePt(ent.center)
        const r = ent.radius
        if (c && typeof r === 'number' && Number.isFinite(r) && r > 0) {
          const tc = mat.tx(c)
          const tr = round4(r * mat.scaleAvg)
          arcs.push({ layer, cx: round4(tc.x), cy: round4(tc.y), r: tr })
          // Аппроксимация дуги хордами для векторной подложки (4 сегмента)
          const sa = typeof ent.startAngle === 'number' ? ent.startAngle : 0
          const ea = typeof ent.endAngle === 'number' ? ent.endAngle : Math.PI / 2
          let sweep = ea - sa
          if (sweep < 0) sweep += Math.PI * 2
          const steps = 4
          for (let s = 0; s < steps; s++) {
            const a0 = sa + (sweep * s) / steps
            const a1 = sa + (sweep * (s + 1)) / steps
            const p0 = mat.tx({ x: c.x + Math.cos(a0) * r, y: c.y + Math.sin(a0) * r })
            const p1 = mat.tx({ x: c.x + Math.cos(a1) * r, y: c.y + Math.sin(a1) * r })
            allUnderlaySegments.push({
              layer,
              x1: round4(p0.x),
              y1: round4(p0.y),
              x2: round4(p1.x),
              y2: round4(p1.y),
            })
          }
        }
      } else if (ent.type === 'CIRCLE') {
        const c = finitePt(ent.center)
        const r = ent.radius
        if (c && typeof r === 'number' && Number.isFinite(r) && r > 0) {
          const steps = 8
          for (let s = 0; s < steps; s++) {
            const a0 = (Math.PI * 2 * s) / steps
            const a1 = (Math.PI * 2 * (s + 1)) / steps
            const p0 = mat.tx({ x: c.x + Math.cos(a0) * r, y: c.y + Math.sin(a0) * r })
            const p1 = mat.tx({ x: c.x + Math.cos(a1) * r, y: c.y + Math.sin(a1) * r })
            allUnderlaySegments.push({
              layer,
              x1: round4(p0.x),
              y1: round4(p0.y),
              x2: round4(p1.x),
              y2: round4(p1.y),
            })
          }
        }
      } else if (ent.type === 'TEXT' || ent.type === 'MTEXT' || ent.type === 'ATTRIB') {
        const pt = finitePt(ent.startPoint) ?? finitePt(ent.insertionPoint)
        const text = ent.text ? cleanMtext(ent.text) : ''
        if (pt && text) {
          const tp = mat.tx(pt)
          texts.push({
            layer,
            x: round4(tp.x),
            y: round4(tp.y),
            text,
            ...(roleOverride ? { roleOverride } : {}),
          })
        }
      }
    }
  }

  walkEntities(rootEntities, IDENTITY_MAT, undefined, undefined, 0)

  if (segments.length === 0) {
    throw new Error('В пространстве модели DWG не найдено линий или полилиний.')
  }

  const layers: DwgLayerSummary[] = [...layerCounts.entries()]
    .map(([name, count]) => ({
      name,
      count,
      detectedRole: classifyLayer(name),
    }))
    .sort((a, b) => b.count - a.count)

  const detectedUnit = unitFromBoundsAndHeader(segments, db.header?.INSUNITS)

  return {
    segments,
    allUnderlaySegments,
    arcs,
    texts,
    layers,
    detectedUnit,
    headerUnit: db.header?.INSUNITS,
  }
}

export function buildDwgApartment(
  doc: DwgParsedDocument,
  opts?: {
    id?: string
    title?: string
    wallHeight?: number
    unit?: CadUnitKey
    layerOverrides?: Record<string, LayerRole>
  },
): DxfImportResult {
  const unitKey = opts?.unit && opts.unit !== 'auto' ? opts.unit : doc.detectedUnit
  const scaleOverride = CAD_UNIT_SCALES[unitKey]
  return buildApartmentFromRawCad(doc.segments, doc.arcs, doc.texts, {
    id: opts?.id,
    title: opts?.title ?? 'Квартира из DWG',
    wallHeight: opts?.wallHeight ?? 2.8,
    source: 'dwg',
    unitScaleOverride: scaleOverride,
    layerOverrides: opts?.layerOverrides,
  })
}

/** Преобразует все линии DWG в метры в ту же систему координат, что и распознанные стены, для векторной подложки 2D-редактора. */
export function getUnderlayInMeters(
  doc: DwgParsedDocument,
  opts?: { unit?: CadUnitKey; layerOverrides?: Record<string, LayerRole> },
): {
  segments: { layer: string; role: LayerRole; from: Vec2; to: Vec2 }[]
  snapPoints: Vec2[]
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
} {
  const overrides = opts?.layerOverrides ?? {}
  const roleOf = (layer: string) => overrides[layer] ?? classifyLayer(layer)

  const activeWallSegs = doc.segments.filter((s) => {
    const r = roleOf(s.layer)
    return r === 'ext' || r === 'int' || r === 'wall'
  })
  const boundsSource = activeWallSegs.length > 0 ? activeWallSegs : doc.segments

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

  const unitKey = opts?.unit && opts.unit !== 'auto' ? opts.unit : doc.detectedUnit
  const scale = CAD_UNIT_SCALES[unitKey]

  const toM = (X: number, Y: number): Vec2 => [
    Math.round((X - minX) * scale * 1000) / 1000,
    Math.round((maxY - Y) * scale * 1000) / 1000,
  ]

  const outSegs: { layer: string; role: LayerRole; from: Vec2; to: Vec2 }[] = []
  const snapMap = new Map<string, Vec2>()

  let bMinX = Infinity
  let bMaxX = -Infinity
  let bMinZ = Infinity
  let bMaxZ = -Infinity

  for (const s of doc.allUnderlaySegments) {
    const role = roleOf(s.layer)
    if (role === 'ignore') continue
    const from = toM(s.x1, s.y1)
    const to = toM(s.x2, s.y2)
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.01) continue
    outSegs.push({ layer: s.layer, role, from, to })

    for (const p of [from, to]) {
      bMinX = Math.min(bMinX, p[0])
      bMaxX = Math.max(bMaxX, p[0])
      bMinZ = Math.min(bMinZ, p[1])
      bMaxZ = Math.max(bMaxZ, p[1])
      if (role === 'ext' || role === 'int' || role === 'wall' || role === 'generic') {
        const key = `${Math.round(p[0] * 100)}:${Math.round(p[1] * 100)}`
        if (!snapMap.has(key)) snapMap.set(key, p)
      }
    }
  }

  return {
    segments: outSegs,
    snapPoints: [...snapMap.values()],
    bounds: {
      minX: Number.isFinite(bMinX) ? bMinX : 0,
      maxX: Number.isFinite(bMaxX) ? bMaxX : 10,
      minZ: Number.isFinite(bMinZ) ? bMinZ : 0,
      maxZ: Number.isFinite(bMaxZ) ? bMaxZ : 8,
    },
  }
}

export async function importDwg(
  buffer: ArrayBuffer | Uint8Array,
  opts?: {
    id?: string
    title?: string
    wallHeight?: number
    unit?: CadUnitKey
    layerOverrides?: Record<string, LayerRole>
  },
): Promise<DxfImportResult> {
  const doc = await parseDwgBuffer(buffer)
  return buildDwgApartment(doc, opts)
}
