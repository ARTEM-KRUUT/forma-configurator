import { create } from 'zustand'
import { getApartment, options, steps } from '../config'
import { calcPrice } from '../lib/price'
import { useCameraStore } from './cameraStore'
import { useConfigStore } from './configStore'

/**
 * Лог взаимодействий для юзабилити-тестирования.
 * События копятся всегда, панель и кнопка «Скачать лог» видны только при ?debug=1.
 */

export interface LogEvent {
  /** миллисекунды от начала сессии */
  t: number
  type: string
  /** шаг и режим камеры в момент события */
  step: string
  mode: string
  [key: string]: unknown
}

interface LogState {
  enabled: boolean
  events: LogEvent[]
}

const sessionStart = performance.now()
const startedAt = new Date().toISOString()

export const useLogStore = create<LogState>(() => ({
  enabled:
    typeof location !== 'undefined' && new URLSearchParams(location.search).get('debug') === '1',
  events: [],
}))

export function now(): number {
  return Math.round(performance.now() - sessionStart)
}

export function log(type: string, data: Record<string, unknown> = {}) {
  const event: LogEvent = {
    t: now(),
    type,
    step: steps[useConfigStore.getState().stepIndex].id,
    mode: useCameraStore.getState().mode,
    ...data,
  }
  useLogStore.setState((s) => ({ events: [...s.events, event] }))
}

type Counter = Record<string, number>
const bump = (counter: Counter, key: string, by = 1) => {
  counter[key] = (counter[key] ?? 0) + by
}

export function buildSummary(events: LogEvent[]) {
  const end = now()
  const stepTimeMs: Counter = {}
  const stepVisits: Counter = {}
  const modeSwitches = { total: 0, bySource: {} as Counter, byTarget: {} as Counter }
  const gestures = {
    total: { rotate: 0, zoom: 0, pan: 0 } as Counter,
    byMode: {} as Record<string, Counter>,
    byStep: {} as Record<string, Counter>,
  }
  const undo = { total: 0, revert: 0, revisit: 0, byGroup: {} as Counter }
  let resetView = 0
  let selectionChanges = 0
  let roomTransitions = 0
  let helpOpened = 0
  let submitted = false

  let currentStep: string | null = null
  let enteredAt = 0
  const closeStep = (t: number) => {
    if (currentStep !== null) bump(stepTimeMs, currentStep, t - enteredAt)
  }

  for (const e of events) {
    switch (e.type) {
      case 'step_enter':
        closeStep(e.t)
        currentStep = e.step
        enteredAt = e.t
        bump(stepVisits, e.step)
        break
      case 'camera_mode':
        modeSwitches.total++
        bump(modeSwitches.bySource, String(e.source))
        bump(modeSwitches.byTarget, String(e.to))
        break
      case 'camera_gesture': {
        const kind = String(e.kind)
        bump(gestures.total, kind)
        bump((gestures.byMode[e.mode] ??= {}), kind)
        bump((gestures.byStep[e.step] ??= {}), kind)
        break
      }
      case 'reset_view':
        resetView++
        break
      case 'option_select':
      case 'package_select':
        selectionChanges++
        break
      case 'selection_undo':
        undo.total++
        if (e.kind === 'revert') undo.revert++
        else undo.revisit++
        bump(undo.byGroup, String(e.group))
        break
      case 'room_change':
      case 'room_move':
        roomTransitions++
        break
      case 'help_open':
        helpOpened++
        break
      case 'submit':
        submitted = true
        break
    }
  }
  closeStep(end)

  return {
    durationMs: end,
    stepTimeMs,
    stepVisits,
    cameraModeSwitches: modeSwitches,
    resetViewCount: resetView,
    gestures,
    selectionChanges,
    undo,
    roomTransitions,
    helpOpened,
    submitted,
  }
}

export function buildReport() {
  const { events } = useLogStore.getState()
  const config = useConfigStore.getState()
  const apartment = getApartment(config.apartmentId)
  return {
    meta: {
      startedAt,
      exportedAt: new Date().toISOString(),
      apartmentId: config.apartmentId,
      userAgent: navigator.userAgent,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      touch: matchMedia('(pointer: coarse)').matches,
    },
    summary: {
      ...buildSummary(events),
      finalSelection: config.selection,
      finalPackage: config.packageId,
      finalPrice: calcPrice(apartment, options, config.selection).total,
    },
    events,
  }
}

export function downloadLog() {
  const blob = new Blob([JSON.stringify(buildReport(), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `configurator-log-${startedAt.replace(/[:.]/g, '-')}.json`
  a.click()
  URL.revokeObjectURL(url)
}
