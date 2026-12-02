import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { getApartment, steps } from '../config'
import { formatArea } from '../lib/price'
import { useConfigStore } from '../store/configStore'
import { useUiStore, type SheetSnap } from '../store/uiStore'
import { PanelFooter, StepBody, StepProgress } from './Panel'

const ORDER: SheetSnap[] = ['collapsed', 'half', 'full']

function useViewportHeight(): number {
  const [height, setHeight] = useState(() => window.innerHeight)
  useEffect(() => {
    const update = () => setHeight(window.innerHeight)
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return height
}

/**
 * Нижний лист на телефоне. Три положения: свёрнут (цена и «Далее»),
 * наполовину (сцена остаётся видна) и на весь экран.
 * Тянется за ручку; короткое касание ручки переключает положение.
 */
export function BottomSheet() {
  const snap = useUiStore((s) => s.sheet)
  const setSheet = useUiStore((s) => s.setSheet)
  const apartmentId = useConfigStore((s) => s.apartmentId)
  const stepIndex = useConfigStore((s) => s.stepIndex)
  const apartment = getApartment(apartmentId)
  const vh = useViewportHeight()
  const [dragHeight, setDragHeight] = useState<number | null>(null)
  const drag = useRef<{ y: number; height: number; moved: boolean } | null>(null)

  const heights: Record<SheetSnap, number> = {
    collapsed: 104,
    half: Math.round(vh * 0.5),
    full: Math.round(vh * 0.92),
  }
  const height = dragHeight ?? heights[snap]
  // сцена занимает место над листом; на весь экран лист выезжает поверх неё
  const reserved = Math.min(heights[snap], heights.half)

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, height: heights[snap], moved: false }
  }
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d) return
    const delta = d.y - e.clientY
    if (Math.abs(delta) > 6) d.moved = true
    if (d.moved) {
      setDragHeight(Math.min(heights.full, Math.max(heights.collapsed, d.height + delta)))
    }
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved) {
      // касание без движения: свёрнут → наполовину → весь экран → наполовину
      setSheet(snap === 'half' ? 'full' : 'half')
    } else if (dragHeight !== null) {
      const nearest = ORDER.reduce((best, s) =>
        Math.abs(heights[s] - dragHeight) < Math.abs(heights[best] - dragHeight) ? s : best,
      )
      setSheet(nearest)
    }
    setDragHeight(null)
  }

  const collapsed = snap === 'collapsed' && dragHeight === null

  return (
    <div className="relative shrink-0" style={{ height: reserved }}>
      <section
        aria-label="Настройка квартиры"
        className={`absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-2xl border-t border-line bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.08)] ${
          dragHeight === null ? 'transition-[height] duration-200' : ''
        }`}
        style={{ height }}
      >
        <button
          type="button"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          aria-label={collapsed ? 'Развернуть панель настройки' : 'Изменить размер панели'}
          className="flex h-9 w-full shrink-0 cursor-grab touch-none flex-col items-center justify-center gap-1"
        >
          <span className="h-1 w-10 rounded-full bg-line" aria-hidden="true" />
          {collapsed && (
            <span className="text-[12px] leading-none text-muted">
              Шаг {stepIndex + 1} из {steps.length}: {steps[stepIndex].short.toLowerCase()}
            </span>
          )}
        </button>

        {!collapsed && (
          <>
            <div className="flex shrink-0 items-center justify-between gap-2 px-3 pb-1">
              <span className="truncate text-[12px] text-muted">
                {apartment.code ? `${apartment.code} · ` : ''}
                {apartment.title}, {formatArea(apartment.area)}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => useConfigStore.getState().openCatalog()}
                  className="cursor-pointer rounded-md px-2 py-1 text-[12px] font-medium text-accent hover:bg-accent-soft"
                >
                  Все квартиры
                </button>
                <button
                  type="button"
                  onClick={() => useConfigStore.getState().navigate('home')}
                  className="cursor-pointer rounded-md px-2 py-1 text-[12px] font-medium text-muted hover:bg-surface hover:text-ink"
                >
                  Сайт
                </button>
              </div>
            </div>
            <div className="shrink-0 px-2 pb-1">
              <StepProgress />
            </div>
            <StepBody />
          </>
        )}
        {collapsed && <div className="flex-1" />}
        <PanelFooter defaultOpen={false} compact />
      </section>
    </div>
  )
}
