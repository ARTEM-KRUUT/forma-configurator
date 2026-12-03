import { apartmentList } from '../config'
import { formatArea, formatPrice } from '../lib/price'
import { useConfigStore, type SitePage } from '../store/configStore'
import { ArrowLeftIcon, BrandMark } from './icons'
import { PlanSvg } from './PlanSvg'

function layoutCountText(count: number): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return `${count} вариант планировки`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} варианта планировки`
  return `${count} вариантов планировки`
}

const FEATURES = [
  {
    title: '3 режима камеры без потери ориентации',
    text: 'Чертёжный план сверху, круговой обзор с автоматическим срезом ближних стен и прогулка на уровне глаз.',
  },
  {
    title: 'Пакеты отделки и точечная настройка',
    text: 'Начните с готового стилевого решения FORMA и при желании замените пол, стены, двери или кухню.',
  },
  {
    title: 'Прозрачная смета ремонта под ключ',
    text: 'Стоимость проекта, планировки и материалов сразу суммируется и выгружается в PDF.',
  },
]

const NAV_LINKS: { page: SitePage; label: string }[] = [
  { page: 'home', label: 'Главная' },
  { page: 'portfolio', label: 'Проекты' },
  { page: 'services', label: 'Услуги' },
]

/** Каталог квартир архитектурного бюро FORMA. */
export function CatalogScreen() {
  const page = useConfigStore((s) => s.page)
  const navigate = useConfigStore((s) => s.navigate)
  const selectApartment = useConfigStore((s) => s.selectApartment)
  const customApartments = useConfigStore((s) => s.customApartments)
  const removeCustomApartment = useConfigStore((s) => s.removeCustomApartment)
  const openConsult = useConfigStore((s) => s.openConsult)

  const customIds = new Set(customApartments.map((a) => a.id))
  const allApartments = [...apartmentList, ...customApartments]

  return (
    <div className="h-dvh w-full overflow-y-auto bg-surface text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex cursor-pointer items-center gap-2 text-left"
            >
              <BrandMark className="text-navy" />
              <span className="text-[15px] font-semibold text-navy">FORMA</span>
            </button>
            <span className="hidden h-4 w-px bg-line sm:inline-block" aria-hidden="true" />
            <span className="hidden truncate text-[13px] text-muted sm:inline">
              Выбор квартиры
            </span>
          </div>

          <nav aria-label="Навигация по сайту" className="flex items-center gap-1 sm:gap-2">
            {NAV_LINKS.map((item) => (
              <button
                key={item.page}
                type="button"
                onClick={() => navigate(item.page)}
                aria-current={page === item.page ? 'page' : undefined}
                className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => openConsult('Каталог квартир FORMA')}
              className="hidden cursor-pointer rounded-lg border border-line bg-white px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:border-accent hover:text-accent sm:inline-flex"
            >
              Консультация
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="mb-3 inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-muted transition-colors hover:text-ink"
            >
              <ArrowLeftIcon width="15" height="15" />
              Вернуться на главную FORMA
            </button>
            <h1 className="text-2xl font-semibold text-navy sm:text-3xl">
              Выберите квартиру для расчёта в 3D
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">
              Сравните варианты планировки, подберите отделку и кухню, оцените интерьер в 3D
              из любой комнаты и получите смету ремонта под ключ.
            </p>
          </div>
        </div>

        <section aria-label="Доступные квартиры" className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {allApartments.map((apt) => {
            const firstLayout = apt.layouts[0]
            const firstKitchen = firstLayout
              ? (firstLayout.kitchen.linear ?? Object.values(firstLayout.kitchen)[0])
              : undefined
            const isCustom =
              apt.source === 'dxf' || apt.source === 'dwg' || apt.source === 'trace' || customIds.has(apt.id)
            const sourceLabel =
              apt.source === 'dwg' ? 'DWG-чертёж' : apt.source === 'trace' ? 'План-трассировка' : 'DXF-чертёж'
            return (
              <article
                key={apt.id}
                className="flex flex-col rounded-2xl border border-line bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex h-48 w-full items-center justify-center rounded-xl border border-line/70 bg-surface p-4">
                  {firstLayout && (
                    <PlanSvg
                      apartment={apt}
                      layout={firstLayout}
                      kitchenRuns={firstKitchen?.runs}
                      padding={0.45}
                      className="h-full w-full"
                    />
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-1.5 text-[12px]">
                  {isCustom ? (
                    <span className="rounded-md bg-navy px-2 py-0.5 font-medium text-white">
                      {sourceLabel}
                    </span>
                  ) : (
                    apt.code && (
                      <span className="rounded-md bg-navy px-2 py-0.5 font-medium text-white">
                        {apt.code}
                      </span>
                    )
                  )}
                  {apt.floorInfo && (
                    <span className="rounded-md bg-surface px-2 py-0.5 font-medium text-ink">
                      {apt.floorInfo}
                    </span>
                  )}
                  <span className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent">
                    {layoutCountText(apt.layouts.length)}
                  </span>
                </div>

                <h2 className="mt-3 text-xl font-semibold leading-tight text-ink">
                  {apt.title}, {formatArea(apt.area)}
                </h2>
                {apt.subtitle && <p className="mt-1 text-[13px] leading-snug text-muted">{apt.subtitle}</p>}

                <div className="mb-5 mt-3 flex flex-wrap gap-1.5">
                  {apt.layouts.map((l) => (
                    <span
                      key={l.id}
                      className="rounded-lg border border-line bg-surface/60 px-2.5 py-1 text-[12px] text-ink"
                    >
                      {l.title}
                    </span>
                  ))}
                </div>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <div>
                    <span className="block text-[11px] text-muted">Ремонт под ключ</span>
                    <span className="text-lg font-semibold tabular-nums text-ink">
                      от {formatPrice(apt.basePrice)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {isCustom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          removeCustomApartment(apt.id)
                        }}
                        className="h-11 shrink-0 cursor-pointer rounded-lg border border-line bg-white px-3 text-[13px] font-medium text-muted transition-colors hover:border-red-300 hover:text-red-700"
                      >
                        Удалить
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => selectApartment(apt.id)}
                      className="h-11 shrink-0 cursor-pointer rounded-lg bg-navy px-4 text-[14px] font-medium text-white transition-colors hover:bg-navy-light"
                    >
                      Собрать в 3D
                    </button>
                  </div>
                </div>
              </article>
            )
          })}

          <article
            onClick={() => navigate('import')}
            className="flex cursor-pointer flex-col rounded-2xl border border-dashed border-accent/45 bg-white p-5 transition-colors hover:border-accent hover:bg-accent-soft/20"
          >
            <div className="flex h-48 w-full flex-col items-center justify-center rounded-xl border border-line/70 bg-surface p-4 text-center">
              <div className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-xl font-medium text-accent">
                +
              </div>
              <div className="mt-3 text-[13px] font-medium text-ink">Собственная планировка</div>
              <div className="mt-1 text-[12px] text-muted">DWG / DXF из AutoCAD или трассировка плана</div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-1.5 text-[12px]">
              <span className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent">
                Импорт чертежа
              </span>
              <span className="rounded-md bg-surface px-2 py-0.5 font-medium text-muted">
                DWG / DXF / PNG / JPG
              </span>
            </div>

            <h2 className="mt-3 text-xl font-semibold leading-tight text-ink">
              + Загрузить свой чертёж (DWG / DXF / план)
            </h2>
            <p className="mt-1 text-[13px] leading-snug text-muted">
              Загрузите бинарный DWG, DXF или обведите готовый план помещения, чтобы собрать 3D-модель, смету и альбом чертежей.
            </p>

            <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
              <div>
                <span className="block text-[11px] text-muted">Индивидуальный проект</span>
                <span className="text-[14px] font-medium text-ink">Расчёт по вашим размерам</span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  navigate('import')
                }}
                className="h-11 shrink-0 cursor-pointer rounded-lg bg-accent px-4 text-[14px] font-medium text-white transition-colors hover:bg-accent-dark"
              >
                Загрузить
              </button>
            </div>
          </article>
        </section>

        <section
          aria-label="Возможности конфигуратора"
          className="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-line bg-white p-5 md:grid-cols-3"
        >
          {FEATURES.map((item) => (
            <div key={item.title}>
              <h3 className="text-[14px] font-semibold text-ink">{item.title}</h3>
              <p className="mt-1 text-[13px] leading-snug text-muted">{item.text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  )
}
