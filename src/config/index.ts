import studio30 from './apartments/studio-30.json'
import threeRoom82 from './apartments/three-room-82.json'
import twoRoom55 from './apartments/two-room-55.json'
import optionsJson from './options.json'
import stepsJson from './steps.json'
import type { ApartmentDef, LayoutDef, OptionsConfig, StepDef } from './types'

const STORAGE_KEY = 'forma.customApartments.v1'

const builtinApartments: Record<string, ApartmentDef> = {
  [studio30.id]: { ...(studio30 as unknown as ApartmentDef), source: 'builtin' },
  [twoRoom55.id]: { ...(twoRoom55 as unknown as ApartmentDef), source: 'builtin' },
  [threeRoom82.id]: { ...(threeRoom82 as unknown as ApartmentDef), source: 'builtin' },
}

/** Встроенные квартиры (для главной витрины и базовых тестов). */
export const apartmentList: ApartmentDef[] = [
  builtinApartments[studio30.id],
  builtinApartments[twoRoom55.id],
  builtinApartments[threeRoom82.id],
]

/** Чтобы добавить встроенную квартиру: положите JSON в apartments/ и зарегистрируйте его здесь. */
export const apartments: Record<string, ApartmentDef> = { ...builtinApartments }

const customApartmentsMap = new Map<string, ApartmentDef>()

function loadStoredCustomApartments(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return
    for (const item of parsed) {
      if (item && typeof item.id === 'string' && item.shell?.walls && Array.isArray(item.layouts) && item.layouts.length > 0) {
        customApartmentsMap.set(item.id, item as ApartmentDef)
        apartments[item.id] = item as ApartmentDef
      }
    }
  } catch {
    // Ignore storage read errors in restricted contexts or Node tests
  }
}

function saveStoredCustomApartments(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...customApartmentsMap.values()]))
  } catch {
    // Ignore quota or storage unavailability
  }
}

loadStoredCustomApartments()

export const defaultApartmentId = twoRoom55.id
export const options = optionsJson as unknown as OptionsConfig
export const steps = stepsJson as unknown as StepDef[]

export function getCustomApartments(): ApartmentDef[] {
  return [...customApartmentsMap.values()]
}

export function getAllApartments(): ApartmentDef[] {
  return [...apartmentList, ...customApartmentsMap.values()]
}

export function isCustomApartment(id: string): boolean {
  return customApartmentsMap.has(id)
}

export function hasApartment(id: string): boolean {
  return id in builtinApartments || customApartmentsMap.has(id)
}

export function registerCustomApartment(apt: ApartmentDef): void {
  customApartmentsMap.set(apt.id, apt)
  apartments[apt.id] = apt
  saveStoredCustomApartments()
}

export function unregisterCustomApartment(id: string): void {
  customApartmentsMap.delete(id)
  if (id in builtinApartments) {
    apartments[id] = builtinApartments[id]
  } else {
    delete apartments[id]
  }
  saveStoredCustomApartments()
}

export function getApartment(id: string): ApartmentDef {
  return customApartmentsMap.get(id) ?? builtinApartments[id] ?? apartments[id] ?? builtinApartments[defaultApartmentId]
}

export function getLayout(apartment: ApartmentDef, layoutId: string): LayoutDef {
  return apartment.layouts.find((l) => l.id === layoutId) ?? apartment.layouts[0]
}
