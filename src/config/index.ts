import studio30 from './apartments/studio-30.json'
import threeRoom82 from './apartments/three-room-82.json'
import twoRoom55 from './apartments/two-room-55.json'
import optionsJson from './options.json'
import stepsJson from './steps.json'
import type { ApartmentDef, LayoutDef, OptionsConfig, StepDef } from './types'

/** Чтобы добавить квартиру: положите JSON в apartments/ и зарегистрируйте его здесь. */
export const apartments: Record<string, ApartmentDef> = {
  [studio30.id]: studio30 as unknown as ApartmentDef,
  [twoRoom55.id]: twoRoom55 as unknown as ApartmentDef,
  [threeRoom82.id]: threeRoom82 as unknown as ApartmentDef,
}

export const apartmentList: ApartmentDef[] = [
  studio30 as unknown as ApartmentDef,
  twoRoom55 as unknown as ApartmentDef,
  threeRoom82 as unknown as ApartmentDef,
]

export const defaultApartmentId = twoRoom55.id
export const options = optionsJson as unknown as OptionsConfig
export const steps = stepsJson as unknown as StepDef[]

export function getApartment(id: string): ApartmentDef {
  return apartments[id] ?? apartments[defaultApartmentId]
}

export function getLayout(apartment: ApartmentDef, layoutId: string): LayoutDef {
  return apartment.layouts.find((l) => l.id === layoutId) ?? apartment.layouts[0]
}
