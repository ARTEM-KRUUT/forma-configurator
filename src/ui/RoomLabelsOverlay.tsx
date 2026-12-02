import { getApartment, getLayout } from '../config'
import { polygonArea } from '../lib/geometry'
import { formatArea } from '../lib/price'
import { labelElements } from '../scene/RoomLabels'
import { useCameraStore } from '../store/cameraStore'
import { useConfigStore } from '../store/configStore'

/** Подписи комнат в режимах «План» и «Обзор». Нажатие переносит внутрь комнаты. */
export function RoomLabelsOverlay() {
  const mode = useCameraStore((s) => s.mode)
  const apartmentId = useConfigStore((s) => s.apartmentId)
  const layoutId = useConfigStore((s) => s.selection.layout)
  const layout = getLayout(getApartment(apartmentId), layoutId)

  if (mode === 'inside') return null

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {layout.rooms.map((room) => (
        <button
          key={`${apartmentId}:${layout.id}:${room.id}`}
          ref={(el) => {
            if (el) labelElements.set(room.id, el)
            else labelElements.delete(room.id)
          }}
          type="button"
          onClick={() => useCameraStore.getState().goToRoom(room.id, 'label')}
          title={`Войти: ${room.title}`}
          style={{ opacity: 0 }}
          className="pointer-events-auto absolute left-0 top-0 flex min-h-9 cursor-pointer flex-col items-center whitespace-nowrap rounded-lg border border-line bg-white/95 px-2.5 py-1 text-ink shadow-sm transition-colors hover:border-accent hover:text-accent"
        >
          <span className="text-[13px] font-medium leading-tight">{room.title}</span>
          <span className="hidden text-[11px] leading-tight text-muted md:block">
            {formatArea(Math.abs(polygonArea(room.polygon)))}
          </span>
        </button>
      ))}
    </div>
  )
}
