import { create } from 'zustand'
import { apartments, defaultApartmentId, getApartment, options, steps } from '../config'
import type { GroupId, Selection, StepId } from '../config/types'
import { useCameraStore } from './cameraStore'
import { log } from './logStore'

export type SelectionKey = keyof Selection
export type SitePage = 'home' | 'portfolio' | 'services' | 'studio' | 'contacts' | 'catalog' | 'configurator'

const HASH_PAGES = new Set<SitePage>(['home', 'portfolio', 'services', 'studio', 'contacts', 'catalog', 'configurator'])

/** На каком шаге меняется каждое поле выбора. */
const STEP_OF: Record<SelectionKey | 'package', StepId> = {
  layout: 'layout',
  package: 'package',
  floor: 'finish',
  walls: 'finish',
  doors: 'finish',
  kitchenLayout: 'kitchen',
  kitchenFronts: 'kitchen',
}

interface ConfigState {
  page: SitePage
  apartmentId: string
  selection: Selection
  packageId: string
  stepIndex: number
  /** самый дальний шаг, до которого дошёл пользователь */
  maxStep: number
  submitted: boolean
  consultOpen: boolean
  consultContext: string | null
  navigate: (page: SitePage) => void
  selectApartment: (apartmentId: string) => void
  openPreset: (apartmentId: string, layoutId?: string, packageId?: string) => void
  openCatalog: () => void
  openConsult: (context?: string) => void
  closeConsult: () => void
  select: (key: SelectionKey, optionId: string) => void
  selectPackage: (packageId: string) => void
  goToStep: (index: number, source: string) => void
  submit: () => void
}

const stepIndexOf = (id: StepId) => steps.findIndex((s) => s.id === id)

function parseHashPage(): SitePage | null {
  if (typeof location === 'undefined') return null
  const raw = location.hash.replace(/^#\/?/, '').trim() as SitePage
  return HASH_PAGES.has(raw) ? raw : null
}

function syncHash(page: SitePage) {
  if (typeof window === 'undefined') return
  const targetHash = page === 'home' ? '' : `#/${page}`
  if (window.location.hash !== targetHash) {
    const nextUrl = `${window.location.pathname}${window.location.search}${targetHash}`
    window.history.pushState(null, '', nextUrl)
  }
}

function initialBoot(): { page: SitePage; apartmentId: string } {
  if (typeof location !== 'undefined') {
    const param = new URLSearchParams(location.search).get('apartment')
    if (param && param in apartments) {
      return { page: 'configurator', apartmentId: param }
    }
    const hashPage = parseHashPage()
    if (hashPage) {
      return { page: hashPage, apartmentId: defaultApartmentId }
    }
  }
  return { page: 'home', apartmentId: defaultApartmentId }
}

function initialSelection(apartmentId = defaultApartmentId): { selection: Selection; packageId: string } {
  const apartment = getApartment(apartmentId)
  const pkg = options.packages[0]
  return {
    packageId: pkg.id,
    selection: {
      layout: apartment.layouts[0].id,
      floor: pkg.floor,
      walls: pkg.walls,
      doors: pkg.doors,
      kitchenLayout: options.groups.kitchenLayout.options[0].id,
      kitchenFronts: options.groups.kitchenFronts.options[0].id,
    },
  }
}

/** Предыдущее значение каждого поля — чтобы заметить возврат A → B → A. */
const previous: Partial<Record<SelectionKey | 'package', string>> = {}

function clearPrevious() {
  for (const key of Object.keys(previous) as (SelectionKey | 'package')[]) {
    delete previous[key]
  }
}

/**
 * Отмена выбора бывает двух видов:
 * revert  — вернулся к варианту, который стоял до последней смены;
 * revisit — поменял выбор на шаге, который уже прошёл.
 */
function logUndo(key: SelectionKey | 'package', from: string, to: string, state: ConfigState) {
  if (previous[key] === to) log('selection_undo', { group: key, kind: 'revert', from, to })
  if (stepIndexOf(STEP_OF[key]) < state.maxStep) {
    log('selection_undo', { group: key, kind: 'revisit', from, to })
  }
  previous[key] = from
}

const boot = initialBoot()

export const useConfigStore = create<ConfigState>((set, get) => ({
  page: boot.page,
  apartmentId: boot.apartmentId,
  ...initialSelection(boot.apartmentId),
  stepIndex: 0,
  maxStep: 0,
  submitted: false,
  consultOpen: false,
  consultContext: null,

  navigate: (page) => {
    log('page_navigate', { from: get().page, to: page })
    syncHash(page)
    set({ page })
  },

  selectApartment: (apartmentId) => {
    const resolvedId = getApartment(apartmentId).id
    clearPrevious()
    log('apartment_select', { apartmentId: resolvedId })
    syncHash('configurator')
    set({
      page: 'configurator',
      apartmentId: resolvedId,
      ...initialSelection(resolvedId),
      stepIndex: 0,
      maxStep: 0,
      submitted: false,
    })
    log('step_enter', { source: 'catalog' })
    useCameraStore.getState().resetForApartment()
  },

  openPreset: (apartmentId, layoutId, packageId) => {
    const apartment = getApartment(apartmentId)
    const base = initialSelection(apartment.id)
    const resolvedLayout =
      layoutId && apartment.layouts.some((l) => l.id === layoutId) ? layoutId : base.selection.layout
    const pkg = packageId ? options.packages.find((p) => p.id === packageId) : undefined
    clearPrevious()
    log('preset_open', { apartmentId: apartment.id, layoutId: resolvedLayout, packageId: pkg?.id ?? base.packageId })
    syncHash('configurator')
    set({
      page: 'configurator',
      apartmentId: apartment.id,
      packageId: pkg ? pkg.id : base.packageId,
      selection: {
        ...base.selection,
        layout: resolvedLayout,
        ...(pkg ? { floor: pkg.floor, walls: pkg.walls, doors: pkg.doors } : {}),
      },
      stepIndex: 0,
      maxStep: 0,
      submitted: false,
    })
    log('step_enter', { source: 'preset' })
    useCameraStore.getState().resetForApartment()
  },

  openCatalog: () => {
    log('catalog_open')
    syncHash('catalog')
    set({ page: 'catalog' })
  },

  openConsult: (context) => {
    log('consult_open', { context: context ?? null })
    set({ consultOpen: true, consultContext: context ?? null })
  },

  closeConsult: () => {
    set({ consultOpen: false })
  },

  select: (key, optionId) => {
    const state = get()
    const from = state.selection[key]
    if (from === optionId) return
    log('option_select', { group: key, from, to: optionId })
    logUndo(key, from, optionId, state)
    set({ selection: { ...state.selection, [key]: optionId }, submitted: false })
    const focus = key === 'layout' ? 'layout' : options.groups[key as GroupId].focus
    useCameraStore.getState().focus(focus)
  },

  selectPackage: (packageId) => {
    const state = get()
    const pkg = options.packages.find((p) => p.id === packageId)
    if (!pkg) return
    const unchanged =
      state.packageId === packageId &&
      state.selection.floor === pkg.floor &&
      state.selection.walls === pkg.walls &&
      state.selection.doors === pkg.doors
    if (unchanged) return
    log('package_select', { from: state.packageId, to: packageId })
    logUndo('package', state.packageId, packageId, state)
    set({
      packageId,
      selection: { ...state.selection, floor: pkg.floor, walls: pkg.walls, doors: pkg.doors },
      submitted: false,
    })
    useCameraStore.getState().focus('finish')
  },

  goToStep: (index, source) => {
    const state = get()
    if (index === state.stepIndex || index < 0 || index >= steps.length) return
    log('step_leave', { to: steps[index].id, source })
    set({ stepIndex: index, maxStep: Math.max(state.maxStep, index) })
    log('step_enter', { from: steps[state.stepIndex].id, source })
    const focus = steps[index].focusOnEnter
    if (focus) useCameraStore.getState().focus(focus)
  },

  submit: () => {
    log('submit', { selection: get().selection })
    set({ submitted: true })
  },
}))

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const next = parseHashPage() ?? 'home'
    if (useConfigStore.getState().page !== next) {
      useConfigStore.setState({ page: next })
    }
  })
}
