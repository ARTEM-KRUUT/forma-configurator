import type { ApartmentDef, GroupId, OptionsConfig, PackageDef, Selection, StepId } from '../config/types'

export interface PriceLine {
  key: 'base' | 'layout' | GroupId
  label: string
  value: string
  price: number
  /** шаг, на котором это меняется */
  step: StepId | null
}

export interface PriceResult {
  total: number
  /** сумма доплат без базовой цены */
  extras: number
  lines: PriceLine[]
}

const GROUP_ORDER: { id: GroupId; label: string; step: StepId }[] = [
  { id: 'floor', label: 'Пол', step: 'finish' },
  { id: 'walls', label: 'Стены', step: 'finish' },
  { id: 'doors', label: 'Двери', step: 'finish' },
  { id: 'kitchenLayout', label: 'Кухня: расстановка', step: 'kitchen' },
  { id: 'kitchenFronts', label: 'Кухня: фасады', step: 'kitchen' },
]

export function calcPrice(
  apartment: ApartmentDef,
  options: OptionsConfig,
  selection: Selection,
): PriceResult {
  const lines: PriceLine[] = [
    {
      key: 'base',
      label: 'Проект и ремонт под ключ',
      value: `${apartment.title}, ${formatArea(apartment.area)}`,
      price: apartment.basePrice,
      step: null,
    },
  ]

  const layout = apartment.layouts.find((l) => l.id === selection.layout)
  if (layout) {
    lines.push({ key: 'layout', label: 'Планировка', value: layout.title, price: layout.price, step: 'layout' })
  }

  for (const group of GROUP_ORDER) {
    const option = options.groups[group.id].options.find((o) => o.id === selection[group.id])
    if (option) {
      lines.push({ key: group.id, label: group.label, value: option.title, price: option.price, step: group.step })
    }
  }

  const total = lines.reduce((sum, line) => sum + line.price, 0)
  return { total, extras: total - apartment.basePrice, lines }
}

/** Цена пакета — сумма доплат за его пол, стены и двери. */
export function packagePrice(options: OptionsConfig, pkg: PackageDef): number {
  const price = (group: GroupId, id: string) =>
    options.groups[group].options.find((o) => o.id === id)?.price ?? 0
  return price('floor', pkg.floor) + price('walls', pkg.walls) + price('doors', pkg.doors)
}

export function isPackageModified(pkg: PackageDef | undefined, selection: Selection): boolean {
  if (!pkg) return false
  return pkg.floor !== selection.floor || pkg.walls !== selection.walls || pkg.doors !== selection.doors
}

const rub = new Intl.NumberFormat('ru-RU')

export function formatPrice(value: number): string {
  return `${rub.format(value)} ₽`
}

export function formatSurcharge(value: number): string {
  return value === 0 ? 'Включено' : `+${rub.format(value)} ₽`
}

export function formatArea(value: number): string {
  return `${value.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м²`
}
