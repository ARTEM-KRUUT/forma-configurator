import { useEffect, useMemo, useRef, useState } from 'react'
import { getApartment, getLayout, options } from '../config'
import type { ApartmentDef, GroupId, LayoutDef } from '../config/types'
import { calcBom } from '../lib/bom'
import { downloadApartmentDxf } from '../lib/dxfExport'
import { calcPrice, formatArea, formatPrice, formatSurcharge } from '../lib/price'
import { useConfigStore } from '../store/configStore'
import { log } from '../store/logStore'
import { BlueprintSvg } from './BlueprintSvg'
import { BrandMark, CloseIcon, PrinterIcon } from './icons'
import { Swatch } from './OptionCard'

const SHEET_TITLES = [
  'Титульный лист, паспорт и смета',
  'Обмерный план и экспликация',
  'Демонтаж и монтаж перегородок',
  'Напольные покрытия и плинтусы',
  'Мебель, кухня и ведомость проёмов',
  'Сводная ведомость объёмов работ',
] as const

const fmtNum = (value: number, digits = 2) =>
  value.toLocaleString('ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits })

function Stamp({
  apartment,
  layout,
  sheetNumber,
  sheetTitle,
  dateStr,
}: {
  apartment: ApartmentDef
  layout: LayoutDef
  sheetNumber: number
  sheetTitle: string
  dateStr: string
}) {
  return (
    <div className="mt-2 grid grid-cols-12 border border-[#0D1B2A] bg-white text-[10px] leading-tight text-[#1A1A1A]">
      <div className="col-span-3 flex items-center gap-1.5 border-r border-[#0D1B2A] px-2.5 py-1.5">
        <BrandMark width="16" height="16" className="shrink-0 text-[#0D1B2A]" />
        <div>
          <div className="font-semibold text-[#0D1B2A]">FORMA · Рабочая документация</div>
          <div className="text-[9px] text-[#586574]">Разработал: Бюро FORMA</div>
        </div>
      </div>
      <div className="col-span-4 border-r border-[#0D1B2A] px-2.5 py-1.5">
        <div className="text-[9px] text-[#586574]">Объект и планировка</div>
        <div className="truncate font-semibold text-[#1A1A1A]">
          {apartment.code ? `${apartment.code} · ` : ''}
          {apartment.title}, {formatArea(apartment.area)} · {layout.title}
        </div>
      </div>
      <div className="col-span-3 border-r border-[#0D1B2A] px-2.5 py-1.5">
        <div className="text-[9px] text-[#586574]">Наименование листа</div>
        <div className="truncate font-semibold text-[#1E5FA8]">{sheetTitle}</div>
      </div>
      <div className="col-span-1 border-r border-[#0D1B2A] px-2 py-1.5 text-center">
        <div className="text-[9px] text-[#586574]">Стадия</div>
        <div className="font-semibold">ЭП/РД</div>
      </div>
      <div className="col-span-1 px-2 py-1.5 text-center">
        <div className="font-semibold text-[#0D1B2A]">Лист {sheetNumber} из 6</div>
        <div className="text-[9px] text-[#586574]">{dateStr}</div>
      </div>
    </div>
  )
}

function SheetFrame({
  id,
  apartment,
  layout,
  sheetNumber,
  sheetTitle,
  dateStr,
  children,
}: {
  id: string
  apartment: ApartmentDef
  layout: LayoutDef
  sheetNumber: number
  sheetTitle: string
  dateStr: string
  children: React.ReactNode
}) {
  return (
    <article
      id={id}
      className="tech-album-sheet mx-auto flex h-[748px] w-[1060px] shrink-0 flex-col justify-between rounded-xl border border-[#E2E0DA] bg-white p-5 text-[#1A1A1A] shadow-sm"
    >
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      <Stamp
        apartment={apartment}
        layout={layout}
        sheetNumber={sheetNumber}
        sheetTitle={sheetTitle}
        dateStr={dateStr}
      />
    </article>
  )
}

export function TechAlbum(): React.JSX.Element | null {
  const techAlbumOpen = useConfigStore((s) => s.techAlbumOpen)
  const closeTechAlbum = useConfigStore((s) => s.closeTechAlbum)
  const apartmentId = useConfigStore((s) => s.apartmentId)
  const selection = useConfigStore((s) => s.selection)
  const lastSnapshot = useConfigStore((s) => s.lastSnapshot)

  const [activeSheet, setActiveSheet] = useState(1)
  const scrollerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!techAlbumOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTechAlbum()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [techAlbumOpen, closeTechAlbum])

  const apartment = getApartment(apartmentId)
  const layout = getLayout(apartment, selection.layout)
  const kitchenRuns = layout.kitchen[selection.kitchenLayout]?.runs

  const bom = useMemo(() => calcBom(apartment, layout, selection), [apartment, layout, selection])
  const price = useMemo(() => calcPrice(apartment, options, selection), [apartment, selection])

  if (!techAlbumOpen) return null

  const findOption = (group: GroupId, id: string) => options.groups[group].options.find((o) => o.id === id)
  const floorOpt = findOption('floor', selection.floor)
  const wallsOpt = findOption('walls', selection.walls)
  const doorsOpt = findOption('doors', selection.doors)
  const kitchenLayoutOpt = findOption('kitchenLayout', selection.kitchenLayout)
  const kitchenFrontsOpt = findOption('kitchenFronts', selection.kitchenFronts)

  const dateStr = new Date().toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })

  const scrollToSheet = (num: number) => {
    setActiveSheet(num)
    const el = document.getElementById(`tech-sheet-${num}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handlePrint = () => {
    log('tech_album_print', { apartmentId: apartment.id, layoutId: layout.id })
    window.print()
  }

  const handleDownloadDxf = () => {
    log('tech_album_dxf_export', { apartmentId: apartment.id, layoutId: layout.id })
    downloadApartmentDxf(apartment, layout, selection)
  }

  return (
    <div
      className="tech-album-overlay fixed inset-0 z-50 flex flex-col bg-[#E8E6E1] text-[#1A1A1A] [print-color-adjust:exact]"
      role="dialog"
      aria-modal="true"
      aria-label="Рабочая документация и альбом чертежей"
    >
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm;
          }
          html, body, #root {
            height: auto !important;
            overflow: visible !important;
            background: #ffffff !important;
          }
          .no-print, .print-only {
            display: none !important;
          }
          .tech-album-overlay {
            position: static !important;
            inset: auto !important;
            display: block !important;
            overflow: visible !important;
            background: #ffffff !important;
            padding: 0 !important;
          }
          .tech-album-scroll {
            overflow: visible !important;
            padding: 0 !important;
            display: block !important;
          }
          .tech-album-sheet {
            width: 100% !important;
            max-width: none !important;
            height: 186mm !important;
            margin: 0 !important;
            padding: 6mm !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            break-after: page;
            page-break-after: always;
          }
          .tech-album-sheet:last-child {
            break-after: auto;
            page-break-after: auto;
          }
        }
      `}</style>

      {/* Верхняя панель управления */}
      <header className="no-print flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#E2E0DA] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <BrandMark width="20" height="20" className="text-[#0D1B2A]" />
          <div>
            <div className="text-[14px] font-semibold text-[#0D1B2A]">Альбом рабочей документации</div>
            <div className="text-[11px] text-[#586574]">
              {apartment.title}, {formatArea(apartment.area)} · {layout.title}
            </div>
          </div>
        </div>

        <nav className="flex items-center gap-1" aria-label="Листы альбома">
          {SHEET_TITLES.map((title, idx) => {
            const num = idx + 1
            const active = activeSheet === num
            return (
              <button
                key={num}
                type="button"
                title={title}
                onClick={() => scrollToSheet(num)}
                className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  active
                    ? 'bg-[#0D1B2A] text-white'
                    : 'border border-[#E2E0DA] bg-white text-[#1A1A1A] hover:border-[#1E5FA8] hover:text-[#1E5FA8]'
                }`}
              >
                Лист {num}
              </button>
            )
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadDxf}
            className="cursor-pointer rounded-lg border border-[#E2E0DA] bg-white px-3 py-1.5 text-[12px] font-medium text-[#1A1A1A] transition-colors hover:border-[#1E5FA8] hover:text-[#1E5FA8]"
          >
            Скачать чертёж (.dxf)
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1E5FA8] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#164A84]"
          >
            <PrinterIcon width="15" height="15" />
            Печать / Сохранить PDF
          </button>
          <button
            type="button"
            onClick={closeTechAlbum}
            aria-label="Закрыть альбом"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-[#E2E0DA] bg-white text-[#586574] transition-colors hover:text-[#1A1A1A]"
          >
            <CloseIcon width="16" height="16" />
          </button>
        </div>
      </header>

      {/* Листы формата A4 альбомной ориентации */}
      <div ref={scrollerRef} className="tech-album-scroll flex-1 space-y-6 overflow-auto p-6">
        {/* Лист 1: Титульный лист, паспорт, 3D-рендер, содержание и смета */}
        <SheetFrame
          id="tech-sheet-1"
          apartment={apartment}
          layout={layout}
          sheetNumber={1}
          sheetTitle={SHEET_TITLES[0]}
          dateStr={dateStr}
        >
          <div className="flex items-baseline justify-between border-b border-[#E2E0DA] pb-2">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#1E5FA8]">
                Архитектурное бюро FORMA
              </div>
              <h2 className="text-[20px] font-semibold text-[#0D1B2A]">
                Рабочий проект комплектации и отделки квартиры
              </h2>
            </div>
            <div className="text-right text-[12px] text-[#586574]">
              <div>Высота потолка: {fmtNum(apartment.wallHeight, 2)} м</div>
              <div>Площадь по контуру комнат: {fmtNum(bom.totalFloorArea, 1)} м²</div>
            </div>
          </div>

          <div className="mt-3 grid min-h-0 flex-1 grid-cols-12 gap-4">
            {/* Левая колонка: паспорт и содержание */}
            <div className="col-span-5 flex flex-col justify-between gap-3">
              <div className="rounded-lg border border-[#E2E0DA] bg-[#F7F6F3] p-3">
                <div className="mb-2 text-[12px] font-semibold text-[#0D1B2A]">Паспорт объекта</div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                  <dt className="text-[#586574]">Тип квартиры</dt>
                  <dd className="font-medium text-[#1A1A1A]">{apartment.title}</dd>
                  <dt className="text-[#586574]">Планировка</dt>
                  <dd className="font-medium text-[#1A1A1A]">{layout.title}</dd>
                  <dt className="text-[#586574]">Помещений</dt>
                  <dd className="font-medium tabular-nums">{bom.rooms.length}</dd>
                  <dt className="text-[#586574]">Дверей / окон</dt>
                  <dd className="font-medium tabular-nums">
                    {bom.doorsTotalCount} / {bom.windowsTotalCount} шт.
                  </dd>
                </dl>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  {[
                    { label: 'Пол', opt: floorOpt },
                    { label: 'Стены', opt: wallsOpt },
                    { label: 'Двери', opt: doorsOpt },
                    { label: 'Фасады', opt: kitchenFrontsOpt },
                  ].map(
                    ({ label, opt }) =>
                      opt && (
                        <div key={label} className="flex items-center gap-2 rounded border border-[#E2E0DA] bg-white px-2 py-1">
                          <Swatch color={opt.color} texture={opt.texture} className="size-6 rounded" />
                          <div className="min-w-0">
                            <div className="text-[9px] text-[#586574]">{label}</div>
                            <div className="truncate text-[10px] font-medium">{opt.title}</div>
                          </div>
                        </div>
                      ),
                  )}
                </div>
                {kitchenLayoutOpt && (
                  <div className="mt-1.5 rounded border border-[#E2E0DA] bg-white px-2 py-1 text-[10px]">
                    <span className="text-[#586574]">Кухня: </span>
                    <span className="font-medium">{kitchenLayoutOpt.title}</span>
                    <span className="text-[#586574]"> ({fmtNum(bom.kitchenLength, 2)} пог. м)</span>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-[#E2E0DA] p-3">
                <div className="mb-1.5 text-[12px] font-semibold text-[#0D1B2A]">Содержание альбома</div>
                <ol className="space-y-1 text-[11px]">
                  {SHEET_TITLES.map((title, idx) => (
                    <li key={title} className="flex justify-between gap-2 border-b border-[#E2E0DA]/60 pb-0.5 last:border-none">
                      <span className="text-[#1A1A1A]">{idx + 1}. {title}</span>
                      <span className="shrink-0 tabular-nums text-[#586574]">Лист {idx + 1}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Правая колонка: 3D-рендер и смета */}
            <div className="col-span-7 flex flex-col justify-between gap-3">
              <div className="flex h-[270px] items-center justify-center overflow-hidden rounded-lg border border-[#E2E0DA] bg-[#F7F6F3]">
                {lastSnapshot ? (
                  <img
                    src={lastSnapshot}
                    alt="3D-вид квартиры"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="px-6 text-center text-[12px] text-[#586574]">
                    3D-снимок сцены не получен. Подробные чертежи в масштабе приведены на листах 2, 3, 4 и 5.
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-[#E2E0DA] p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#0D1B2A]">Сводная смета комплектации</span>
                  <span className="text-[16px] font-semibold tabular-nums text-[#1E5FA8]">
                    {formatPrice(price.total)}
                  </span>
                </div>
                <table className="w-full border-collapse text-[11px]">
                  <tbody className="divide-y divide-[#E2E0DA]">
                    {price.lines.map((line) => (
                      <tr key={line.key}>
                        <td className="py-1 text-[#586574]">{line.label}</td>
                        <td className="py-1 font-medium text-[#1A1A1A]">{line.value}</td>
                        <td className="py-1 text-right tabular-nums text-[#1A1A1A]">
                          {line.key === 'base' ? formatPrice(line.price) : formatSurcharge(line.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </SheetFrame>

        {/* Лист 2: Обмерный план + экспликация помещений */}
        <SheetFrame
          id="tech-sheet-2"
          apartment={apartment}
          layout={layout}
          sheetNumber={2}
          sheetTitle={SHEET_TITLES[1]}
          dateStr={dateStr}
        >
          <div className="mb-2 flex items-baseline justify-between border-b border-[#E2E0DA] pb-1.5">
            <h2 className="text-[16px] font-semibold text-[#0D1B2A]">Обмерный план и экспликация помещений</h2>
            <span className="text-[11px] text-[#586574]">Все размеры указаны в миллиметрах</span>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
            <div className="col-span-7 flex items-center justify-center rounded-lg border border-[#E2E0DA] bg-white p-2">
              <BlueprintSvg apartment={apartment} layout={layout} mode="measure" bom={bom} className="h-full w-full" />
            </div>
            <div className="col-span-5 flex flex-col justify-between">
              <div>
                <div className="mb-1.5 text-[12px] font-semibold text-[#0D1B2A]">Экспликация помещений</div>
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-[#0D1B2A] text-left text-[10px] text-[#586574]">
                      <th className="py-1 font-medium">№</th>
                      <th className="py-1 font-medium">Помещение</th>
                      <th className="py-1 font-medium">Зона</th>
                      <th className="py-1 text-right font-medium">Пол, м²</th>
                      <th className="py-1 text-right font-medium">Перим., м</th>
                      <th className="py-1 text-right font-medium">Стены, м²</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0DA]">
                    {bom.rooms.map((r, i) => (
                      <tr key={r.id}>
                        <td className="py-1.5 tabular-nums text-[#586574]">{i + 1}</td>
                        <td className="py-1.5 font-medium">{r.title}</td>
                        <td className="py-1.5 text-[#586574]">{r.wet ? 'Мокрая' : 'Сухая'}</td>
                        <td className="py-1.5 text-right tabular-nums">{fmtNum(r.floorArea, 1)}</td>
                        <td className="py-1.5 text-right tabular-nums">{fmtNum(r.perimeter, 2)}</td>
                        <td className="py-1.5 text-right tabular-nums">{fmtNum(r.netWallArea, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[#0D1B2A] font-semibold">
                      <td colSpan={3} className="py-1.5">Итого по планировке</td>
                      <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.totalFloorArea, 1)}</td>
                      <td className="py-1.5 text-right tabular-nums text-[#586574]"></td>
                      <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.wallPaintAreaNet, 1)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="rounded-lg border border-[#E2E0DA] bg-[#F7F6F3] p-2.5 text-[10px] leading-relaxed text-[#586574]">
                Площадь стен (нетто) рассчитана по периметру каждого помещения при высоте потолка{' '}
                {fmtNum(apartment.wallHeight, 2)} м за вычетом площади граничащих оконных и дверных проёмов.
              </div>
            </div>
          </div>
        </SheetFrame>

        {/* Лист 3: Демонтаж и монтаж перегородок */}
        <SheetFrame
          id="tech-sheet-3"
          apartment={apartment}
          layout={layout}
          sheetNumber={3}
          sheetTitle={SHEET_TITLES[2]}
          dateStr={dateStr}
        >
          <div className="mb-2 flex items-baseline justify-between border-b border-[#E2E0DA] pb-1.5">
            <h2 className="text-[16px] font-semibold text-[#0D1B2A]">План демонтажа и монтажа перегородок</h2>
            <span className="text-[11px] text-[#586574]">Базовая планировка: {bom.baseLayoutTitle}</span>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
            <div className="col-span-7 flex items-center justify-center rounded-lg border border-[#E2E0DA] bg-white p-2">
              <BlueprintSvg apartment={apartment} layout={layout} mode="demolition" bom={bom} className="h-full w-full" />
            </div>
            <div className="col-span-5 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex flex-wrap gap-3 rounded-lg border border-[#E2E0DA] bg-[#F7F6F3] px-3 py-2 text-[10px]">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-3 w-4 border border-[#94A3B8] bg-[#F1F5F9]" />
                    Существующие стены
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-3 w-4 border border-dashed border-[#DC2626] bg-[#FEE2E2]" />
                    Демонтаж
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-3 w-4 border border-[#16A34A] bg-[#DCFCE7]" />
                    Монтаж
                  </span>
                </div>

                {layout.id === bom.baseLayoutId ||
                (bom.demolishedWalls.length === 0 && bom.installedWalls.length === 0) ? (
                  <div className="rounded-lg border border-[#E2E0DA] bg-white p-4 text-[12px] leading-relaxed text-[#1A1A1A]">
                    <div className="font-semibold text-[#0D1B2A]">
                      Перепланировка не затрагивает базовые перегородки
                    </div>
                    <p className="mt-1 text-[11px] text-[#586574]">
                      Выбран базовый вариант расположения внутренних стен («{bom.baseLayoutTitle}»).
                      Снос и возведение дополнительных перегородок не требуются.
                    </p>
                  </div>
                ) : (
                  <>
                    {bom.demolishedWalls.length > 0 && (
                      <div>
                        <div className="mb-1 text-[11px] font-semibold text-[#DC2626]">
                          Сносимые участки (демонтаж)
                        </div>
                        <table className="w-full border-collapse text-[11px]">
                          <thead>
                            <tr className="border-b border-[#E2E0DA] text-left text-[10px] text-[#586574]">
                              <th className="py-1 font-medium">Участок</th>
                              <th className="py-1 text-right font-medium">Длина, м</th>
                              <th className="py-1 text-right font-medium">Толщ., мм</th>
                              <th className="py-1 text-right font-medium">Площадь, м²</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E0DA]">
                            {bom.demolishedWalls.map((w) => (
                              <tr key={w.id}>
                                <td className="py-1 font-medium">{w.id}</td>
                                <td className="py-1 text-right tabular-nums">{fmtNum(w.length, 2)}</td>
                                <td className="py-1 text-right tabular-nums">{Math.round(w.thickness * 1000)}</td>
                                <td className="py-1 text-right tabular-nums">{fmtNum(w.area, 2)}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-[#0D1B2A] font-semibold">
                              <td colSpan={3} className="py-1">Всего демонтаж</td>
                              <td className="py-1 text-right tabular-nums">{fmtNum(bom.demolishedArea, 2)} м²</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}

                    {bom.installedWalls.length > 0 && (
                      <div>
                        <div className="mb-1 text-[11px] font-semibold text-[#16A34A]">
                          Возводимые участки (монтаж)
                        </div>
                        <table className="w-full border-collapse text-[11px]">
                          <thead>
                            <tr className="border-b border-[#E2E0DA] text-left text-[10px] text-[#586574]">
                              <th className="py-1 font-medium">Участок</th>
                              <th className="py-1 text-right font-medium">Длина, м</th>
                              <th className="py-1 text-right font-medium">Толщ., мм</th>
                              <th className="py-1 text-right font-medium">Площадь, м²</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E0DA]">
                            {bom.installedWalls.map((w) => (
                              <tr key={w.id}>
                                <td className="py-1 font-medium">{w.id}</td>
                                <td className="py-1 text-right tabular-nums">{fmtNum(w.length, 2)}</td>
                                <td className="py-1 text-right tabular-nums">{Math.round(w.thickness * 1000)}</td>
                                <td className="py-1 text-right tabular-nums">{fmtNum(w.area, 2)}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-[#0D1B2A] font-semibold">
                              <td colSpan={3} className="py-1">Всего монтаж</td>
                              <td className="py-1 text-right tabular-nums">{fmtNum(bom.installedArea, 2)} м²</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="rounded-lg border border-[#E2E0DA] bg-[#F7F6F3] p-2.5 text-[10px] text-[#586574]">
                Возведение новых перегородок выполняется строго по осям с привязкой от несущих наружных стен и проверкой вертикальности.
              </div>
            </div>
          </div>
        </SheetFrame>

        {/* Лист 4: План напольных покрытий и плинтусов */}
        <SheetFrame
          id="tech-sheet-4"
          apartment={apartment}
          layout={layout}
          sheetNumber={4}
          sheetTitle={SHEET_TITLES[3]}
          dateStr={dateStr}
        >
          <div className="mb-2 flex items-baseline justify-between border-b border-[#E2E0DA] pb-1.5">
            <h2 className="text-[16px] font-semibold text-[#0D1B2A]">План напольных покрытий и плинтусов</h2>
            <span className="text-[11px] text-[#586574]">Синяя контурная линия обозначает монтаж плинтуса</span>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
            <div className="col-span-7 flex items-center justify-center rounded-lg border border-[#E2E0DA] bg-white p-2">
              <BlueprintSvg apartment={apartment} layout={layout} mode="floors" bom={bom} className="h-full w-full" />
            </div>
            <div className="col-span-5 flex flex-col justify-between gap-2">
              <div className="space-y-3">
                {floorOpt && (
                  <div className="flex items-center gap-3 rounded-lg border border-[#E2E0DA] bg-[#F7F6F3] p-2.5">
                    <Swatch color={floorOpt.color} texture={floorOpt.texture} className="size-10 rounded" />
                    <div className="min-w-0">
                      <div className="text-[10px] text-[#586574]">Основное покрытие сухих зон</div>
                      <div className="text-[12px] font-semibold text-[#0D1B2A]">{floorOpt.title}</div>
                      {floorOpt.description && (
                        <div className="text-[10px] text-[#586574]">{floorOpt.description}</div>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-1 text-[12px] font-semibold text-[#0D1B2A]">Расчёт материалов по полам</div>
                  <table className="w-full border-collapse text-[11px]">
                    <thead>
                      <tr className="border-b border-[#0D1B2A] text-left text-[10px] text-[#586574]">
                        <th className="py-1 font-medium">Позиция</th>
                        <th className="py-1 text-right font-medium">Чистая</th>
                        <th className="py-1 text-right font-medium">Запас</th>
                        <th className="py-1 text-right font-medium">К заказу</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E0DA]">
                      <tr>
                        <td className="py-1.5 font-medium">Сухие зоны ({floorOpt?.title ?? 'напольное покрытие'})</td>
                        <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.dryFloorNet, 1)} м²</td>
                        <td className="py-1.5 text-right tabular-nums text-[#586574]">+10%</td>
                        <td className="py-1.5 text-right font-semibold tabular-nums text-[#1E5FA8]">
                          {fmtNum(bom.dryFloorWithReserve, 1)} м²
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 font-medium">Мокрые зоны (плитка)</td>
                        <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.wetTileNet, 1)} м²</td>
                        <td className="py-1.5 text-right tabular-nums text-[#586574]">+10%</td>
                        <td className="py-1.5 text-right font-semibold tabular-nums text-[#1E5FA8]">
                          {fmtNum(bom.wetTileWithReserve, 1)} м²
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 font-medium">Плинтус по сухим комнатам</td>
                        <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.plinthNet, 2)} м</td>
                        <td className="py-1.5 text-right tabular-nums text-[#586574]">+5%</td>
                        <td className="py-1.5 text-right font-semibold tabular-nums text-[#1E5FA8]">
                          {fmtNum(bom.plinthWithReserve, 2)} м
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div>
                  <div className="mb-1 text-[11px] font-semibold text-[#0D1B2A]">Ведомость по помещениям</div>
                  <table className="w-full border-collapse text-[10px]">
                    <tbody className="divide-y divide-[#E2E0DA]">
                      {bom.rooms.map((r) => (
                        <tr key={r.id}>
                          <td className="py-1 font-medium">{r.title}</td>
                          <td className="py-1 text-[#586574]">{r.wet ? 'Плитка' : floorOpt?.title ?? 'Покрытие'}</td>
                          <td className="py-1 text-right tabular-nums">{fmtNum(r.floorArea, 1)} м²</td>
                          <td className="py-1 text-right tabular-nums text-[#586574]">
                            {r.wet ? 'без плинтуса' : `плинт. ${fmtNum(Math.max(0, r.perimeter - r.doorWidthsOnPerimeter), 2)} м`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-lg border border-[#E2E0DA] bg-[#F7F6F3] p-2.5 text-[10px] text-[#586574]">
                Плинтус учтён по периметру сухих помещений за вычетом ширины дверных блоков и открытых проёмов.
              </div>
            </div>
          </div>
        </SheetFrame>

        {/* Лист 5: Мебель, кухня и спецификация проёмов */}
        <SheetFrame
          id="tech-sheet-5"
          apartment={apartment}
          layout={layout}
          sheetNumber={5}
          sheetTitle={SHEET_TITLES[4]}
          dateStr={dateStr}
        >
          <div className="mb-2 flex items-baseline justify-between border-b border-[#E2E0DA] pb-1.5">
            <h2 className="text-[16px] font-semibold text-[#0D1B2A]">
              План расстановки мебели и спецификация проёмов
            </h2>
            <span className="text-[11px] text-[#586574]">
              Кухня: {kitchenLayoutOpt?.title ?? 'выбранная'} ({fmtNum(bom.kitchenLength, 2)} м)
            </span>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
            <div className="col-span-7 flex items-center justify-center rounded-lg border border-[#E2E0DA] bg-white p-2">
              <BlueprintSvg
                apartment={apartment}
                layout={layout}
                mode="furniture"
                kitchenRuns={kitchenRuns}
                bom={bom}
                className="h-full w-full"
              />
            </div>
            <div className="col-span-5 flex flex-col justify-between gap-2">
              <div>
                <div className="mb-1.5 text-[12px] font-semibold text-[#0D1B2A]">
                  Спецификация дверных и оконных проёмов
                </div>
                <table className="w-full border-collapse text-[10px]">
                  <thead>
                    <tr className="border-b border-[#0D1B2A] text-left text-[9px] text-[#586574]">
                      <th className="py-1 font-medium">Марка</th>
                      <th className="py-1 font-medium">Ш×В, мм</th>
                      <th className="py-1 text-right font-medium">Стена, мм</th>
                      <th className="py-1 text-right font-medium">Кол-во</th>
                      <th className="py-1 pl-2 font-medium">Примечание</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0DA]">
                    {bom.openings.map((op) => (
                      <tr key={op.mark}>
                        <td className="py-1 font-semibold text-[#1E5FA8]">{op.mark}</td>
                        <td className="py-1 tabular-nums">
                          {op.widthMm}×{op.heightMm}
                        </td>
                        <td className="py-1 text-right tabular-nums">{op.wallThicknessMm}</td>
                        <td className="py-1 text-right font-medium tabular-nums">{op.count}</td>
                        <td className="py-1 pl-2 text-[#586574]">{op.note}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[#0D1B2A] font-semibold">
                      <td colSpan={3} className="py-1.5">Итого блоков</td>
                      <td colSpan={2} className="py-1.5 text-right tabular-nums">
                        Дверей: {bom.doorsTotalCount} шт. · Окон: {bom.windowsTotalCount} шт.
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="rounded-lg border border-[#E2E0DA] bg-[#F7F6F3] p-2.5 text-[10px] leading-relaxed text-[#586574]">
                Выбранные межкомнатные двери: <strong className="text-[#1A1A1A]">{doorsOpt?.title ?? 'по проекту'}</strong>.
                Входная дверь поставляется в базовой комплектации с усиленной коробкой.
              </div>
            </div>
          </div>
        </SheetFrame>

        {/* Лист 6: Сводная ведомость объёмов работ и материалов (ВОР) */}
        <SheetFrame
          id="tech-sheet-6"
          apartment={apartment}
          layout={layout}
          sheetNumber={6}
          sheetTitle={SHEET_TITLES[5]}
          dateStr={dateStr}
        >
          <div className="mb-2 flex items-baseline justify-between border-b border-[#E2E0DA] pb-1.5">
            <h2 className="text-[16px] font-semibold text-[#0D1B2A]">
              Сводная ведомость объёмов работ и материалов (ВОР)
            </h2>
            <span className="text-[11px] text-[#586574]">
              Расчёт по геометрии модели ({apartment.title}, {layout.title})
            </span>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
            <div className="col-span-8">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="border-b-2 border-[#0D1B2A] text-left text-[10px] text-[#586574]">
                    <th className="py-1.5 font-medium">№</th>
                    <th className="py-1.5 font-medium">Раздел и наименование работ / материала</th>
                    <th className="py-1.5 font-medium">Ед. изм.</th>
                    <th className="py-1.5 text-right font-medium">Нетто</th>
                    <th className="py-1.5 text-right font-medium">С запасом / итого</th>
                    <th className="py-1.5 pl-3 font-medium">Основание расчёта</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0DA]">
                  <tr>
                    <td className="py-1.5 text-[#586574]">1.1</td>
                    <td className="py-1.5 font-medium">Демонтаж внутренних перегородок</td>
                    <td className="py-1.5">м²</td>
                    <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.demolishedArea, 2)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{fmtNum(bom.demolishedArea, 2)}</td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">По сравнению с базовым планом</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">1.2</td>
                    <td className="py-1.5 font-medium">Монтаж новых перегородок</td>
                    <td className="py-1.5">м²</td>
                    <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.installedArea, 2)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{fmtNum(bom.installedArea, 2)}</td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">Высота {fmtNum(apartment.wallHeight, 2)} м</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">2.1</td>
                    <td className="py-1.5 font-medium">Напольное покрытие ({floorOpt?.title ?? 'сухие зоны'})</td>
                    <td className="py-1.5">м²</td>
                    <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.dryFloorNet, 1)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums text-[#1E5FA8]">
                      {fmtNum(bom.dryFloorWithReserve, 1)}
                    </td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">Коэффициент запаса +10%</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">2.2</td>
                    <td className="py-1.5 font-medium">Керамическая плитка (мокрые зоны)</td>
                    <td className="py-1.5">м²</td>
                    <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.wetTileNet, 1)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums text-[#1E5FA8]">
                      {fmtNum(bom.wetTileWithReserve, 1)}
                    </td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">Коэффициент запаса +10%</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">2.3</td>
                    <td className="py-1.5 font-medium">Плинтус напольный (сухие помещения)</td>
                    <td className="py-1.5">пог. м</td>
                    <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.plinthNet, 2)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums text-[#1E5FA8]">
                      {fmtNum(bom.plinthWithReserve, 2)}
                    </td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">Без проёмов, запас +5%</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">3.1</td>
                    <td className="py-1.5 font-medium">Окраска стен ({wallsOpt?.title ?? 'интерьерная'})</td>
                    <td className="py-1.5">м²</td>
                    <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.wallPaintAreaNet, 1)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{fmtNum(bom.wallPaintAreaNet, 1)}</td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">За вычетом окон и дверей</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">3.2</td>
                    <td className="py-1.5 font-medium">Расход интерьерной краски (в 2 слоя)</td>
                    <td className="py-1.5">л</td>
                    <td className="py-1.5 text-right tabular-nums text-[#586574]"></td>
                    <td className="py-1.5 text-right font-semibold tabular-nums text-[#1E5FA8]">
                      {fmtNum(bom.paintLitersTwoCoats, 1)}
                    </td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">Норма 0,12 л/м² на слой × 2</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">4.1</td>
                    <td className="py-1.5 font-medium">Дверные блоки ({doorsOpt?.title ?? 'комплект'})</td>
                    <td className="py-1.5">шт.</td>
                    <td className="py-1.5 text-right tabular-nums">{bom.doorsTotalCount}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{bom.doorsTotalCount}</td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">Включая входную дверь</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">4.2</td>
                    <td className="py-1.5 font-medium">Оконные блоки по фасаду</td>
                    <td className="py-1.5">шт.</td>
                    <td className="py-1.5 text-right tabular-nums">{bom.windowsTotalCount}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{bom.windowsTotalCount}</td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">См. лист 5</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">5.1</td>
                    <td className="py-1.5 font-medium">Кухонный гарнитур ({kitchenLayoutOpt?.title ?? 'проект'})</td>
                    <td className="py-1.5">пог. м</td>
                    <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.kitchenLength, 2)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{fmtNum(bom.kitchenLength, 2)}</td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">Фасады: {kitchenFrontsOpt?.title}</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">5.2</td>
                    <td className="py-1.5 font-medium">Столешница рабочей зоны</td>
                    <td className="py-1.5">пог. м</td>
                    <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.worktopLength, 2)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{fmtNum(bom.worktopLength, 2)}</td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">Без колонны холодильника</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[#586574]">5.3</td>
                    <td className="py-1.5 font-medium">Кухонный фартук (высота 0,55 м)</td>
                    <td className="py-1.5">м²</td>
                    <td className="py-1.5 text-right tabular-nums">{fmtNum(bom.apronArea, 2)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{fmtNum(bom.apronArea, 2)}</td>
                    <td className="py-1.5 pl-3 text-[10px] text-[#586574]">По длине столешницы</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="col-span-4 flex flex-col justify-between gap-3">
              <div className="rounded-lg border border-[#E2E0DA] bg-[#F7F6F3] p-3">
                <div className="mb-1.5 text-[12px] font-semibold text-[#0D1B2A]">Итоговые показатели</div>
                <dl className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <dt className="text-[#586574]">Площадь пола (всего)</dt>
                    <dd className="font-semibold tabular-nums">{fmtNum(bom.totalFloorArea, 1)} м²</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#586574]">Окраска стен (нетто)</dt>
                    <dd className="font-semibold tabular-nums">{fmtNum(bom.wallPaintAreaNet, 1)} м²</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#586574]">Краска в 2 слоя</dt>
                    <dd className="font-semibold tabular-nums text-[#1E5FA8]">{fmtNum(bom.paintLitersTwoCoats, 1)} л</dd>
                  </div>
                  <div className="flex justify-between border-t border-[#E2E0DA] pt-1.5">
                    <dt className="text-[#586574]">Сметная стоимость</dt>
                    <dd className="font-semibold tabular-nums text-[#0D1B2A]">{formatPrice(price.total)}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-lg border border-[#E2E0DA] p-3 text-[10px] leading-relaxed text-[#586574]">
                <div className="mb-1 font-semibold text-[#0D1B2A]">Примечания к ведомости</div>
                <p>
                  Объёмы материалов вычислены автоматически по 3D-геометрии выбранной планировки. При наличии высокой
                  колонны в основном ряду кухни длина столешницы и фартука уменьшена на один модуль холодильника.
                  Точный раскрой плитки и доски уточняется после контрольного замера объекта.
                </p>
              </div>
            </div>
          </div>
        </SheetFrame>
      </div>
    </div>
  )
}
