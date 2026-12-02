import { getApartment, getLayout, options } from '../config'
import type { GroupId } from '../config/types'
import { polygonArea } from '../lib/geometry'
import { calcPrice, formatArea, formatPrice, formatSurcharge } from '../lib/price'
import { useConfigStore } from '../store/configStore'
import { Swatch } from './OptionCard'
import { PlanSvg } from './PlanSvg'
import { BrandMark } from './icons'

/** Печатная спецификация выбранной комплектации (видима только при печати / сохранении в PDF). */
export function PrintSheet() {
  const apartmentId = useConfigStore((s) => s.apartmentId)
  const selection = useConfigStore((s) => s.selection)
  const apartment = getApartment(apartmentId)
  const layout = getLayout(apartment, selection.layout)
  const kitchenRuns = layout.kitchen[selection.kitchenLayout]?.runs
  const price = calcPrice(apartment, options, selection)

  const findOption = (group: GroupId, id: string) => options.groups[group].options.find((o) => o.id === id)
  const floorOpt = findOption('floor', selection.floor)
  const wallsOpt = findOption('walls', selection.walls)
  const doorsOpt = findOption('doors', selection.doors)
  const kitchenLayoutOpt = findOption('kitchenLayout', selection.kitchenLayout)
  const kitchenFrontsOpt = findOption('kitchenFronts', selection.kitchenFronts)

  const dateStr = new Date().toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const finishes = [
    { label: 'Пол', option: floorOpt },
    { label: 'Стены', option: wallsOpt },
    { label: 'Двери', option: doorsOpt },
    { label: 'Кухня: фасады', option: kitchenFrontsOpt },
  ]

  return (
    <section className="print-only hidden bg-white text-ink [print-color-adjust:exact]">
      <header className="flex items-start justify-between border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <BrandMark width="24" height="24" className="text-navy" />
          <div>
            <h1 className="text-lg font-semibold leading-tight text-ink">
              Архитектурное бюро FORMA. Смета ремонта квартиры под ключ
            </h1>
            <p className="mt-0.5 text-[13px] text-muted">
              {apartment.code ? `${apartment.code} · ` : ''}
              {apartment.title}, {formatArea(apartment.area)} · Планировка: {layout.title}
              {apartment.floorInfo ? ` · ${apartment.floorInfo}` : ''}
            </p>
          </div>
        </div>
        <div className="text-right text-[12px] text-muted">
          <div>Дата расчёта</div>
          <div className="font-medium text-ink">{dateStr}</div>
        </div>
      </header>

      <div className="mt-5 grid grid-cols-2 gap-6">
        <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-[#f8f8f6] p-4">
          <PlanSvg
            apartment={apartment}
            layout={layout}
            kitchenRuns={kitchenRuns}
            padding={0.45}
            className="max-h-56 w-full"
          />
          <div className="mt-2 text-[11px] text-muted">Схема планировки и расстановки кухни</div>
        </div>

        <div>
          <h2 className="text-[13px] font-semibold text-muted">Экспликация помещений</h2>
          <table className="mt-2 w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[12px] text-muted">
                <th className="py-1.5 font-medium">Помещение</th>
                <th className="py-1.5 text-right font-medium">Площадь</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {layout.rooms.map((room) => (
                <tr key={room.id}>
                  <td className="py-1.5 text-ink">{room.title}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink">
                    {formatArea(Math.abs(polygonArea(room.polygon)))}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-ink/30 font-semibold">
                <td className="py-2 text-ink">Общая площадь квартиры</td>
                <td className="py-2 text-right tabular-nums text-ink">{formatArea(apartment.area)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="mt-5">
        <h2 className="text-[13px] font-semibold text-muted">Выбранная отделка и кухня</h2>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {finishes.map(
            ({ label, option }) =>
              option && (
                <div key={label} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2">
                  <Swatch color={option.color} texture={option.texture} className="size-9 rounded-md" />
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted">{label}</div>
                    <div className="truncate text-[13px] font-medium text-ink">{option.title}</div>
                  </div>
                </div>
              ),
          )}
          {kitchenLayoutOpt && (
            <div className="col-span-2 flex items-center justify-between rounded-lg border border-line px-3 py-2">
              <div>
                <div className="text-[11px] text-muted">Кухня: расстановка</div>
                <div className="text-[13px] font-medium text-ink">{kitchenLayoutOpt.title}</div>
              </div>
              {kitchenLayoutOpt.description && (
                <div className="text-[12px] text-muted">{kitchenLayoutOpt.description}</div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-5">
        <h2 className="text-[13px] font-semibold text-muted">Смета комплектации</h2>
        <table className="mt-2 w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[12px] text-muted">
              <th className="py-1.5 font-medium">Позиция</th>
              <th className="py-1.5 font-medium">Выбранный вариант</th>
              <th className="py-1.5 text-right font-medium">Стоимость</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {price.lines.map((line) => (
              <tr key={line.key}>
                <td className="py-2 text-muted">{line.label}</td>
                <td className="py-2 font-medium text-ink">{line.value}</td>
                <td className="py-2 text-right tabular-nums text-ink">
                  {line.key === 'base' ? formatPrice(line.price) : formatSurcharge(line.price)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-3 flex items-center justify-between rounded-xl border border-accent bg-accent-soft/50 px-4 py-3">
          <div>
            <div className="text-[13px] font-semibold text-ink">Итоговая стоимость</div>
            <div className="text-[12px] text-muted">
              Базовая стоимость проекта и работ: {formatPrice(apartment.basePrice)} · Выбранные опции:{' '}
              {formatSurcharge(price.extras)}
            </div>
          </div>
          <div className="text-2xl font-semibold tabular-nums text-accent">{formatPrice(price.total)}</div>
        </div>
      </div>

      <p className="mt-4 border-t border-line pt-3 text-[11px] leading-snug text-muted">
        Ведомость составлена в прототипе 3D-конфигуратора архитектурного бюро FORMA и носит
        ознакомительный характер: окончательная стоимость, сроки и спецификация материалов уточняются
        при заключении договора.
      </p>
    </section>
  )
}
