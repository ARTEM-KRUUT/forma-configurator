import { getApartment, getLayout } from '../config'
import { getBounds } from '../lib/geometry'
import { useCameraStore } from '../store/cameraStore'
import { useConfigStore } from '../store/configStore'
import { PlanSvg } from './PlanSvg'

const PADDING = 1.3
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Сектор обзора: треугольник от точки в сторону взгляда. */
function cone(x: number, z: number, dx: number, dz: number, length: number): string {
  const spread = 0.5
  const cos = Math.cos(spread)
  const sin = Math.sin(spread)
  const ax = x + (dx * cos - dz * sin) * length
  const az = z + (dx * sin + dz * cos) * length
  const bx = x + (dx * cos + dz * sin) * length
  const bz = z + (-dx * sin + dz * cos) * length
  return `M${x},${z} L${ax},${az} L${bx},${bz} Z`
}

/** Миникарта: где находится пользователь и куда смотрит. Нажатие на комнату переносит в неё. */
export function Minimap() {
  const apartmentId = useConfigStore((s) => s.apartmentId)
  const layoutId = useConfigStore((s) => s.selection.layout)
  const mode = useCameraStore((s) => s.mode)
  const roomId = useCameraStore((s) => s.roomId)
  const pose = useCameraStore((s) => s.pose)
  const goToRoom = useCameraStore((s) => s.goToRoom)

  const apartment = getApartment(apartmentId)
  const layout = getLayout(apartment, layoutId)
  const b = getBounds(apartment)
  const room = layout.rooms.find((r) => r.id === roomId)

  let marker = null
  if (pose && mode !== 'plan') {
    // в «Обзоре» камера далеко за стенами — прижимаем отметку к краю карты
    const edge = PADDING - 0.45
    const x = clamp(pose.x, b.minX - edge, b.maxX + edge)
    const z = clamp(pose.z, b.minZ - edge, b.maxZ + edge)
    let dx = pose.dx
    let dz = pose.dz
    if (mode === 'overview') {
      const len = Math.hypot(pose.tx - x, pose.tz - z) || 1
      dx = (pose.tx - x) / len
      dz = (pose.tz - z) / len
    }
    marker = (
      <g pointerEvents="none">
        {(dx !== 0 || dz !== 0) && (
          <path d={cone(x, z, dx, dz, mode === 'inside' ? 1.7 : 1.3)} fill="var(--color-accent)" opacity="0.28" />
        )}
        <circle cx={x} cy={z} r="0.34" fill="var(--color-accent)" stroke="#ffffff" strokeWidth="0.12" />
      </g>
    )
  }

  return (
    <div className="pointer-events-auto w-[132px] rounded-xl border border-white/80 bg-white/85 p-1.5 shadow-[0_8px_24px_rgba(13,27,42,0.08)] backdrop-blur-md md:w-[176px] md:p-2">
      <PlanSvg
        apartment={apartment}
        layout={layout}
        padding={PADDING}
        activeRoom={mode === 'inside' ? roomId : null}
        onRoomClick={(id) => goToRoom(id, 'minimap')}
        className="block w-full rounded-md bg-surface"
      >
        {marker}
      </PlanSvg>
      <p className="mt-1 hidden text-center text-[11px] leading-tight text-muted md:block">
        {mode === 'inside' && room ? `Вы здесь: ${room.title}` : 'Нажмите на комнату, чтобы войти'}
      </p>
    </div>
  )
}
