import type { ComponentType, SVGProps } from 'react'
import { getApartment, getLayout } from '../config'
import type { CameraMode } from '../scene/cameraApi'
import { useCameraStore } from '../store/cameraStore'
import { useConfigStore } from '../store/configStore'
import { useUiStore } from '../store/uiStore'
import { HelpIcon, InsideIcon, OverviewIcon, PlanIcon, ResetIcon } from './icons'

const MODES: { id: CameraMode; label: string; hint: string; icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: 'plan', label: 'План', hint: 'Вид сверху', icon: PlanIcon },
  { id: 'overview', label: 'Обзор', hint: 'Квартира целиком, можно вращать', icon: OverviewIcon },
  { id: 'inside', label: 'Внутри', hint: 'Вид из комнаты на уровне глаз', icon: InsideIcon },
]

/** Переключатель режимов камеры. Всегда виден, текущий режим выделен. */
export function CameraModeSwitch({ stretch }: { stretch?: boolean }) {
  const mode = useCameraStore((s) => s.mode)
  const setMode = useCameraStore((s) => s.setMode)
  return (
    <div
      role="radiogroup"
      aria-label="Режим камеры"
      className="pointer-events-auto flex rounded-xl border border-white/80 bg-white/85 p-1 shadow-[0_8px_24px_rgba(13,27,42,0.08)] backdrop-blur-md"
    >
      {MODES.map(({ id, label, hint, icon: IconComponent }) => {
        const active = mode === id
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            title={hint}
            onClick={() => setMode(id, 'button')}
            className={`flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors lg:px-3.5 ${
              stretch ? 'flex-1' : ''
            } ${active ? 'bg-navy text-white' : 'text-ink hover:bg-surface/80'}`}
          >
            <IconComponent />
            {label}
          </button>
        )
      })}
    </div>
  )
}

export function ResetViewButton() {
  const resetView = useCameraStore((s) => s.resetView)
  return (
    <button
      type="button"
      onClick={resetView}
      aria-label="Вернуть вид"
      title="Вернуть камеру в исходное положение"
      className="pointer-events-auto flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-white/80 bg-white/85 px-3 text-sm font-medium text-ink shadow-[0_8px_24px_rgba(13,27,42,0.08)] backdrop-blur-md transition-colors hover:border-accent hover:text-accent"
    >
      <ResetIcon />
      <span className="hidden xl:inline">Вернуть вид</span>
    </button>
  )
}

export function HelpButton() {
  const openHelp = useUiStore((s) => s.openHelp)
  return (
    <button
      type="button"
      onClick={openHelp}
      aria-label="Как управлять"
      title="Как управлять"
      className="pointer-events-auto flex size-11 cursor-pointer items-center justify-center rounded-lg border border-white/80 bg-white/85 text-ink shadow-[0_8px_24px_rgba(13,27,42,0.08)] backdrop-blur-md transition-colors hover:border-accent hover:text-accent"
    >
      <HelpIcon />
    </button>
  )
}

/** Список комнат в режиме «Внутри»: переход по названию. */
export function RoomList() {
  const mode = useCameraStore((s) => s.mode)
  const roomId = useCameraStore((s) => s.roomId)
  const goToRoom = useCameraStore((s) => s.goToRoom)
  const apartmentId = useConfigStore((s) => s.apartmentId)
  const layoutId = useConfigStore((s) => s.selection.layout)
  if (mode !== 'inside') return null
  const layout = getLayout(getApartment(apartmentId), layoutId)

  return (
    <div
      aria-label="Комнаты"
      className="pointer-events-auto flex max-w-full gap-1.5 overflow-x-auto rounded-xl border border-white/80 bg-white/85 p-1 shadow-[0_8px_24px_rgba(13,27,42,0.08)] backdrop-blur-md"
    >
      {layout.rooms.map((room) => {
        const active = room.id === roomId
        return (
          <button
            key={room.id}
            type="button"
            aria-pressed={active}
            onClick={() => goToRoom(room.id, 'list')}
            className={`h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-3 text-[13px] font-medium transition-colors ${
              active ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-surface/80'
            }`}
          >
            {room.title}
          </button>
        )
      })}
    </div>
  )
}

/** Короткое сообщение, когда режим камеры сменился автоматически. */
export function Notice() {
  const notice = useCameraStore((s) => s.notice)
  return (
    <div aria-live="polite" className="pointer-events-none flex justify-center">
      {notice && (
        <div className="rounded-lg bg-navy px-3 py-2 text-center text-[13px] text-white shadow-sm">{notice}</div>
      )}
    </div>
  )
}
