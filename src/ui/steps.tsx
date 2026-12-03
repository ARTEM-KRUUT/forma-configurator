import { useState } from 'react'
import { getApartment, getLayout, options, steps } from '../config'
import type { GroupId, StepId } from '../config/types'
import { downloadApartmentDxf } from '../lib/dxfExport'
import { polygonArea } from '../lib/geometry'
import { calcPrice, formatArea, formatPrice, formatSurcharge, isPackageModified, packagePrice } from '../lib/price'
import { useConfigStore } from '../store/configStore'
import { log } from '../store/logStore'
import { PlanIcon, PrinterIcon } from './icons'
import { OptionCard, Swatch } from './OptionCard'
import { PlanSvg } from './PlanSvg'

function useApartment() {
  const apartmentId = useConfigStore((s) => s.apartmentId)
  return getApartment(apartmentId)
}

function SectionTitle({ children }: { children: string }) {
  return <h3 className="mb-2 mt-5 text-[13px] font-medium text-muted first:mt-0">{children}</h3>
}

/** Группа вариантов из options.json. Новая опция в конфиге появится здесь без правки кода. */
function OptionGroup({ group, columns = 1 }: { group: GroupId; columns?: 1 | 2 }) {
  const selected = useConfigStore((s) => s.selection[group])
  const select = useConfigStore((s) => s.select)
  const def = options.groups[group]
  return (
    <>
      <SectionTitle>{def.title}</SectionTitle>
      <div className={`grid gap-2 ${columns === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {def.options.map((option) => (
          <OptionCard
            key={option.id}
            title={option.title}
            description={option.description}
            price={option.price}
            selected={selected === option.id}
            onSelect={() => select(group, option.id)}
            compact={columns === 2}
            preview={<Swatch color={option.color} texture={option.texture} />}
          />
        ))}
      </div>
    </>
  )
}

function LayoutStep() {
  const apartment = useApartment()
  const selected = useConfigStore((s) => s.selection.layout)
  const select = useConfigStore((s) => s.select)
  return (
    <div className="grid gap-2">
      {apartment.layouts.map((layout) => (
        <OptionCard
          key={layout.id}
          title={layout.title}
          description={layout.description}
          price={layout.price}
          selected={selected === layout.id}
          onSelect={() => select('layout', layout.id)}
          preview={
            <PlanSvg
              apartment={apartment}
              layout={layout}
              padding={0.25}
              className="w-24 shrink-0 rounded-md bg-surface"
            />
          }
        />
      ))}
    </div>
  )
}

function PackageStep() {
  const packageId = useConfigStore((s) => s.packageId)
  const selection = useConfigStore((s) => s.selection)
  const selectPackage = useConfigStore((s) => s.selectPackage)
  const color = (group: GroupId, id: string) => options.groups[group].options.find((o) => o.id === id)
  return (
    <div className="grid gap-2">
      {options.packages.map((pkg) => {
        const floor = color('floor', pkg.floor)
        const active = packageId === pkg.id && !isPackageModified(pkg, selection)
        return (
          <OptionCard
            key={pkg.id}
            title={pkg.title}
            description={pkg.description}
            price={packagePrice(options, pkg)}
            selected={active}
            onSelect={() => selectPackage(pkg.id)}
            preview={
              <span className="flex shrink-0 overflow-hidden rounded-lg border border-black/10">
                <Swatch color={floor?.color ?? '#ccc'} texture={floor?.texture} className="h-14 w-7 rounded-none border-0" />
                <Swatch color={color('walls', pkg.walls)?.color ?? '#ccc'} className="h-14 w-7 rounded-none border-0" />
                <Swatch color={color('doors', pkg.doors)?.color ?? '#ccc'} className="h-14 w-7 rounded-none border-0" />
              </span>
            }
          />
        )
      })}
    </div>
  )
}

function FinishStep() {
  const packageId = useConfigStore((s) => s.packageId)
  const selection = useConfigStore((s) => s.selection)
  const selectPackage = useConfigStore((s) => s.selectPackage)
  const pkg = options.packages.find((p) => p.id === packageId)
  const modified = isPackageModified(pkg, selection)
  return (
    <>
      {pkg && (
        <div className="mb-4 flex min-h-11 items-center justify-between gap-3 rounded-xl bg-surface px-3 py-2 text-[13px]">
          <span>
            Пакет «{pkg.title}»{modified ? ', изменён' : ''}
          </span>
          {modified && (
            <button
              type="button"
              onClick={() => selectPackage(pkg.id)}
              className="min-h-9 shrink-0 cursor-pointer rounded-lg px-2 font-medium text-accent hover:bg-accent-soft"
            >
              Вернуть как в пакете
            </button>
          )}
        </div>
      )}
      <OptionGroup group="floor" />
      <OptionGroup group="walls" columns={2} />
      <OptionGroup group="doors" columns={2} />
    </>
  )
}

function KitchenStep() {
  const apartment = useApartment()
  const layoutId = useConfigStore((s) => s.selection.layout)
  const selected = useConfigStore((s) => s.selection.kitchenLayout)
  const select = useConfigStore((s) => s.select)
  const layout = getLayout(apartment, layoutId)
  const group = options.groups.kitchenLayout
  return (
    <>
      <SectionTitle>{group.title}</SectionTitle>
      <div className="grid gap-2">
        {group.options
          .filter((option) => layout.kitchen[option.id])
          .map((option) => (
            <OptionCard
              key={option.id}
              title={option.title}
              description={option.description}
              price={option.price}
              selected={selected === option.id}
              onSelect={() => select('kitchenLayout', option.id)}
              preview={
                <PlanSvg
                  apartment={apartment}
                  layout={layout}
                  padding={0.25}
                  kitchenRuns={layout.kitchen[option.id].runs}
                  className="w-24 shrink-0 rounded-md bg-surface"
                />
              }
            />
          ))}
      </div>
      <OptionGroup group="kitchenFronts" />
    </>
  )
}

function SummaryStep() {
  const apartment = useApartment()
  const selection = useConfigStore((s) => s.selection)
  const submitted = useConfigStore((s) => s.submitted)
  const goToStep = useConfigStore((s) => s.goToStep)
  const submit = useConfigStore((s) => s.submit)
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const price = calcPrice(apartment, options, selection)
  const layout = getLayout(apartment, selection.layout)
  const kitchenRuns = layout.kitchen[selection.kitchenLayout]?.runs
  const stepIndex = (id: StepId) => steps.findIndex((s) => s.id === id)

  const findOption = (group: GroupId, id: string) => options.groups[group].options.find((o) => o.id === id)
  const previewOptions = [
    { label: 'Пол', option: findOption('floor', selection.floor) },
    { label: 'Стены', option: findOption('walls', selection.walls) },
    { label: 'Двери', option: findOption('doors', selection.doors) },
    { label: 'Фасады', option: findOption('kitchenFronts', selection.kitchenFronts) },
  ]

  const handlePrint = () => {
    log('print_summary')
    window.print()
  }

  const handleLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    log('lead_submit', { source: 'configurator', name: name.trim(), contact: contact.trim() })
    submit()
  }

  return (
    <>
      {submitted && (
        <div role="status" className="mb-3 rounded-xl border border-accent bg-accent-soft/60 p-4">
          <p className="text-[15px] font-semibold text-accent">Смета зафиксирована</p>
          <p className="mt-1 text-[13px] leading-snug text-ink">
            Заявка сохранена в прототипе. В рабочем сервисе архитектор получил бы вашу комплектацию на{' '}
            {formatPrice(price.total)} и связался бы с вами.
          </p>
        </div>
      )}

      <div className="mb-3 rounded-xl border border-line bg-surface/60 p-3">
        <div className="flex items-start gap-3">
          <PlanSvg
            apartment={apartment}
            layout={layout}
            kitchenRuns={kitchenRuns}
            padding={0.35}
            className="w-28 shrink-0 rounded-lg border border-line bg-white p-1"
          />
          <div className="min-w-0 flex-1">
            {apartment.floorInfo && <div className="text-[12px] text-muted">{apartment.floorInfo}</div>}
            <div className="text-[15px] font-semibold leading-snug text-ink">
              {apartment.title}, {formatArea(apartment.area)}
            </div>
            <div className="mt-0.5 text-[13px] font-medium text-accent">{layout.title}</div>
            <div className="mt-2 flex flex-wrap gap-1">
              {layout.rooms.map((r) => (
                <span
                  key={r.id}
                  className="rounded-md border border-line bg-white px-1.5 py-0.5 text-[11px] text-muted"
                >
                  {r.title} · {formatArea(Math.abs(polygonArea(r.polygon)))}
                </span>
              ))}
            </div>
            <div className="mt-2.5 flex items-center gap-1.5">
              {previewOptions.map(
                ({ label, option }) =>
                  option && (
                    <span key={label} title={`${label}: ${option.title}`} className="inline-flex">
                      <Swatch color={option.color} texture={option.texture} className="size-6 rounded-md" />
                    </span>
                  ),
              )}
            </div>
          </div>
        </div>
      </div>

      <ul className="divide-y divide-line rounded-xl border border-line bg-white">
        {price.lines.map((line) => (
          <li key={line.key} className="flex min-h-14 items-center gap-3 px-3 py-2">
            <div className="min-w-0 flex-1">
              <div className="text-[12px] text-muted">{line.label}</div>
              <div className="truncate text-[15px] font-medium">{line.value}</div>
            </div>
            <div className="shrink-0 text-right text-[13px]">
              <div className={line.price === 0 ? 'text-muted' : 'font-medium'}>
                {line.key === 'base' ? formatPrice(line.price) : formatSurcharge(line.price)}
              </div>
              {line.step && (
                <button
                  type="button"
                  onClick={() => goToStep(stepIndex(line.step!), 'summary')}
                  className="-mr-1 min-h-7 cursor-pointer rounded px-1 text-accent hover:underline"
                >
                  Изменить
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {!submitted && (
        <form onSubmit={handleLeadSubmit} className="mt-3 space-y-2 rounded-xl border border-line bg-surface/70 p-3">
          <div className="text-[13px] font-semibold text-ink">Обсудить проект с архитектором</div>
          <div className="grid grid-cols-1 gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ваше имя"
              aria-label="Ваше имя"
              className="h-10 rounded-lg border border-line bg-white px-3 text-[13px] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Телефон или Telegram"
              aria-label="Телефон или Telegram"
              className="h-10 rounded-lg border border-line bg-white px-3 text-[13px] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="min-h-11 w-full cursor-pointer rounded-lg bg-navy px-4 py-2.5 text-[14px] font-medium leading-snug text-white transition-colors hover:bg-navy-light"
          >
            Отправить расчёт архитектору
          </button>
        </form>
      )}

      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => {
            log('tech_album_click')
            useConfigStore.getState().openTechAlbum()
          }}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-accent bg-accent-soft/40 px-3 py-2 text-center text-[14px] font-medium leading-snug text-accent transition-colors hover:bg-accent-soft"
        >
          <PrinterIcon width="18" height="18" className="shrink-0" />
          <span>Альбом рабочей документации (PDF)</span>
        </button>
        <button
          type="button"
          onClick={handlePrint}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-center text-[14px] font-medium leading-snug text-ink transition-colors hover:border-accent hover:text-accent"
        >
          <PrinterIcon width="18" height="18" className="shrink-0" />
          <span>Скачать смету в PDF</span>
        </button>
        <button
          type="button"
          onClick={() => {
            log('dxf_export_click')
            downloadApartmentDxf(apartment, layout, selection)
          }}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-center text-[14px] font-medium leading-snug text-ink transition-colors hover:border-accent hover:text-accent"
        >
          <PlanIcon width="18" height="18" className="shrink-0" />
          <span>Скачать чертёж (.dxf)</span>
        </button>
        <p className="px-1 text-center text-[11px] leading-snug text-muted">
          Формат DXF R12 напрямую открывается в AutoCAD, NanoCAD и ArchiCAD
        </p>
      </div>
    </>
  )
}

export const STEP_COMPONENTS: Record<StepId, () => React.JSX.Element> = {
  layout: LayoutStep,
  package: PackageStep,
  finish: FinishStep,
  kitchen: KitchenStep,
  summary: SummaryStep,
}
