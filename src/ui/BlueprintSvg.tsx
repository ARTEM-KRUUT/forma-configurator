import { useId, useMemo } from 'react'
import type {
  ApartmentDef,
  FurnitureDef,
  KitchenRun,
  LayoutDef,
  Opening,
  RoomDef,
  Vec2,
  WallDef,
} from '../config/types'
import { buildOpeningMarkLookup, openingGroupKey, type BomReport, type WallDiffItem } from '../lib/bom'
import {
  KITCHEN_DEPTH,
  clampToRoom,
  furnitureRect,
  getBounds,
  kitchenRunRect,
  polygonArea,
  roomAt,
  roomLabelPoint,
} from '../lib/geometry'

export type BlueprintMode = 'measure' | 'demolition' | 'floors' | 'furniture'

interface BlueprintSvgProps {
  apartment: ApartmentDef
  layout: LayoutDef
  mode: BlueprintMode
  kitchenRuns?: KitchenRun[]
  bom?: BomReport
  className?: string
}

const MM = 1000
const PAD_X = 1450
const PAD_Y = 1450

function wallStripPoints(from: Vec2, to: Vec2, thicknessM: number, startExt = 0, endExt = 0): string {
  const dx = to[0] - from[0]
  const dz = to[1] - from[1]
  const len = Math.hypot(dx, dz)
  if (len < 1e-6) return ''
  const ux = dx / len
  const uz = dz / len
  const nx = -uz
  const nz = ux
  const half = (thicknessM * MM) / 2
  const ax = (from[0] - ux * startExt) * MM
  const ay = (from[1] - uz * startExt) * MM
  const bx = (to[0] + ux * endExt) * MM
  const by = (to[1] + uz * endExt) * MM
  return [
    `${ax + nx * half},${ay + nz * half}`,
    `${bx + nx * half},${by + nz * half}`,
    `${bx - nx * half},${by - nz * half}`,
    `${ax - nx * half},${ay - nz * half}`,
  ].join(' ')
}

function chooseDoorSwingNormal(op: Opening, layout: LayoutDef, mid: Vec2, n: Vec2): Vec2 {
  const roomPlus = roomAt(layout, [mid[0] + n[0] * 0.35, mid[1] + n[1] * 0.35])
  const roomMinus = roomAt(layout, [mid[0] - n[0] * 0.35, mid[1] - n[1] * 0.35])
  let sign: 1 | -1 = 1
  if (op.entrance) {
    sign = !roomPlus && roomMinus ? -1 : 1
  } else if (roomPlus?.id === 'hall' && roomMinus) {
    sign = -1
  } else if (roomMinus?.id === 'hall' && roomPlus) {
    sign = 1
  } else if (!roomPlus && roomMinus) {
    sign = -1
  }
  return [n[0] * sign, n[1] * sign]
}

interface DimSegment {
  fromMm: number
  toMm: number
  label: string
}

function buildFacadeSegments(
  walls: WallDef[],
  interiorWalls: WallDef[],
  axis: 'x' | 'z',
  coordM: number,
  minM: number,
  maxM: number,
): DimSegment[] {
  const pts = new Set<number>([Math.round(minM * MM), Math.round(maxM * MM)])
  const tol = 0.06

  for (const w of walls) {
    const c0 = axis === 'x' ? w.from[1] : w.from[0]
    const c1 = axis === 'x' ? w.to[1] : w.to[0]
    if (Math.abs(c0 - coordM) > tol || Math.abs(c1 - coordM) > tol) continue

    const p0 = axis === 'x' ? w.from[0] : w.from[1]
    const p1 = axis === 'x' ? w.to[0] : w.to[1]
    const len = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1])
    if (len < 1e-6) continue
    const dir = p1 >= p0 ? 1 : -1

    for (const op of w.openings ?? []) {
      const a = Math.round((p0 + dir * op.offset) * MM)
      const b = Math.round((p0 + dir * (op.offset + op.width)) * MM)
      pts.add(a)
      pts.add(b)
    }
  }

  for (const w of interiorWalls) {
    const checkEndpoint = (p: Vec2) => {
      const perpCoord = axis === 'x' ? p[1] : p[0]
      const alongCoord = axis === 'x' ? p[0] : p[1]
      if (Math.abs(perpCoord - coordM) <= tol && alongCoord >= minM - tol && alongCoord <= maxM + tol) {
        pts.add(Math.round(alongCoord * MM))
      }
    }
    checkEndpoint(w.from)
    checkEndpoint(w.to)
  }

  const sorted = [...pts].sort((a, b) => a - b)
  const clean: number[] = []
  for (const v of sorted) {
    if (clean.length === 0 || v - clean[clean.length - 1] >= 40) {
      clean.push(v)
    }
  }

  const segs: DimSegment[] = []
  for (let i = 0; i < clean.length - 1; i++) {
    const lenMm = clean[i + 1] - clean[i]
    if (lenMm >= 40) {
      segs.push({ fromMm: clean[i], toMm: clean[i + 1], label: String(lenMm) })
    }
  }
  return segs
}

function DimChain({
  orientation,
  lineCoord,
  anchorCoord,
  segments,
  side,
  bold = false,
}: {
  orientation: 'h' | 'v'
  lineCoord: number
  anchorCoord: number
  segments: DimSegment[]
  side: -1 | 1
  bold?: boolean
}) {
  if (segments.length === 0) return null
  const tick = 70
  const extOver = 110
  const color = bold ? '#0D1B2A' : '#334155'
  const lineColor = bold ? '#1E5FA8' : '#64748B'
  const ticks = new Set<number>()
  segments.forEach((s) => {
    ticks.add(s.fromMm)
    ticks.add(s.toMm)
  })

  if (orientation === 'h') {
    const xStart = segments[0].fromMm
    const xEnd = segments[segments.length - 1].toMm
    return (
      <g className="dim-chain">
        {[...ticks].map((x) => (
          <g key={x}>
            <line
              x1={x}
              y1={anchorCoord}
              x2={x}
              y2={lineCoord + side * extOver}
              stroke="#94A3B8"
              strokeWidth={12}
            />
            <line
              x1={x - tick}
              y1={lineCoord + tick}
              x2={x + tick}
              y2={lineCoord - tick}
              stroke={color}
              strokeWidth={24}
            />
          </g>
        ))}
        <line
          x1={xStart - 90}
          y1={lineCoord}
          x2={xEnd + 90}
          y2={lineCoord}
          stroke={lineColor}
          strokeWidth={bold ? 18 : 14}
        />
        {segments.map((s, idx) => {
          const span = s.toMm - s.fromMm
          const cx = (s.fromMm + s.toMm) / 2
          const stagger = span < 450 && idx % 2 === 1 ? side * 170 : 0
          return (
            <text
              key={`${s.fromMm}-${s.toMm}`}
              x={cx}
              y={lineCoord + (side < 0 ? -90 : 195) + stagger}
              textAnchor="middle"
              fontSize={bold ? 175 : 145}
              fontWeight={bold ? 600 : 500}
              fill={color}
            >
              {s.label}
            </text>
          )
        })}
      </g>
    )
  }

  const yStart = segments[0].fromMm
  const yEnd = segments[segments.length - 1].toMm
  return (
    <g className="dim-chain">
      {[...ticks].map((y) => (
        <g key={y}>
          <line
            x1={anchorCoord}
            y1={y}
            x2={lineCoord + side * extOver}
            y2={y}
            stroke="#94A3B8"
            strokeWidth={12}
          />
          <line
            x1={lineCoord - tick}
            y1={y + tick}
            x2={lineCoord + tick}
            y2={y - tick}
            stroke={color}
            strokeWidth={24}
          />
        </g>
      ))}
      <line
        x1={lineCoord}
        y1={yStart - 90}
        x2={lineCoord}
        y2={yEnd + 90}
        stroke={lineColor}
        strokeWidth={bold ? 18 : 14}
      />
      {segments.map((s, idx) => {
        const span = s.toMm - s.fromMm
        const cy = (s.fromMm + s.toMm) / 2
        const stagger = span < 450 && idx % 2 === 1 ? side * 170 : 0
        const tx = lineCoord + (side < 0 ? -110 : 195) + stagger
        return (
          <text
            key={`${s.fromMm}-${s.toMm}`}
            x={tx}
            y={cy}
            textAnchor="middle"
            dominantBaseline="central"
            transform={`rotate(-90 ${tx} ${cy})`}
            fontSize={bold ? 175 : 145}
            fontWeight={bold ? 600 : 500}
            fill={color}
          >
            {s.label}
          </text>
        )
      })}
    </g>
  )
}

function FurnitureSymbol({ item }: { item: FurnitureDef }) {
  const w = item.size[0] * MM
  const d = item.size[1] * MM
  const h = item.size[2]
  const hw = w / 2
  const hd = d / 2
  const rot = -(item.rotation ?? 0)
  const stroke = '#334155'
  const fill = '#F8FAFC'

  const renderShape = () => {
    switch (item.type) {
      case 'bed':
        return (
          <>
            <rect x={-hw} y={-hd} width={w} height={d} rx={30} fill={fill} stroke={stroke} strokeWidth={18} />
            <rect x={-hw} y={-hd} width={w} height={90} fill="#E2E8F0" stroke={stroke} strokeWidth={16} />
            <rect
              x={-hw + 80}
              y={-hd + 140}
              width={w * 0.4}
              height={320}
              rx={40}
              fill="#FFFFFF"
              stroke={stroke}
              strokeWidth={14}
            />
            <rect
              x={hw - 80 - w * 0.4}
              y={-hd + 140}
              width={w * 0.4}
              height={320}
              rx={40}
              fill="#FFFFFF"
              stroke={stroke}
              strokeWidth={14}
            />
            <line x1={-hw} y1={-hd + d * 0.36} x2={hw} y2={-hd + d * 0.36} stroke={stroke} strokeWidth={14} />
          </>
        )
      case 'sofa': {
        const arm = Math.min(160, w * 0.14)
        const back = Math.min(180, d * 0.24)
        return (
          <>
            <rect x={-hw} y={-hd} width={w} height={d} rx={35} fill={fill} stroke={stroke} strokeWidth={18} />
            <rect x={-hw} y={-hd} width={w} height={back} rx={20} fill="#E2E8F0" stroke={stroke} strokeWidth={14} />
            <rect x={-hw} y={-hd} width={arm} height={d} rx={20} fill="#E2E8F0" stroke={stroke} strokeWidth={14} />
            <rect x={hw - arm} y={-hd} width={arm} height={d} rx={20} fill="#E2E8F0" stroke={stroke} strokeWidth={14} />
            <line x1={0} y1={-hd + back} x2={0} y2={hd} stroke="#94A3B8" strokeWidth={12} />
          </>
        )
      }
      case 'table': {
        const chairs: React.JSX.Element[] = []
        if (h >= 0.7) {
          if (w >= d) {
            chairs.push(
              <rect key="c1" x={-190} y={-hd - 170} width={380} height={150} rx={25} fill="#FFFFFF" stroke={stroke} strokeWidth={14} />,
              <rect key="c2" x={-190} y={hd + 20} width={380} height={150} rx={25} fill="#FFFFFF" stroke={stroke} strokeWidth={14} />,
            )
          } else {
            chairs.push(
              <rect key="c1" x={-hw - 170} y={-190} width={150} height={380} rx={25} fill="#FFFFFF" stroke={stroke} strokeWidth={14} />,
              <rect key="c2" x={hw + 20} y={-190} width={150} height={380} rx={25} fill="#FFFFFF" stroke={stroke} strokeWidth={14} />,
            )
          }
        }
        return (
          <>
            {chairs}
            <rect x={-hw} y={-hd} width={w} height={d} rx={20} fill={fill} stroke={stroke} strokeWidth={18} />
          </>
        )
      }
      case 'cabinet':
        return (
          <>
            <rect x={-hw} y={-hd} width={w} height={d} fill="#F1F5F9" stroke={stroke} strokeWidth={18} />
            <line x1={-hw} y1={-hd} x2={hw} y2={hd} stroke="#94A3B8" strokeWidth={12} />
            <line x1={-hw} y1={hd} x2={hw} y2={-hd} stroke="#94A3B8" strokeWidth={12} />
          </>
        )
      case 'bathtub':
        return (
          <>
            <rect x={-hw} y={-hd} width={w} height={d} rx={40} fill={fill} stroke={stroke} strokeWidth={18} />
            <rect
              x={-hw + 75}
              y={-hd + 75}
              width={Math.max(100, w - 150)}
              height={Math.max(100, d - 150)}
              rx={110}
              fill="#FFFFFF"
              stroke={stroke}
              strokeWidth={14}
            />
            <circle cx={0} cy={-hd + 190} r={32} fill="none" stroke={stroke} strokeWidth={12} />
          </>
        )
      case 'toilet':
        return (
          <>
            <rect x={-hw} y={-hd} width={w} height={180} rx={25} fill="#FFFFFF" stroke={stroke} strokeWidth={16} />
            <ellipse
              cx={0}
              cy={80}
              rx={Math.max(100, hw * 0.88)}
              ry={Math.max(120, (d - 160) * 0.5)}
              fill="#FFFFFF"
              stroke={stroke}
              strokeWidth={16}
            />
          </>
        )
      case 'sink':
        return (
          <>
            <rect x={-hw} y={-hd} width={w} height={d} rx={25} fill={fill} stroke={stroke} strokeWidth={16} />
            <rect
              x={-hw + 70}
              y={-hd + 70}
              width={Math.max(80, w - 140)}
              height={Math.max(80, d - 140)}
              rx={45}
              fill="#FFFFFF"
              stroke={stroke}
              strokeWidth={14}
            />
            <circle cx={0} cy={-hd + 55} r={22} fill={stroke} />
          </>
        )
    }
  }

  return (
    <g transform={`translate(${item.at[0] * MM}, ${item.at[1] * MM}) rotate(${rot})`}>
      {renderShape()}
    </g>
  )
}

function KitchenRunSymbol({ run, primary }: { run: KitchenRun; primary: boolean }) {
  const dx = run.to[0] - run.from[0]
  const dz = run.to[1] - run.from[1]
  const lenM = Math.hypot(dx, dz)
  if (lenM < 0.1) return null
  const lenMm = lenM * MM
  const depthMm = KITCHEN_DEPTH * MM
  const r = kitchenRunRect(run)
  const count = Math.max(1, Math.round(lenM / 0.62))
  const modMm = lenMm / count
  const ux = dx / lenM
  const uz = dz / lenM
  const fx = run.facing[0]
  const fz = run.facing[1]
  const tallIdx = primary && count >= 3 ? count - 1 : -1

  const centerMod = (i: number): [number, number] => [
    (run.from[0] + ux * ((modMm * (i + 0.5)) / MM) + fx * (KITCHEN_DEPTH / 2)) * MM,
    (run.from[1] + uz * ((modMm * (i + 0.5)) / MM) + fz * (KITCHEN_DEPTH / 2)) * MM,
  ]

  const midFront: [number, number] = [
    ((run.from[0] + run.to[0]) / 2 + fx * (KITCHEN_DEPTH + 0.22)) * MM,
    ((run.from[1] + run.to[1]) / 2 + fz * (KITCHEN_DEPTH + 0.22)) * MM,
  ]

  return (
    <g>
      <rect
        x={r.minX * MM}
        y={r.minZ * MM}
        width={(r.maxX - r.minX) * MM}
        height={(r.maxZ - r.minZ) * MM}
        fill="#E7EFF8"
        stroke="#1E5FA8"
        strokeWidth={22}
      />
      {Array.from({ length: count - 1 }, (_, idx) => {
        const t = (idx + 1) / count
        const bx = (run.from[0] + dx * t) * MM
        const bz = (run.from[1] + dz * t) * MM
        return (
          <line
            key={idx}
            x1={bx}
            y1={bz}
            x2={bx + fx * depthMm}
            y2={bz + fz * depthMm}
            stroke="#1E5FA8"
            strokeWidth={12}
          />
        )
      })}
      {tallIdx >= 0 && (() => {
        const [cx, cy] = centerMod(tallIdx)
        return (
          <g>
            <line x1={cx - 160} y1={cy - 160} x2={cx + 160} y2={cy + 160} stroke="#1E5FA8" strokeWidth={12} />
            <line x1={cx - 160} y1={cy + 160} x2={cx + 160} y2={cy - 160} stroke="#1E5FA8" strokeWidth={12} />
          </g>
        )
      })()}
      {primary && count >= 2 && (() => {
        const [sx, sy] = centerMod(0)
        const [hx, hy] = centerMod(1)
        return (
          <g>
            <rect x={sx - 180} y={sy - 140} width={360} height={280} rx={30} fill="#FFFFFF" stroke="#1E5FA8" strokeWidth={14} />
            <circle cx={sx} cy={sy} r={22} fill="#1E5FA8" />
            <rect x={hx - 190} y={hy - 180} width={380} height={360} rx={20} fill="#FFFFFF" stroke="#1E5FA8" strokeWidth={14} />
            <circle cx={hx - 85} cy={hy - 80} r={52} fill="none" stroke="#1E5FA8" strokeWidth={12} />
            <circle cx={hx + 85} cy={hy - 80} r={42} fill="none" stroke="#1E5FA8" strokeWidth={12} />
            <circle cx={hx - 85} cy={hy + 80} r={42} fill="none" stroke="#1E5FA8" strokeWidth={12} />
            <circle cx={hx + 85} cy={hy + 80} r={58} fill="none" stroke="#1E5FA8" strokeWidth={12} />
          </g>
        )
      })()}
      <text
        x={midFront[0]}
        y={midFront[1]}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={125}
        fontWeight={600}
        fill="#1E5FA8"
      >
        {Math.round(lenMm)}
      </text>
    </g>
  )
}

function PlinthLines({ room, allWalls }: { room: RoomDef; allWalls: WallDef[] }) {
  const poly = room.polygon
  if (poly.length < 3) return null
  const sign = polygonArea(poly) > 0 ? 1 : -1

  // Собрать проёмы (двери и открытые проёмы) для вычитания из линии плинтуса
  const openingSegs = allWalls.flatMap((w) => {
    const dx = w.to[0] - w.from[0]
    const dz = w.to[1] - w.from[1]
    const len = Math.hypot(dx, dz)
    if (len < 1e-6) return []
    const ux = dx / len
    const uz = dz / len
    return (w.openings ?? [])
      .filter((op) => op.type === 'door' || op.type === 'opening')
      .map((op) => ({
        a: [w.from[0] + ux * op.offset, w.from[1] + uz * op.offset] as Vec2,
        b: [w.from[0] + ux * (op.offset + op.width), w.from[1] + uz * (op.offset + op.width)] as Vec2,
        ux,
        uz,
      }))
  })

  const segments: [Vec2, Vec2][] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const ex = b[0] - a[0]
    const ez = b[1] - a[1]
    const elen = Math.hypot(ex, ez)
    if (elen < 0.05) continue
    const ux = ex / elen
    const uz = ez / elen
    // нормаль внутрь комнаты
    const nx = (-ez / elen) * sign
    const nz = (ex / elen) * sign

    const cuts: [number, number][] = []
    for (const op of openingSegs) {
      if (Math.abs(op.ux * ux + op.uz * uz) < 0.96) continue
      const perpDist = Math.abs((op.a[0] - a[0]) * (-uz) + (op.a[1] - a[1]) * ux)
      if (perpDist > 0.22) continue
      const t0 = (op.a[0] - a[0]) * ux + (op.a[1] - a[1]) * uz
      const t1 = (op.b[0] - a[0]) * ux + (op.b[1] - a[1]) * uz
      cuts.push([Math.min(t0, t1), Math.max(t0, t1)])
    }
    cuts.sort((c1, c2) => c1[0] - c2[0])

    let cursor = 0.07
    const endLimit = elen - 0.07
    for (const [c0, c1] of cuts) {
      if (c1 <= cursor) continue
      if (c0 >= endLimit) break
      if (c0 - cursor > 0.04) {
        const inset = 0.095
        segments.push([
          [a[0] + ux * cursor + nx * inset, a[1] + uz * cursor + nz * inset],
          [a[0] + ux * Math.min(c0, endLimit) + nx * inset, a[1] + uz * Math.min(c0, endLimit) + nz * inset],
        ])
      }
      cursor = Math.max(cursor, c1)
    }
    if (endLimit - cursor > 0.04) {
      const inset = 0.095
      segments.push([
        [a[0] + ux * cursor + nx * inset, a[1] + uz * cursor + nz * inset],
        [a[0] + ux * endLimit + nx * inset, a[1] + uz * endLimit + nz * inset],
      ])
    }
  }

  return (
    <g>
      {segments.map(([p0, p1], i) => (
        <line
          key={i}
          x1={p0[0] * MM}
          y1={p0[1] * MM}
          x2={p1[0] * MM}
          y2={p1[1] * MM}
          stroke="#1E5FA8"
          strokeWidth={56}
          strokeLinecap="butt"
        />
      ))}
    </g>
  )
}

function WallRender({
  wall,
  exterior,
  layout,
  hatchId,
  markLookup,
  showMarks,
  muted,
}: {
  wall: WallDef
  exterior: boolean
  layout: LayoutDef
  hatchId: string
  markLookup: Map<string, string>
  showMarks: boolean
  muted?: boolean
}) {
  const dx = wall.to[0] - wall.from[0]
  const dz = wall.to[1] - wall.from[1]
  const len = Math.hypot(dx, dz)
  if (len < 1e-6) return null
  const ux = dx / len
  const uz = dz / len
  const nx = -uz
  const nz = ux
  const t = wall.thickness
  const half = (t * MM) / 2
  const at = (offset: number): Vec2 => [wall.from[0] + ux * offset, wall.from[1] + uz * offset]
  const openings = [...(wall.openings ?? [])].sort((a, b) => a.offset - b.offset)

  const solidParts: string[] = []
  let cursor = exterior ? -t / 2 : 0
  const end = exterior ? len + t / 2 : len
  for (const op of openings) {
    if (op.offset - cursor > 0.005) {
      solidParts.push(wallStripPoints(at(cursor), at(op.offset), t))
    }
    cursor = Math.max(cursor, op.offset + op.width)
  }
  if (end - cursor > 0.005) {
    solidParts.push(wallStripPoints(at(cursor), at(end), t))
  }

  return (
    <g>
      {solidParts.map((pts, i) => (
        <polygon
          key={i}
          points={pts}
          fill={muted ? '#F1F5F9' : `url(#${hatchId})`}
          stroke={muted ? '#94A3B8' : '#0D1B2A'}
          strokeWidth={muted ? 16 : 22}
        />
      ))}
      {openings.map((op, i) => {
        const p0 = at(op.offset)
        const p1 = at(op.offset + op.width)
        const mid = at(op.offset + op.width / 2)
        const mark = markLookup.get(openingGroupKey(op, t))

        if (op.type === 'window') {
          const x0 = p0[0] * MM
          const y0 = p0[1] * MM
          const x1 = p1[0] * MM
          const y1 = p1[1] * MM
          const frameOff = half * 0.45
          return (
            <g key={i}>
              <polygon
                points={wallStripPoints(p0, p1, t)}
                fill="#FFFFFF"
                stroke="#334155"
                strokeWidth={14}
              />
              <line
                x1={x0 + nx * frameOff}
                y1={y0 + nz * frameOff}
                x2={x1 + nx * frameOff}
                y2={y1 + nz * frameOff}
                stroke="#1E5FA8"
                strokeWidth={14}
              />
              <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="#0D1B2A" strokeWidth={16} />
              <line
                x1={x0 - nx * frameOff}
                y1={y0 - nz * frameOff}
                x2={x1 - nx * frameOff}
                y2={y1 - nz * frameOff}
                stroke="#1E5FA8"
                strokeWidth={14}
              />
              {showMarks && mark && (
                <g transform={`translate(${mid[0] * MM + nx * (half + 170)}, ${mid[1] * MM + nz * (half + 170)})`}>
                  <rect x={-165} y={-95} width={330} height={190} rx={30} fill="#FFFFFF" stroke="#1E5FA8" strokeWidth={14} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={115} fontWeight={600} fill="#1E5FA8">
                    {mark}
                  </text>
                </g>
              )}
            </g>
          )
        }

        if (op.type === 'door') {
          const hingeAtStart = op.offset <= len - (op.offset + op.width)
          const hinge = hingeAtStart ? p0 : p1
          const latch = hingeAtStart ? p1 : p0
          const swing = chooseDoorSwingNormal(op, layout, mid, [nx, nz])
          const rMm = op.width * MM
          const hx = hinge[0] * MM
          const hy = hinge[1] * MM
          const lx = latch[0] * MM
          const ly = latch[1] * MM
          const ox = hx + swing[0] * rMm
          const oy = hy + swing[1] * rMm

          const vx = lx - hx
          const vy = ly - hy
          const cross = vx * swing[1] - vy * swing[0]
          const sweepFlag = cross >= 0 ? 1 : 0
          const leafColor = op.entrance ? '#0D1B2A' : '#1E5FA8'

          return (
            <g key={i}>
              <line x1={hx} y1={hy} x2={ox} y2={oy} stroke={leafColor} strokeWidth={34} strokeLinecap="round" />
              <path
                d={`M ${lx} ${ly} A ${rMm} ${rMm} 0 0 ${sweepFlag} ${ox} ${oy}`}
                fill="none"
                stroke="#64748B"
                strokeWidth={14}
                strokeDasharray="65 45"
              />
              {showMarks && mark && (
                <g transform={`translate(${mid[0] * MM - swing[0] * (half + 170)}, ${mid[1] * MM - swing[1] * (half + 170)})`}>
                  <rect x={-165} y={-95} width={330} height={190} rx={30} fill="#FFFFFF" stroke={leafColor} strokeWidth={14} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={115} fontWeight={600} fill={leafColor}>
                    {mark}
                  </text>
                </g>
              )}
            </g>
          )
        }

        // open portal
        return (
          <g key={i}>
            <line
              x1={p0[0] * MM + nx * half}
              y1={p0[1] * MM + nz * half}
              x2={p1[0] * MM + nx * half}
              y2={p1[1] * MM + nz * half}
              stroke="#64748B"
              strokeWidth={14}
              strokeDasharray="70 55"
            />
            <line
              x1={p0[0] * MM - nx * half}
              y1={p0[1] * MM - nz * half}
              x2={p1[0] * MM - nx * half}
              y2={p1[1] * MM - nz * half}
              stroke="#64748B"
              strokeWidth={14}
              strokeDasharray="70 55"
            />
            {showMarks && mark && (
              <g transform={`translate(${mid[0] * MM}, ${mid[1] * MM})`}>
                <rect x={-155} y={-90} width={310} height={180} rx={30} fill="#FFFFFF" stroke="#64748B" strokeWidth={12} />
                <text textAnchor="middle" dominantBaseline="central" fontSize={110} fontWeight={600} fill="#475569">
                  {mark}
                </text>
              </g>
            )}
          </g>
        )
      })}
    </g>
  )
}

function DiffWallOverlay({ diff, kind, hatchId }: { diff: WallDiffItem; kind: 'demolish' | 'install'; hatchId: string }) {
  const pts = wallStripPoints(diff.from, diff.to, diff.thickness)
  const mx = ((diff.from[0] + diff.to[0]) / 2) * MM
  const my = ((diff.from[1] + diff.to[1]) / 2) * MM
  const stroke = kind === 'demolish' ? '#DC2626' : '#16A34A'
  const dx = diff.to[0] - diff.from[0]
  const dz = diff.to[1] - diff.from[1]
  const len = Math.hypot(dx, dz)
  const crossCount = kind === 'demolish' ? Math.max(1, Math.floor(len / 0.7)) : 0

  return (
    <g>
      <polygon
        points={pts}
        fill={`url(#${hatchId})`}
        stroke={stroke}
        strokeWidth={26}
        strokeDasharray={kind === 'demolish' ? '110 65' : undefined}
      />
      {Array.from({ length: crossCount }, (_, idx) => {
        const t = (idx + 0.5) / crossCount
        const cx = (diff.from[0] + dx * t) * MM
        const cy = (diff.from[1] + dz * t) * MM
        return (
          <g key={idx}>
            <line x1={cx - 75} y1={cy - 75} x2={cx + 75} y2={cy + 75} stroke="#DC2626" strokeWidth={22} />
            <line x1={cx - 75} y1={cy + 75} x2={cx + 75} y2={cy - 75} stroke="#DC2626" strokeWidth={22} />
          </g>
        )
      })}
      <g transform={`translate(${mx}, ${my})`}>
        <rect
          x={-260}
          y={-105}
          width={520}
          height={210}
          rx={35}
          fill="#FFFFFF"
          stroke={stroke}
          strokeWidth={16}
        />
        <text textAnchor="middle" dominantBaseline="central" fontSize={120} fontWeight={600} fill={stroke}>
          {kind === 'demolish' ? '−' : '+'} {Math.round(diff.length * MM)}
        </text>
      </g>
    </g>
  )
}

export function BlueprintSvg({
  apartment,
  layout,
  mode,
  kitchenRuns,
  bom,
  className,
}: BlueprintSvgProps): React.JSX.Element {
  const rawId = useId()
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '')

  const bounds = useMemo(() => getBounds(apartment), [apartment])
  const allWalls = useMemo(() => [...apartment.shell.walls, ...layout.walls], [apartment, layout])
  const markLookup = useMemo(() => buildOpeningMarkLookup(bom?.openings ?? []), [bom])

  const baseLayout = useMemo(
    () =>
      (apartment.baseLayoutId && apartment.layouts.find((l) => l.id === apartment.baseLayoutId)) ||
      apartment.layouts[0],
    [apartment],
  )

  const minX = bounds.minX * MM
  const minY = bounds.minZ * MM
  const maxX = bounds.maxX * MM
  const maxY = bounds.maxZ * MM
  const wMm = Math.round(bounds.w * MM)
  const dMm = Math.round(bounds.d * MM)

  const northInner = useMemo(
    () => buildFacadeSegments(apartment.shell.walls, layout.walls, 'x', bounds.minZ, bounds.minX, bounds.maxX),
    [apartment.shell.walls, layout.walls, bounds],
  )
  const southInner = useMemo(
    () => buildFacadeSegments(apartment.shell.walls, layout.walls, 'x', bounds.maxZ, bounds.minX, bounds.maxX),
    [apartment.shell.walls, layout.walls, bounds],
  )
  const westInner = useMemo(
    () => buildFacadeSegments(apartment.shell.walls, layout.walls, 'z', bounds.minX, bounds.minZ, bounds.maxZ),
    [apartment.shell.walls, layout.walls, bounds],
  )
  const eastInner = useMemo(
    () => buildFacadeSegments(apartment.shell.walls, layout.walls, 'z', bounds.maxX, bounds.minZ, bounds.maxZ),
    [apartment.shell.walls, layout.walls, bounds],
  )

  const furnitureObstacles = useMemo(
    () => [
      ...layout.furniture.map(furnitureRect),
      ...(kitchenRuns ?? []).map(kitchenRunRect),
    ],
    [layout.furniture, kitchenRuns],
  )

  const hatchWallId = `hatch-wall-${uid}`
  const hatchDemolishId = `hatch-demolish-${uid}`
  const hatchInstallId = `hatch-install-${uid}`
  const hatchPlanksId = `hatch-planks-${uid}`
  const hatchTilesId = `hatch-tiles-${uid}`

  const resolvedKitchenRuns =
    kitchenRuns ?? layout.kitchen.linear?.runs ?? Object.values(layout.kitchen)[0]?.runs ?? []

  return (
    <svg
      viewBox={`${minX - PAD_X} ${minY - PAD_Y} ${wMm + PAD_X * 2} ${dMm + PAD_Y * 2}`}
      className={className}
      role="img"
      aria-label={`Чертёж (${mode}): ${layout.title}`}
    >
      <defs>
        <pattern id={hatchWallId} width={140} height={140} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={140} height={140} fill="#E2E4E8" />
          <line x1={0} y1={0} x2={0} y2={140} stroke="#334155" strokeWidth={18} />
        </pattern>
        <pattern id={hatchDemolishId} width={150} height={150} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={150} height={150} fill="#FEE2E2" />
          <line x1={0} y1={0} x2={0} y2={150} stroke="#DC2626" strokeWidth={24} />
        </pattern>
        <pattern id={hatchInstallId} width={150} height={150} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width={150} height={150} fill="#DCFCE7" />
          <line x1={0} y1={0} x2={0} y2={150} stroke="#16A34A" strokeWidth={24} />
        </pattern>
        <pattern id={hatchPlanksId} width={1200} height={360} patternUnits="userSpaceOnUse">
          <rect width={1200} height={360} fill="#F7F1E5" />
          <line x1={0} y1={0} x2={1200} y2={0} stroke="#CBB799" strokeWidth={12} />
          <line x1={0} y1={180} x2={1200} y2={180} stroke="#CBB799" strokeWidth={12} />
          <line x1={380} y1={0} x2={380} y2={180} stroke="#CBB799" strokeWidth={10} />
          <line x1={960} y1={180} x2={960} y2={360} stroke="#CBB799" strokeWidth={10} />
        </pattern>
        <pattern id={hatchTilesId} width={450} height={450} patternUnits="userSpaceOnUse">
          <rect width={450} height={450} fill="#EEF3F7" />
          <path d="M 450 0 L 0 0 0 450" fill="none" stroke="#94A3B8" strokeWidth={12} />
        </pattern>
      </defs>

      {/* Помещения */}
      {layout.rooms.map((room) => {
        const fill =
          mode === 'floors'
            ? room.wet
              ? `url(#${hatchTilesId})`
              : `url(#${hatchPlanksId})`
            : room.wet
              ? '#F5F7F9'
              : '#FFFFFF'
        return (
          <polygon
            key={room.id}
            points={room.polygon.map((p) => `${p[0] * MM},${p[1] * MM}`).join(' ')}
            fill={fill}
            stroke="#E2E0DA"
            strokeWidth={10}
          />
        )
      })}

      {/* Плинтус по сухим комнатам в режиме floors */}
      {mode === 'floors' &&
        layout.rooms
          .filter((r) => !r.wet)
          .map((room) => <PlinthLines key={`plinth-${room.id}`} room={room} allWalls={allWalls} />)}

      {/* Наружные и внутренние стены */}
      {mode === 'demolition' ? (
        <g>
          {apartment.shell.walls.map((w) => (
            <WallRender
              key={w.id}
              wall={w}
              exterior
              layout={layout}
              hatchId={hatchWallId}
              markLookup={markLookup}
              showMarks={false}
              muted
            />
          ))}
          {baseLayout.walls.map((w) => (
            <WallRender
              key={`base-${w.id}`}
              wall={w}
              exterior={false}
              layout={baseLayout}
              hatchId={hatchWallId}
              markLookup={markLookup}
              showMarks={false}
              muted
            />
          ))}
          {(bom?.demolishedWalls ?? []).map((d) => (
            <DiffWallOverlay key={`dem-${d.id}`} diff={d} kind="demolish" hatchId={hatchDemolishId} />
          ))}
          {(bom?.installedWalls ?? []).map((inst) => (
            <DiffWallOverlay key={`ins-${inst.id}`} diff={inst} kind="install" hatchId={hatchInstallId} />
          ))}
        </g>
      ) : (
        <g>
          {apartment.shell.walls.map((w) => (
            <WallRender
              key={w.id}
              wall={w}
              exterior
              layout={layout}
              hatchId={hatchWallId}
              markLookup={markLookup}
              showMarks={mode === 'measure' || mode === 'furniture'}
            />
          ))}
          {layout.walls.map((w) => (
            <WallRender
              key={w.id}
              wall={w}
              exterior={false}
              layout={layout}
              hatchId={hatchWallId}
              markLookup={markLookup}
              showMarks={mode === 'measure' || mode === 'furniture'}
            />
          ))}
        </g>
      )}

      {/* Мебель и кухня в режиме furniture */}
      {mode === 'furniture' && (
        <g>
          {resolvedKitchenRuns.map((run, i) => (
            <KitchenRunSymbol key={i} run={run} primary={i === 0} />
          ))}
          {layout.furniture.map((item, i) => (
            <FurnitureSymbol key={i} item={item} />
          ))}
        </g>
      )}

      {/* Подписи комнат и выноски */}
      {layout.rooms.map((room) => {
        const basePt = roomLabelPoint(room)
        const pt =
          mode === 'furniture'
            ? (clampToRoom(room.polygon, basePt, 0.3, furnitureObstacles) ?? basePt)
            : basePt
        const cx = pt[0] * MM
        const cy = pt[1] * MM
        const area = Math.abs(polygonArea(room.polygon))

        if (mode === 'furniture') {
          return (
            <g key={`lbl-${room.id}`} transform={`translate(${cx}, ${cy})`}>
              <rect x={-520} y={-110} width={1040} height={220} rx={36} fill="rgba(255,255,255,0.88)" />
              <text textAnchor="middle" y={-15} fontSize={125} fontWeight={600} fill="#1E293B">
                {room.title}
              </text>
              <text textAnchor="middle" y={105} fontSize={110} fontWeight={500} fill="#64748B">
                {area.toFixed(1)} м²
              </text>
            </g>
          )
        }

        if (mode === 'floors') {
          return (
            <g key={`lbl-${room.id}`} transform={`translate(${cx}, ${cy})`}>
              <rect
                x={-680}
                y={-210}
                width={1360}
                height={430}
                rx={44}
                fill="rgba(255,255,255,0.92)"
                stroke={room.wet ? '#94A3B8' : '#1E5FA8'}
                strokeWidth={14}
              />
              <text textAnchor="middle" y={-65} fontSize={135} fontWeight={600} fill="#0D1B2A">
                {room.title}
              </text>
              <text textAnchor="middle" y={90} fontSize={120} fontWeight={500} fill="#334155">
                {room.wet ? 'Плитка' : 'Доска / ламинат'} · {area.toFixed(1)} м²
              </text>
              {!room.wet && (
                <path
                  d="M -220 175 L 220 175 M -170 140 L -220 175 L -170 210 M 170 140 L 220 175 L 170 210"
                  fill="none"
                  stroke="#1E5FA8"
                  strokeWidth={14}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </g>
          )
        }

        return (
          <g key={`lbl-${room.id}`} transform={`translate(${cx}, ${cy})`}>
            <text textAnchor="middle" y={-40} fontSize={145} fontWeight={600} fill="#0D1B2A">
              {room.title}
            </text>
            <rect
              x={-310}
              y={35}
              width={620}
              height={210}
              rx={105}
              fill="#FFFFFF"
              stroke="#1E5FA8"
              strokeWidth={16}
            />
            <text textAnchor="middle" y={180} fontSize={135} fontWeight={600} fill="#1E5FA8">
              {area.toFixed(1)} м²
            </text>
          </g>
        )
      })}

      {/* Размерные цепочки по 4 фасадам */}
      <DimChain
        orientation="h"
        lineCoord={minY - 580}
        anchorCoord={minY - 150}
        segments={northInner}
        side={-1}
      />
      <DimChain
        orientation="h"
        lineCoord={minY - 1020}
        anchorCoord={minY - 150}
        segments={[{ fromMm: minX, toMm: maxX, label: String(wMm) }]}
        side={-1}
        bold
      />
      <DimChain
        orientation="h"
        lineCoord={maxY + 580}
        anchorCoord={maxY + 150}
        segments={southInner}
        side={1}
      />
      <DimChain
        orientation="h"
        lineCoord={maxY + 1020}
        anchorCoord={maxY + 150}
        segments={[{ fromMm: minX, toMm: maxX, label: String(wMm) }]}
        side={1}
        bold
      />
      <DimChain
        orientation="v"
        lineCoord={minX - 580}
        anchorCoord={minX - 150}
        segments={westInner}
        side={-1}
      />
      <DimChain
        orientation="v"
        lineCoord={minX - 1020}
        anchorCoord={minX - 150}
        segments={[{ fromMm: minY, toMm: maxY, label: String(dMm) }]}
        side={-1}
        bold
      />
      <DimChain
        orientation="v"
        lineCoord={maxX + 580}
        anchorCoord={maxX + 150}
        segments={eastInner}
        side={1}
      />
      <DimChain
        orientation="v"
        lineCoord={maxX + 1020}
        anchorCoord={maxX + 150}
        segments={[{ fromMm: minY, toMm: maxY, label: String(dMm) }]}
        side={1}
        bold
      />
    </svg>
  )
}
