import type { CameraMode } from '../scene/cameraApi'
import { useCameraStore } from '../store/cameraStore'
import { useUiStore } from '../store/uiStore'
import { CloseIcon } from './icons'

const MOUSE: Record<CameraMode, string> = {
  plan: 'Тяните мышью, чтобы сдвинуть план. Колесо меняет масштаб.',
  overview: 'Тяните левой кнопкой, чтобы повернуть квартиру. Колесо меняет масштаб, правая кнопка сдвигает.',
  inside: 'Тяните мышью, чтобы осмотреться. Нажмите на пол или на название комнаты, чтобы перейти.',
}

const TOUCH: Record<CameraMode, string> = {
  plan: 'Ведите одним пальцем, чтобы сдвинуть план. Двумя пальцами меняйте масштаб.',
  overview: 'Одним пальцем поворачивайте квартиру. Двумя пальцами меняйте масштаб и сдвигайте.',
  inside: 'Ведите пальцем, чтобы осмотреться. Коснитесь пола или названия комнаты, чтобы перейти.',
}

const TITLES: Record<CameraMode, string> = { plan: 'План', overview: 'Обзор', inside: 'Внутри' }
const ORDER: CameraMode[] = ['plan', 'overview', 'inside']

/**
 * Подсказка по управлению. Показывается при первом запуске, не перекрывает сцену
 * и не блокирует её: квартиру можно вращать, пока подсказка открыта.
 * Открыть снова — кнопка «?».
 */
export function HelpOverlay({ mobile }: { mobile: boolean }) {
  const open = useUiStore((s) => s.helpOpen)
  const close = useUiStore((s) => s.closeHelp)
  const mode = useCameraStore((s) => s.mode)
  if (!open) return null

  const touch = window.matchMedia('(pointer: coarse)').matches
  const texts = touch ? TOUCH : MOUSE
  // на телефоне сцена маленькая: показываем подсказку только для текущего режима
  const modes = mobile ? [mode] : ORDER

  return (
    <div
      role="dialog"
      aria-label="Как управлять"
      className="pointer-events-auto absolute inset-x-2 bottom-2 z-10 mx-auto max-w-[460px] rounded-xl border border-white/80 bg-white/85 p-3 shadow-[0_8px_24px_rgba(13,27,42,0.08)] backdrop-blur-md md:bottom-4 md:left-auto md:right-4 md:mx-0 md:w-[380px] md:p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-[15px] font-semibold">Как управлять</h2>
        <button
          type="button"
          onClick={close}
          aria-label="Закрыть подсказку"
          className="-mr-2 -mt-2 flex size-11 cursor-pointer items-center justify-center rounded-lg text-muted hover:text-ink"
        >
          <CloseIcon />
        </button>
      </div>
      <dl className="-mt-1 space-y-1.5 text-[13px] leading-snug">
        {modes.map((m) => (
          <div key={m} className={`flex gap-2 rounded-lg px-2 py-1 ${m === mode ? 'bg-accent-soft' : ''}`}>
            <dt className={`w-14 shrink-0 font-semibold ${m === mode ? 'text-accent' : 'text-ink'}`}>{TITLES[m]}</dt>
            <dd className="text-ink">{texts[m]}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-[12px] leading-snug text-muted">
          Потерялись? «Вернуть вид» ставит камеру на место.
        </p>
        <button
          type="button"
          onClick={close}
          className="h-10 shrink-0 cursor-pointer rounded-lg bg-navy px-4 text-[14px] font-medium text-white transition-colors hover:bg-navy-light"
        >
          Понятно
        </button>
      </div>
    </div>
  )
}
