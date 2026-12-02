import { useState } from 'react'
import { options } from '../../config'
import { SERVICE_DIRECTIONS, TURNKEY_INCLUDES, WORK_STAGES } from '../../data/bureauData'
import { formatSurcharge, packagePrice } from '../../lib/price'
import { useConfigStore } from '../../store/configStore'
import { Swatch } from '../OptionCard'
import { CheckIcon } from '../icons'

export function ServicesPage() {
  const openPreset = useConfigStore((s) => s.openPreset)
  const navigate = useConfigStore((s) => s.navigate)
  const openConsult = useConfigStore((s) => s.openConsult)

  const [selectedPkgId, setSelectedPkgId] = useState(options.packages[1]?.id ?? options.packages[0].id)
  const activePkg = options.packages.find((p) => p.id === selectedPkgId) ?? options.packages[0]

  const findOpt = (group: 'floor' | 'walls' | 'doors', id: string) =>
    options.groups[group].options.find((o) => o.id === id)

  return (
    <>
      {/* Header */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="max-w-3xl">
            <div className="text-xs font-medium text-accent">Услуги, пакеты и регламент</div>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-5xl">
              Что входит в ремонт под ключ за 14 недель
            </h1>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Мы объединяем проектирование, закупку материалов, строительные работы и установку кухни в один договор с
              фиксированной сметой.
            </p>
          </div>

          {/* Turnkey includes grid */}
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TURNKEY_INCLUDES.map((item, idx) => (
              <div key={item.title} className="rounded-2xl border border-line bg-white p-6">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium tabular-nums text-accent">0{idx + 1}</span>
                  <CheckIcon width="16" height="16" strokeWidth="1.5" className="text-accent" />
                </div>
                <h2 className="mt-3 text-lg font-semibold text-ink">{item.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Finish Packages Comparison */}
      <section className="border-b border-line bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="text-xs font-medium text-accent">01 · Пакеты отделки</div>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                Сравнение трёх базовых палитр
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted">
              Любой пакет можно применить в один клик на шаге «Отделка», а затем заменить отдельные материалы в
              3D-конфигураторе.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {options.packages.map((pkg) => {
              const price = packagePrice(options, pkg)
              const floorOpt = findOpt('floor', pkg.floor)
              const wallsOpt = findOpt('walls', pkg.walls)
              const doorsOpt = findOpt('doors', pkg.doors)
              const isSelected = pkg.id === activePkg.id

              return (
                <div
                  key={pkg.id}
                  onClick={() => setSelectedPkgId(pkg.id)}
                  className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-6 transition-colors duration-150 ${
                    isSelected
                      ? 'border-accent bg-accent-soft/25 ring-1 ring-accent'
                      : 'border-line bg-surface hover:border-navy/35'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-xl font-semibold text-ink">Пакет «{pkg.title}»</h3>
                        <p className="mt-1 text-sm text-muted">{pkg.description}</p>
                      </div>
                      <span className="shrink-0 rounded-lg border border-line bg-white px-3 py-1 text-xs font-semibold tabular-nums text-ink">
                        {formatSurcharge(price)}
                      </span>
                    </div>

                    <div className="mt-6 space-y-3">
                      {[
                        { label: 'Пол', opt: floorOpt },
                        { label: 'Стены', opt: wallsOpt },
                        { label: 'Двери', opt: doorsOpt },
                      ].map(
                        ({ label, opt }) =>
                          opt && (
                            <div
                              key={label}
                              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white p-3"
                            >
                              <div className="flex items-center gap-3">
                                <Swatch color={opt.color} texture={opt.texture} className="size-10" />
                                <div>
                                  <div className="text-xs text-muted">{label}</div>
                                  <div className="text-sm font-medium text-ink">{opt.title}</div>
                                  {opt.description && <div className="text-xs text-muted">{opt.description}</div>}
                                </div>
                              </div>
                              <div className="text-xs font-medium tabular-nums text-muted">
                                {formatSurcharge(opt.price)}
                              </div>
                            </div>
                          ),
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      openPreset('two-room-55', 'open', pkg.id)
                    }}
                    className={`mt-6 w-full cursor-pointer rounded-lg px-4 py-3 text-sm font-medium transition-colors duration-150 ${
                      isSelected
                        ? 'bg-navy text-white hover:bg-navy-light'
                        : 'border border-line bg-white text-ink hover:border-navy/40'
                    }`}
                  >
                    Примерить в 3D
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 5-Stage Timeline */}
      <section className="bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-accent">02 · Этапы работы</div>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
              Пять шагов к готовой квартире за 14 недель
            </h2>
          </div>

          <div className="mt-10 space-y-4">
            {WORK_STAGES.map((stage) => (
              <div
                key={stage.index}
                className="grid grid-cols-1 gap-4 rounded-2xl border border-line bg-white p-6 lg:grid-cols-12 lg:items-center"
              >
                <div className="flex items-center gap-4 lg:col-span-4">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-navy text-sm font-semibold tabular-nums text-white">
                    {stage.index}
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-ink">{stage.title}</h3>
                    <span className="text-xs font-medium text-accent">{stage.duration}</span>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-muted lg:col-span-5">{stage.description}</p>
                <div className="rounded-lg border border-line bg-surface px-3.5 py-2.5 text-xs lg:col-span-3">
                  <div className="text-muted">Результат этапа</div>
                  <div className="mt-0.5 font-medium text-ink">{stage.deliverable}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Dark B2B & Client Directions Section */}
      <section className="bg-navy text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="text-xs font-medium text-white/75">03 · Форматы работы и B2B</div>
              <h2 className="mt-2 max-w-2xl text-2xl font-semibold tracking-[-0.02em] sm:text-4xl">
                Решения для частных заказчиков, инвесторов и девелоперов
              </h2>
            </div>
            <button
              type="button"
              onClick={() => openConsult('B2B / партнёрство с девелопером')}
              className="cursor-pointer self-start rounded-lg bg-white px-5 py-3 text-sm font-medium text-navy transition-colors duration-150 hover:bg-surface lg:self-auto"
            >
              Запросить B2B-презентацию
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {SERVICE_DIRECTIONS.map((dir) => (
              <div key={dir.index} className="flex flex-col justify-between rounded-2xl border border-white/15 bg-white/[0.03] p-6">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium tabular-nums text-muted-dark">{dir.index}</span>
                    <span className="text-xs text-muted-dark">{dir.audience}</span>
                  </div>
                  <h3 className="mt-3 text-xl font-semibold text-white">{dir.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-dark">{dir.description}</p>
                  <ul className="mt-5 space-y-2 border-t border-white/10 pt-4">
                    {dir.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2 text-xs leading-relaxed text-white/85">
                        <CheckIcon width="14" height="14" strokeWidth="1.5" className="mt-0.5 shrink-0 text-white/75" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    dir.index === '03'
                      ? openConsult('Интеграция 3D-конфигуратора для девелопера')
                      : navigate('catalog')
                  }
                  className="mt-6 w-full cursor-pointer rounded-lg border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-white/10"
                >
                  {dir.ctaLabel}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
