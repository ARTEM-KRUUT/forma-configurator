import { useEffect, useState } from 'react'
import { steps } from '../config'
import { buildSummary, downloadLog, useLogStore } from '../store/logStore'

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return m > 0 ? `${m} мин ${s} с` : `${s} с`
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}

/**
 * Панель исследователя. Видна только при ?debug=1.
 * Показывает счётчики текущей сессии и отдаёт полный лог в JSON.
 */
export function DebugPanel() {
  const enabled = useLogStore((s) => s.enabled)
  const events = useLogStore((s) => s.events)
  const [open, setOpen] = useState(() => window.innerWidth >= 768)
  const [, tick] = useState(0)

  // время на шаге идёт, даже когда событий нет
  useEffect(() => {
    if (!enabled || !open) return
    const timer = window.setInterval(() => tick((n) => n + 1), 1000)
    return () => window.clearInterval(timer)
  }, [enabled, open])

  if (!enabled) return null
  const summary = buildSummary(events)

  return (
    <div className="pointer-events-auto w-[232px] rounded-xl border border-line bg-white/95 text-[12px] shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-9 w-full cursor-pointer items-center justify-between px-3 font-semibold"
      >
        <span>Лог исследования</span>
        <span className="font-normal text-muted">{events.length} событий</span>
      </button>

      {open && (
        <div className="border-t border-line px-3 pb-3 pt-2">
          <dl className="space-y-0.5">
            <Row label="Смен режима камеры" value={summary.cameraModeSwitches.total} />
            <Row label="«Вернуть вид»" value={summary.resetViewCount} />
            <Row label="Вращений" value={summary.gestures.total.rotate ?? 0} />
            <Row label="Зумов" value={summary.gestures.total.zoom ?? 0} />
            <Row label="Сдвигов" value={summary.gestures.total.pan ?? 0} />
            <Row label="Изменений выбора" value={summary.selectionChanges} />
            <Row label="Отмен выбора" value={summary.undo.total} />
            <Row label="Переходов по комнатам" value={summary.roomTransitions} />
          </dl>
          <p className="mb-0.5 mt-2 font-semibold">Время на шагах</p>
          <dl className="space-y-0.5">
            {steps.map((step) => (
              <Row key={step.id} label={step.short} value={formatDuration(summary.stepTimeMs[step.id] ?? 0)} />
            ))}
          </dl>
        </div>
      )}

      <div className="border-t border-line p-2">
        <button
          type="button"
          onClick={downloadLog}
          className="h-9 w-full cursor-pointer rounded-lg border border-accent text-[13px] font-semibold text-accent hover:bg-accent-soft"
        >
          Скачать лог
        </button>
      </div>
    </div>
  )
}
