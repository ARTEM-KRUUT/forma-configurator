import { useState } from 'react'
import { apartmentList } from '../../config'
import { BUREAU_STATS, PORTFOLIO_PROJECTS, type PortfolioProject } from '../../data/bureauData'
import { formatArea, formatPrice } from '../../lib/price'
import { HeroShowcase3D } from '../../scene/HeroShowcase3D'
import { useConfigStore } from '../../store/configStore'
import { ArrowLeftIcon } from '../icons'
import { PlanSvg } from '../PlanSvg'
import { ProjectModal } from './ProjectModal'

const HOME_DIRECTIONS = [
  {
    index: '01',
    title: 'Частные интерьеры',
    text: 'Берём на себя весь цикл для новостроек: рабочие чертежи, закупку материалов, ремонт и авторский надзор по твёрдому графику.',
  },
  {
    index: '02',
    title: 'Форматы квартир S, M и L',
    text: 'Три продуманные линейки планировок и отделки, которые настраиваются в 3D за пять шагов.',
  },
  {
    index: '03',
    title: 'Продукты для девелоперов',
    text: 'Веб-конфигуратор на базе JSON-схем для отделов продаж, шоурумов и онлайн-витрин жилых комплексов.',
  },
]

const APARTMENT_CARD_TITLES: Record<string, string> = {
  'three-room-82': '3-комнатная квартира',
}

export function HomePage() {
  const navigate = useConfigStore((s) => s.navigate)
  const selectApartment = useConfigStore((s) => s.selectApartment)
  const openConsult = useConfigStore((s) => s.openConsult)

  const [activeProject, setActiveProject] = useState<PortfolioProject | null>(null)
  const featuredProjects = PORTFOLIO_PROJECTS.slice(0, 3)

  return (
    <>
      {/* Hero Section */}
      <section className="bg-surface">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-16">
          <div className="lg:col-span-5">
            <div className="text-xs font-medium text-muted">Архитектурное бюро, Москва</div>

            <h1 className="mt-4 text-3xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-5xl">
              Архитектура жилого пространства в точном масштабе
            </h1>

            <p className="mt-5 text-base leading-relaxed text-muted sm:text-[17px]">
              Проектируем квартиры в новостройках и делаем ремонт под ключ. Выбираете планировку и отделку в 3D,
              фиксируете цену в договоре и через 14 недель получаете ключи.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('catalog')}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-navy px-5 py-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-light"
              >
                Собрать квартиру в 3D
                <ArrowLeftIcon width="16" height="16" strokeWidth="1.5" className="rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => navigate('portfolio')}
                className="inline-flex cursor-pointer items-center rounded-lg border border-line bg-white px-5 py-3 text-sm font-medium text-ink transition-colors duration-150 hover:border-navy/40"
              >
                Смотреть портфолио
              </button>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-line pt-6">
              <div>
                <div className="text-xl font-semibold tabular-nums tracking-[-0.02em] text-ink sm:text-2xl">120+</div>
                <div className="mt-1 text-xs leading-snug text-muted">готовых квартир</div>
              </div>
              <div>
                <div className="text-xl font-semibold tabular-nums tracking-[-0.02em] text-ink sm:text-2xl">14 недель</div>
                <div className="mt-1 text-xs leading-snug text-muted">ремонт под ключ</div>
              </div>
              <div>
                <div className="text-xl font-semibold tabular-nums tracking-[-0.02em] text-ink sm:text-2xl">100%</div>
                <div className="mt-1 text-xs leading-snug text-muted">фиксация сметы</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <HeroShowcase3D className="h-[460px] w-full overflow-hidden rounded-2xl border border-line sm:h-[520px] lg:h-[560px]" />
          </div>
        </div>
      </section>

      {/* Dark Philosophy & Stats Band */}
      <section className="bg-navy text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="text-xs font-medium text-white/75">01 · Система бюро</div>
              <h2 className="mt-2 max-w-2xl text-2xl font-semibold tracking-[-0.02em] sm:text-4xl">
                Точная планировка, предсказуемая смета и никакой лишней декоративности
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted-dark">
              Мы перенесли архитектурное макетирование в браузер: объём, свет, материалы и бюджет сводятся в одной
              модели до начала ремонта.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 border-y border-white/15 sm:grid-cols-2 lg:grid-cols-4">
            {BUREAU_STATS.map((stat, idx) => (
              <div
                key={stat.index}
                className={`py-7 sm:px-6 ${idx > 0 ? 'border-t border-white/15 sm:border-t-0' : ''} ${
                  idx % 2 === 1 ? 'sm:border-l sm:border-white/15' : ''
                } ${idx >= 2 ? 'sm:border-t lg:border-t-0' : ''} ${idx > 0 ? 'lg:border-l lg:border-white/15' : 'lg:pl-0'}`}
              >
                <div className="text-xs font-medium tabular-nums text-muted-dark">{stat.index}</div>
                <div className="mt-3 text-3xl font-semibold tabular-nums tracking-[-0.02em] text-white">
                  {stat.value}
                </div>
                <div className="mt-1 text-sm font-medium text-white">{stat.label}</div>
                <p className="mt-2 text-xs leading-relaxed text-muted-dark">{stat.detail}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {HOME_DIRECTIONS.map((dir) => (
              <div key={dir.index} className="rounded-xl border border-white/12 bg-white/[0.03] p-6">
                <div className="text-xs font-medium tabular-nums text-muted-dark">{dir.index}</div>
                <h3 className="mt-3 text-lg font-semibold text-white">{dir.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-dark">{dir.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modular S / M / L Formats Section */}
      <section className="bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="text-xs font-medium text-accent">02 · Форматы квартир</div>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                Форматы S, M и L с настройкой в 3D
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('catalog')}
              className="inline-flex cursor-pointer items-center gap-2 self-start text-sm font-medium text-accent transition-colors duration-150 hover:underline sm:self-auto"
            >
              Перейти в каталог квартир
              <ArrowLeftIcon width="16" height="16" strokeWidth="1.5" className="rotate-180" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {apartmentList.map((apt) => (
              <article
                key={apt.id}
                className="flex flex-col justify-between rounded-2xl border border-line bg-white p-6 transition-colors duration-150 hover:border-navy/35"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-muted">{apt.code ?? apt.title}</span>
                    <span className="font-medium tabular-nums text-ink">{formatArea(apt.area)}</span>
                  </div>

                  <h3 className="mt-4 text-xl font-semibold tracking-[-0.01em] text-ink">
                    {APARTMENT_CARD_TITLES[apt.id] ?? apt.title}
                  </h3>
                  {apt.subtitle && <p className="mt-1.5 text-sm leading-relaxed text-muted">{apt.subtitle}</p>}

                  <div className="mt-5 flex h-44 items-center justify-center rounded-xl border border-line bg-surface p-4">
                    <PlanSvg apartment={apt} layout={apt.layouts[0]} className="h-full w-full" />
                  </div>

                  <div className="mt-4 space-y-1.5 border-t border-line pt-4 text-xs text-muted">
                    <div className="flex items-center justify-between">
                      <span>Планировки</span>
                      <span className="font-medium text-ink">{apt.layouts.length} варианта</span>
                    </div>
                    <div className="text-ink/85">{apt.layouts.map((l) => l.title).join(' · ')}</div>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-5">
                  <div>
                    <div className="text-xs text-muted">База под ключ</div>
                    <div className="text-lg font-semibold tabular-nums text-ink">от {formatPrice(apt.basePrice)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectApartment(apt.id)}
                    className="cursor-pointer rounded-lg bg-navy px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-light"
                  >
                    Собрать в 3D
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Selected Portfolio Grid */}
      <section className="border-y border-line bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="text-xs font-medium text-accent">03 · Готовые объекты</div>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                Избранное портфолио бюро
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('portfolio')}
              className="inline-flex cursor-pointer items-center gap-2 self-start rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-navy/40 sm:self-auto"
            >
              Все 6 проектов бюро
              <ArrowLeftIcon width="16" height="16" strokeWidth="1.5" className="rotate-180" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {featuredProjects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => setActiveProject(project)}
                className="flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition-colors duration-150 hover:border-navy/40"
              >
                <div className="aspect-16/10 w-full overflow-hidden bg-white">
                  <img src={project.image} alt={project.title} className="h-full w-full object-cover" />
                </div>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span className="font-medium">FORMA {project.category}</span>
                      <span className="tabular-nums">{project.year}</span>
                    </div>
                    <h3 className="mt-3 text-lg font-semibold text-ink">{project.title}</h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">{project.summary}</p>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-line pt-3.5 text-xs">
                    <span className="font-medium tabular-nums text-muted">{formatArea(project.area)}</span>
                    <span className="font-semibold tabular-nums text-ink">{formatPrice(project.budget)}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA Band */}
      <section className="bg-navy text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-4 py-14 sm:px-6 lg:flex-row lg:items-center lg:px-8 lg:py-16">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-white/75">04 · Старт работы</div>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
              Рассчитайте проект в 3D или обсудите свою планировку с архитектором
            </h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('catalog')}
              className="cursor-pointer rounded-lg bg-white px-5 py-3 text-sm font-medium text-navy transition-colors duration-150 hover:bg-surface"
            >
              Собрать квартиру в 3D
            </button>
            <button
              type="button"
              onClick={() => openConsult('Консультация с главной страницы')}
              className="cursor-pointer rounded-lg border border-white/25 bg-white/5 px-5 py-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-white/10"
            >
              Обсудить свою планировку
            </button>
          </div>
        </div>
      </section>

      <ProjectModal project={activeProject} onClose={() => setActiveProject(null)} />
    </>
  )
}
