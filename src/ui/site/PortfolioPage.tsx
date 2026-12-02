import { useState } from 'react'
import { PORTFOLIO_PROJECTS, type BureauCategory, type PortfolioProject } from '../../data/bureauData'
import { formatArea, formatPrice } from '../../lib/price'
import { useConfigStore } from '../../store/configStore'
import { ProjectModal } from './ProjectModal'

type FilterKey = 'all' | BureauCategory

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'Все проекты' },
  { key: 'S', label: 'FORMA S · до 35 м²' },
  { key: 'M', label: 'FORMA M · 50–60 м²' },
  { key: 'L', label: 'FORMA L · от 80 м²' },
]

export function PortfolioPage() {
  const navigate = useConfigStore((s) => s.navigate)
  const openConsult = useConfigStore((s) => s.openConsult)

  const [filter, setFilter] = useState<FilterKey>('all')
  const [activeProject, setActiveProject] = useState<PortfolioProject | null>(null)

  const filtered = filter === 'all' ? PORTFOLIO_PROJECTS : PORTFOLIO_PROJECTS.filter((p) => p.category === filter)

  return (
    <>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="text-xs font-medium text-accent">Портфолио · 2025–2026</div>
              <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-5xl">
                Готовые квартиры в Москве
              </h1>
              <p className="mt-4 text-base leading-relaxed text-muted">
                Каждый проект построен на одном из форматов FORMA S, M или L. Откройте любую карточку, чтобы изучить
                решение и перенести палитру в 3D-конфигуратор.
              </p>
            </div>

            <div className="text-sm text-muted">
              Показано объектов:{' '}
              <span className="font-semibold tabular-nums text-ink">{filtered.length}</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Фильтр проектов по формату">
            {FILTERS.map((item) => {
              const active = filter === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(item.key)}
                  className={`cursor-pointer rounded-lg border px-4 py-2 text-xs font-medium transition-colors duration-150 sm:text-sm ${
                    active
                      ? 'border-navy bg-navy text-white'
                      : 'border-line bg-white text-ink hover:border-navy/40'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((project) => (
              <article
                key={project.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-colors duration-150 hover:border-navy/40"
              >
                <button
                  type="button"
                  onClick={() => setActiveProject(project)}
                  className="flex flex-1 cursor-pointer flex-col text-left"
                >
                  <div className="aspect-16/10 w-full overflow-hidden bg-white">
                    <img src={project.image} alt={project.title} className="h-full w-full object-cover" />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-6">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-muted">
                        <span className="font-medium">FORMA {project.category}</span>
                        <span className="tabular-nums">{project.year}</span>
                      </div>
                      <h2 className="mt-3 text-xl font-semibold tracking-[-0.01em] text-ink">{project.title}</h2>
                      <p className="mt-1 text-xs text-muted">{project.location}</p>
                      <p className="mt-3 text-sm leading-relaxed text-muted">{project.summary}</p>
                    </div>
                    <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
                      <div>
                        <div className="text-xs text-muted">Площадь</div>
                        <div className="text-sm font-semibold tabular-nums text-ink">{formatArea(project.area)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-muted">Под ключ</div>
                        <div className="text-sm font-semibold tabular-nums text-ink">{formatPrice(project.budget)}</div>
                      </div>
                    </div>
                  </div>
                </button>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-navy text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-12 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.02em]">
              Хотите собрать свою комбинацию планировки и материалов?
            </h2>
            <p className="mt-1.5 text-sm text-muted-dark">
              Выберите квартиру в 3D-конфигураторе и сразу увидите расчёт стоимости
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('catalog')}
              className="cursor-pointer rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-navy transition-colors duration-150 hover:bg-surface"
            >
              Собрать квартиру в 3D
            </button>
            <button
              type="button"
              onClick={() => openConsult('Запрос после просмотра портфолио')}
              className="cursor-pointer rounded-lg border border-white/25 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-white/10"
            >
              Поговорить с архитектором
            </button>
          </div>
        </div>
      </section>

      <ProjectModal project={activeProject} onClose={() => setActiveProject(null)} />
    </>
  )
}
