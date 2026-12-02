import { describe, expect, it } from 'vitest'
import { apartmentList, getApartment, defaultApartmentId, options } from '../../config'
import type { Selection } from '../../config/types'
import { calcPrice, isPackageModified, packagePrice } from '../price'

const apartment = getApartment(defaultApartmentId)
const base: Selection = {
  layout: 'open',
  floor: 'oak-light',
  walls: 'white',
  doors: 'white',
  kitchenLayout: 'linear',
  kitchenFronts: 'white',
}

describe('calcPrice', () => {
  it('базовая комплектация стоит как квартира', () => {
    const price = calcPrice(apartment, options, base)
    expect(price.total).toBe(apartment.basePrice)
    expect(price.extras).toBe(0)
  })

  it('складывает доплаты за все выбранные опции', () => {
    const price = calcPrice(apartment, options, {
      layout: 'isolated',
      floor: 'oak-warm',
      walls: 'sage',
      doors: 'walnut',
      kitchenLayout: 'corner',
      kitchenFronts: 'olive',
    })
    expect(price.extras).toBe(120000 + 85000 + 15000 + 48000 + 85000 + 30000)
    expect(price.lines.reduce((sum, l) => sum + l.price, 0)).toBe(price.total)
  })

  it('цена пакета равна сумме его материалов', () => {
    const dark = options.packages.find((p) => p.id === 'dark')!
    expect(packagePrice(options, dark)).toBe(140000 + 25000 + 48000)
  })

  it('замечает отход от пакета', () => {
    const light = options.packages.find((p) => p.id === 'light')!
    expect(isPackageModified(light, base)).toBe(false)
    expect(isPackageModified(light, { ...base, walls: 'sage' })).toBe(true)
  })
})

describe('конфиг', () => {
  it('пакеты и расстановки кухни ссылаются на существующие опции', () => {
    const has = (group: keyof typeof options.groups, id: string) =>
      options.groups[group].options.some((o) => o.id === id)
    for (const pkg of options.packages) {
      expect(has('floor', pkg.floor)).toBe(true)
      expect(has('walls', pkg.walls)).toBe(true)
      expect(has('doors', pkg.doors)).toBe(true)
    }
    for (const apt of apartmentList) {
      for (const layout of apt.layouts) {
        for (const option of options.groups.kitchenLayout.options) {
          expect(layout.kitchen[option.id], `${apt.id}/${layout.id}/${option.id}`).toBeDefined()
        }
      }
    }
  })
})
