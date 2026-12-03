import type { ApartmentDef, LayoutDef, Opening, Selection, Vec2, WallDef } from '../config/types'
import {
  KITCHEN_DEPTH,
  furnitureRect,
  getBounds,
  kitchenRunRect,
  polygonArea,
  roomAt,
  roomLabelPoint,
} from './geometry'

interface DxfPoint {
  x: number
  y: number
}

const LAYERS: { name: string; color: number }[] = [
  { name: '01_WALLS_EXT', color: 7 },
  { name: '02_WALLS_INT', color: 7 },
  { name: '03_DOORS', color: 3 },
  { name: '04_WINDOWS', color: 4 },
  { name: '05_KITCHEN', color: 5 },
  { name: '06_FURNITURE', color: 8 },
  { name: '07_ROOMS_TEXT', color: 7 },
  { name: '08_DIMS', color: 2 },
]

function pushLine(out: string[], layer: string, a: DxfPoint, b: DxfPoint): void {
  out.push(
    '0', 'LINE',
    '8', layer,
    '10', String(a.x),
    '20', String(a.y),
    '30', '0',
    '11', String(b.x),
    '21', String(b.y),
    '31', '0',
  )
}

function pushRect(out: string[], layer: string, x0: number, y0: number, x1: number, y1: number): void {
  const p00 = { x: x0, y: y0 }
  const p10 = { x: x1, y: y0 }
  const p11 = { x: x1, y: y1 }
  const p01 = { x: x0, y: y1 }
  pushLine(out, layer, p00, p10)
  pushLine(out, layer, p10, p11)
  pushLine(out, layer, p11, p01)
  pushLine(out, layer, p01, p00)
}

function pushArc(out: string[], layer: string, center: DxfPoint, radius: number, startDeg: number, endDeg: number): void {
  out.push(
    '0', 'ARC',
    '8', layer,
    '10', String(center.x),
    '20', String(center.y),
    '30', '0',
    '40', String(radius),
    '50', startDeg.toFixed(2),
    '51', endDeg.toFixed(2),
  )
}

function pushText(
  out: string[],
  layer: string,
  pos: DxfPoint,
  text: string,
  height: number,
  rotation = 0,
): void {
  const clean = text.replace(/[\r\n]+/g, ' ').trim()
  out.push(
    '0', 'TEXT',
    '8', layer,
    '7', 'STANDARD',
    '10', String(pos.x),
    '20', String(pos.y),
    '30', '0',
    '40', String(height),
    '1', clean,
    '50', String(rotation),
    '72', '1',
    '73', '2',
    '11', String(pos.x),
    '21', String(pos.y),
    '31', '0',
  )
}

function chooseDoorSwing(
  wall: WallDef,
  op: Opening,
  layout: LayoutDef,
  mid: Vec2,
  nWorld: Vec2,
): Vec2 {
  const roomPlus = roomAt(layout, [mid[0] + nWorld[0] * 0.35, mid[1] + nWorld[1] * 0.35])
  const roomMinus = roomAt(layout, [mid[0] - nWorld[0] * 0.35, mid[1] - nWorld[1] * 0.35])
  let sign: 1 | -1 = 1
  if (op.entrance) {
    if (!roomPlus && roomMinus) sign = -1
    else sign = 1
  } else if (roomPlus?.id === 'hall' && roomMinus) {
    sign = -1
  } else if (roomMinus?.id === 'hall' && roomPlus) {
    sign = 1
  } else if (!roomPlus && roomMinus) {
    sign = -1
  }
  void wall
  return [nWorld[0] * sign, nWorld[1] * sign]
}

export function exportDxf(apartment: ApartmentDef, layout: LayoutDef, selection?: Selection): string {
  const bounds = getBounds(apartment)
  const wMm = Math.round(bounds.w * 1000)
  const hMm = Math.round(bounds.d * 1000)

  const toDxf = (p: Vec2): DxfPoint => ({
    x: Math.round((p[0] - bounds.minX) * 1000),
    y: Math.round((bounds.maxZ - p[1]) * 1000),
  })

  const out: string[] = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER',
    '1', 'AC1009',
    '9', '$INSUNITS',
    '70', '4',
    '9', '$MEASUREMENT',
    '70', '1',
    '9', '$EXTMIN',
    '10', '-1000',
    '20', '-1000',
    '30', '0',
    '9', '$EXTMAX',
    '10', String(wMm + 1000),
    '20', String(hMm + 1000),
    '30', '0',
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'TABLES',
    '0', 'TABLE',
    '2', 'LTYPE',
    '70', '1',
    '0', 'LTYPE',
    '2', 'CONTINUOUS',
    '70', '0',
    '3', 'Solid line',
    '72', '65',
    '73', '0',
    '40', '0.0',
    '0', 'ENDTAB',
    '0', 'TABLE',
    '2', 'LAYER',
    '70', String(LAYERS.length),
  ]

  for (const layer of LAYERS) {
    out.push(
      '0', 'LAYER',
      '2', layer.name,
      '70', '0',
      '62', String(layer.color),
      '6', 'CONTINUOUS',
    )
  }

  out.push(
    '0', 'ENDTAB',
    '0', 'TABLE',
    '2', 'STYLE',
    '70', '1',
    '0', 'STYLE',
    '2', 'STANDARD',
    '70', '0',
    '40', '0.0',
    '41', '1.0',
    '50', '0.0',
    '71', '0',
    '42', '200.0',
    '3', 'txt',
    '4', '',
    '0', 'ENDTAB',
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'BLOCKS',
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
  )

  const emitWalls = (walls: WallDef[], layer: string) => {
    for (const wall of walls) {
      const dx = wall.to[0] - wall.from[0]
      const dz = wall.to[1] - wall.from[1]
      const len = Math.hypot(dx, dz)
      if (len < 1e-6) continue
      const ux = dx / len
      const uz = dz / len
      const nWorld: Vec2 = [-uz, ux]
      const at = (offset: number): Vec2 => [wall.from[0] + ux * offset, wall.from[1] + uz * offset]
      const openings = [...(wall.openings ?? [])].sort((a, b) => a.offset - b.offset)

      let cursor = 0
      for (const op of openings) {
        const a0 = Math.max(0, op.offset)
        const a1 = Math.min(len, op.offset + op.width)
        if (a0 - cursor > 0.005) {
          pushLine(out, layer, toDxf(at(cursor)), toDxf(at(a0)))
        }

        const pStart = toDxf(at(a0))
        const pEnd = toDxf(at(a1))

        if (op.type === 'window') {
          pushLine(out, '04_WINDOWS', pStart, pEnd)
          const frameOffsetMm = 80
          const dxfNx = nWorld[0] * frameOffsetMm
          const dxfNy = -nWorld[1] * frameOffsetMm
          pushLine(
            out,
            '04_WINDOWS',
            { x: Math.round(pStart.x + dxfNx), y: Math.round(pStart.y + dxfNy) },
            { x: Math.round(pEnd.x + dxfNx), y: Math.round(pEnd.y + dxfNy) },
          )
          pushLine(
            out,
            '04_WINDOWS',
            { x: Math.round(pStart.x - dxfNx), y: Math.round(pStart.y - dxfNy) },
            { x: Math.round(pEnd.x - dxfNx), y: Math.round(pEnd.y - dxfNy) },
          )
        } else if (op.type === 'door') {
          pushLine(out, '03_DOORS', pStart, pEnd)
          const hingeAtStart = a0 <= len - a1
          const hinge = hingeAtStart ? pStart : pEnd
          const latch = hingeAtStart ? pEnd : pStart
          const vx = latch.x - hinge.x
          const vy = latch.y - hinge.y
          const radius = Math.round(op.width * 1000)
          const midWorld = at((a0 + a1) / 2)
          const swingWorld = chooseDoorSwing(wall, op, layout, midWorld, nWorld)
          const dxfSx = swingWorld[0]
          const dxfSy = -swingWorld[1]
          const openTip: DxfPoint = {
            x: Math.round(hinge.x + dxfSx * radius),
            y: Math.round(hinge.y + dxfSy * radius),
          }
          pushLine(out, '03_DOORS', hinge, openTip)

          const aClosed = ((Math.atan2(vy, vx) * 180) / Math.PI + 360) % 360
          const cross = vx * dxfSy - vy * dxfSx
          const startDeg = cross >= 0 ? aClosed : (aClosed - 90 + 360) % 360
          const endDeg = cross >= 0 ? (aClosed + 90) % 360 : aClosed
          pushArc(out, '03_DOORS', hinge, radius, startDeg, endDeg)
        } else if (op.type === 'opening') {
          pushLine(out, '03_DOORS', pStart, pEnd)
        }

        cursor = Math.max(cursor, a1)
      }
      if (len - cursor > 0.005) {
        pushLine(out, layer, toDxf(at(cursor)), toDxf(at(len)))
      }
    }
  }

  emitWalls(apartment.shell.walls, '01_WALLS_EXT')
  emitWalls(layout.walls, '02_WALLS_INT')

  // Кухня
  const runs =
    (selection && layout.kitchen[selection.kitchenLayout]?.runs) ||
    layout.kitchen.linear?.runs ||
    Object.values(layout.kitchen)[0]?.runs ||
    []

  for (const run of runs) {
    const r = kitchenRunRect(run)
    const pMin = toDxf([r.minX, r.maxZ])
    const pMax = toDxf([r.maxX, r.minZ])
    pushRect(out, '05_KITCHEN', pMin.x, pMin.y, pMax.x, pMax.y)

    const dx = run.to[0] - run.from[0]
    const dz = run.to[1] - run.from[1]
    const len = Math.hypot(dx, dz)
    if (len > 0.1) {
      const count = Math.max(1, Math.round(len / 0.62))
      for (let i = 1; i < count; i++) {
        const t = i / count
        const bx = run.from[0] + dx * t
        const bz = run.from[1] + dz * t
        const fx = bx + run.facing[0] * KITCHEN_DEPTH
        const fz = bz + run.facing[1] * KITCHEN_DEPTH
        pushLine(out, '05_KITCHEN', toDxf([bx, bz]), toDxf([fx, fz]))
      }
    }
  }

  // Мебель
  for (const item of layout.furniture) {
    const r = furnitureRect(item)
    const pMin = toDxf([r.minX, r.maxZ])
    const pMax = toDxf([r.maxX, r.minZ])
    pushRect(out, '06_FURNITURE', pMin.x, pMin.y, pMax.x, pMax.y)
  }

  // Названия комнат (07_ROOMS_TEXT) и площади (08_DIMS)
  for (const room of layout.rooms) {
    const pt = toDxf(roomLabelPoint(room))
    const area = Math.abs(polygonArea(room.polygon))
    pushText(out, '07_ROOMS_TEXT', pt, room.title, 200)
    pushText(out, '08_DIMS', { x: pt.x, y: pt.y - 260 }, `${area.toFixed(1)} м2`, 150)
  }

  // Габаритные размерные линии с засечками
  const tick = 90
  const dimBottomY = -600
  pushLine(out, '08_DIMS', { x: 0, y: 0 }, { x: 0, y: dimBottomY - 120 })
  pushLine(out, '08_DIMS', { x: wMm, y: 0 }, { x: wMm, y: dimBottomY - 120 })
  pushLine(out, '08_DIMS', { x: 0, y: dimBottomY }, { x: wMm, y: dimBottomY })
  pushLine(out, '08_DIMS', { x: -tick, y: dimBottomY - tick }, { x: tick, y: dimBottomY + tick })
  pushLine(out, '08_DIMS', { x: wMm - tick, y: dimBottomY - tick }, { x: wMm + tick, y: dimBottomY + tick })
  pushText(out, '08_DIMS', { x: Math.round(wMm / 2), y: dimBottomY + 150 }, String(wMm), 180)

  const dimLeftX = -600
  pushLine(out, '08_DIMS', { x: 0, y: 0 }, { x: dimLeftX - 120, y: 0 })
  pushLine(out, '08_DIMS', { x: 0, y: hMm }, { x: dimLeftX - 120, y: hMm })
  pushLine(out, '08_DIMS', { x: dimLeftX, y: 0 }, { x: dimLeftX, y: hMm })
  pushLine(out, '08_DIMS', { x: dimLeftX - tick, y: -tick }, { x: dimLeftX + tick, y: tick })
  pushLine(out, '08_DIMS', { x: dimLeftX - tick, y: hMm - tick }, { x: dimLeftX + tick, y: hMm + tick })
  pushText(out, '08_DIMS', { x: dimLeftX - 180, y: Math.round(hMm / 2) }, String(hMm), 180, 90)

  out.push('0', 'ENDSEC', '0', 'EOF')
  return out.join('\n')
}

export function downloadApartmentDxf(apartment: ApartmentDef, layout: LayoutDef, selection?: Selection): void {
  const content = exportDxf(apartment, layout, selection)
  const blob = new Blob([content], { type: 'application/dxf' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${apartment.id}-${layout.id}.dxf`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
