import type { ReactNode } from 'react'
import type { ApartmentDef, KitchenRun, LayoutDef, WallDef } from '../config/types'
import { getBounds, kitchenRunRect } from '../lib/geometry'

interface PlanSvgProps {
  apartment: ApartmentDef
  layout: LayoutDef
  /** поля вокруг плана в метрах */
  padding?: number
  activeRoom?: string | null
  onRoomClick?: (roomId: string) => void
  kitchenRuns?: KitchenRun[]
  className?: string
  children?: ReactNode
}

function WallLines({ wall }: { wall: WallDef }) {
  const dx = wall.to[0] - wall.from[0]
  const dz = wall.to[1] - wall.from[1]
  const len = Math.hypot(dx, dz)
  const at = (offset: number) => [wall.from[0] + (dx / len) * offset, wall.from[1] + (dz / len) * offset]
  return (
    <>
      <line
        x1={wall.from[0]}
        y1={wall.from[1]}
        x2={wall.to[0]}
        y2={wall.to[1]}
        stroke="#3d4043"
        strokeWidth={Math.max(wall.thickness, 0.14)}
        strokeLinecap="square"
      />
      {(wall.openings ?? []).map((op, i) => {
        const [x1, y1] = at(op.offset)
        const [x2, y2] = at(op.offset + op.width)
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={op.type === 'window' ? '#a9c9db' : '#ffffff'}
            strokeWidth={Math.max(wall.thickness, 0.14) + 0.02}
          />
        )
      })}
    </>
  )
}

/** План квартиры из конфига. Используется в миникарте и в карточках вариантов. */
export function PlanSvg({
  apartment,
  layout,
  padding = 0.4,
  activeRoom,
  onRoomClick,
  kitchenRuns,
  className,
  children,
}: PlanSvgProps) {
  const b = getBounds(apartment)
  return (
    <svg
      viewBox={`${b.minX - padding} ${b.minZ - padding} ${b.w + padding * 2} ${b.d + padding * 2}`}
      className={className}
      role={onRoomClick ? 'group' : 'img'}
      aria-label={`План: ${layout.title}`}
    >
      {layout.rooms.map((room) => (
        <polygon
          key={room.id}
          points={room.polygon.map((p) => p.join(',')).join(' ')}
          fill={activeRoom === room.id ? 'var(--color-accent-soft)' : '#ffffff'}
          className={onRoomClick ? 'cursor-pointer transition-colors hover:fill-accent-soft' : undefined}
          onClick={onRoomClick ? () => onRoomClick(room.id) : undefined}
        >
          {onRoomClick && <title>{room.title}</title>}
        </polygon>
      ))}
      {kitchenRuns?.map((run, i) => {
        const r = kitchenRunRect(run)
        return (
          <rect
            key={i}
            x={r.minX}
            y={r.minZ}
            width={r.maxX - r.minX}
            height={r.maxZ - r.minZ}
            fill="var(--color-accent)"
            pointerEvents="none"
          />
        )
      })}
      <g pointerEvents="none">
        {[...apartment.shell.walls, ...layout.walls].map((wall) => (
          <WallLines key={wall.id} wall={wall} />
        ))}
      </g>
      {children}
    </svg>
  )
}
