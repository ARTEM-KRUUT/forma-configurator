import { useEffect, useRef, useState, type ReactNode } from 'react'
import { apartmentList } from '../../config'
import { formatArea, formatPrice } from '../../lib/price'
import { useConfigStore, type SitePage } from '../../store/configStore'
import { BrandMark, CloseIcon, MenuIcon } from '../icons'

const NAV_ITEMS: { page: SitePage; label: string }[] = [
  { page: 'home', label: 'Главная' },
  { page: 'portfolio', label: 'Портфолио' },
  { page: 'services', label: 'Услуги и этапы' },
  { page: 'import', label: 'Импорт чертежа' },
  { page: 'studio', label: 'О бюро' },
  { page: 'contacts', label: 'Контакты' },
]

const FOOTER_APARTMENT_LABELS: Record<string, string> = {
  'studio-30': 'Студия',
  'two-room-55': '2-комнатная',
  'three-room-82': '3-комнатная',
}

export function SiteLayout({ children }: { children: ReactNode }) {
  const page = useConfigStore((s) => s.page)
  const navigate = useConfigStore((s) => s.navigate)
  const selectApartment = useConfigStore((s) => s.selectApartment)
  const openConsult = useConfigStore((s) => s.openConsult)

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMobileMenuOpen(false)
    scrollRef.current?.scrollTo({ top: 0 })
  }, [page])

  const handleNav = (target: SitePage) => {
    setMobileMenuOpen(false)
    navigate(target)
  }

  return (
    <div ref={scrollRef} className="h-dvh w-full overflow-y-auto bg-surface text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/88 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="flex shrink-0 cursor-pointer items-center gap-3 text-left"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-navy text-white">
              <BrandMark width="18" height="18" strokeWidth="1.5" />
            </span>
            <span>
              <span className="block text-[17px] font-semibold leading-none tracking-[-0.02em] text-ink">FORMA</span>
              <span className="mt-0.5 block text-[11px] font-normal text-muted">Архитектурное бюро</span>
            </span>
          </button>

          <nav aria-label="Основная навигация" className="hidden items-center gap-4 xl:gap-6 lg:flex">
            {NAV_ITEMS.map((item) => {
              const active = page === item.page
              return (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => handleNav(item.page)}
                  className={`relative flex h-16 shrink-0 cursor-pointer items-center whitespace-nowrap text-sm font-medium transition-colors duration-150 ${
                    active ? 'text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-accent" aria-hidden="true" />
                  )}
                </button>
              )
            })}
          </nav>

          <div className="hidden items-center gap-4 lg:flex">
            <button
              type="button"
              onClick={() => openConsult()}
              className="cursor-pointer px-2 py-1.5 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink"
            >
              Обсудить проект
            </button>
            <button
              type="button"
              onClick={() => handleNav('catalog')}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-navy px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-light"
            >
              Собрать в 3D
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Закрыть меню' : 'Открыть меню'}
            className="flex size-10 cursor-pointer items-center justify-center rounded-lg border border-line bg-white text-ink transition-colors duration-150 lg:hidden"
          >
            {mobileMenuOpen ? (
              <CloseIcon width="20" height="20" strokeWidth="1.5" />
            ) : (
              <MenuIcon width="20" height="20" strokeWidth="1.5" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-line bg-white px-4 py-4 shadow-lg lg:hidden">
            <nav aria-label="Мобильная навигация" className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const active = page === item.page
                return (
                  <button
                    key={item.page}
                    type="button"
                    onClick={() => handleNav(item.page)}
                    className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors duration-150 ${
                      active ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-surface'
                    }`}
                  >
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </nav>
            <div className="mt-4 grid grid-cols-1 gap-2 border-t border-line pt-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  openConsult()
                }}
                className="cursor-pointer rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-navy/40"
              >
                Обсудить проект
              </button>
              <button
                type="button"
                onClick={() => handleNav('catalog')}
                className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-light"
              >
                Собрать в 3D
              </button>
            </div>
          </div>
        )}
      </header>

      <main>{children}</main>

      <footer className="border-t border-white/10 bg-navy text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <button
                type="button"
                onClick={() => handleNav('home')}
                className="flex cursor-pointer items-center gap-3 text-left"
              >
                <span className="flex size-10 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white">
                  <BrandMark width="20" height="20" strokeWidth="1.5" />
                </span>
                <span>
                  <span className="block text-xl font-semibold leading-none tracking-[-0.02em] text-white">FORMA</span>
                  <span className="mt-1 block text-xs font-normal text-muted-dark">
                    Архитектурное бюро, Москва
                  </span>
                </span>
              </button>
              <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted-dark">
                Проектируем и делаем ремонт под ключ для форматов квартир S, M и L с точным расчётом сметы в
                3D-конфигураторе.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-8 sm:grid-cols-3 lg:col-span-8">
              <div>
                <div className="text-xs font-medium text-muted-dark">Навигация</div>
                <ul className="mt-4 space-y-2.5 text-sm">
                  {NAV_ITEMS.map((item) => (
                    <li key={item.page}>
                      <button
                        type="button"
                        onClick={() => handleNav(item.page)}
                        className="cursor-pointer text-white/85 transition-colors duration-150 hover:text-white"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      onClick={() => handleNav('catalog')}
                      className="cursor-pointer font-medium text-white/75 transition-colors duration-150 hover:text-white"
                    >
                      Собрать квартиру в 3D
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <div className="text-xs font-medium text-muted-dark">Квартиры в 3D</div>
                <ul className="mt-4 space-y-3 text-sm">
                  {apartmentList.map((apt) => (
                    <li key={apt.id}>
                      <button
                        type="button"
                        onClick={() => selectApartment(apt.id)}
                        className="group cursor-pointer text-left"
                      >
                        <span className="block font-medium text-white transition-colors duration-150 group-hover:text-white/75">
                          {FOOTER_APARTMENT_LABELS[apt.id] ?? apt.title} · {formatArea(apt.area)}
                        </span>
                        <span className="block text-xs tabular-nums text-muted-dark">
                          от {formatPrice(apt.basePrice)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="text-xs font-medium text-muted-dark">Офис и контакты</div>
                <ul className="mt-4 space-y-2.5 text-sm text-white/85">
                  <li>Москва, Берсеневская наб., 6, стр. 3</li>
                  <li className="tabular-nums">+7 (495) 128-40-90</li>
                  <li>hello@forma-bureau.ru</li>
                  <li className="pt-1 text-xs text-muted-dark">По будням, 10:00–19:00 · по записи</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-muted-dark sm:flex-row sm:items-center sm:justify-between">
            <span>© 2026 Архитектурное бюро FORMA</span>
            <span>
              Дипломный проект · РТУ МИРЭА, каф. компьютерного дизайна, гр. ТКМО-02-25 · Буряков А. И., науч. рук.
              Мурашкин И. С.
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
