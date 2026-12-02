import { useEffect, useRef, useState } from 'react'
import { getApartment, options, steps } from '../config'
import { calcPrice, formatArea, formatPrice, formatSurcharge } from '../lib/price'
import { useConfigStore } from '../store/configStore'
import { ArrowLeftIcon, BrandMark, CheckIcon, ChevronIcon } from './icons'
import { STEP_COMPONENTS } from './steps'

function usePrice() {
  const apartmentId = useConfigStore((s) => s.apartmentId)
  const selection = useConfigStore((s) => s.selection)
  const apartment = getApartment(apartmentId)
  return { apartment, price: calcPrice(apartment, options, selection) }
}

/** Прогресс по шагам. Любой шаг доступен по нажатию, в том числе пройденные. */
export function StepProgress() {
  const stepIndex = useConfigStore((s) => s.stepIndex)
  const maxStep = useConfigStore((s) => s.maxStep)
  const goToStep = useConfigStore((s) => s.goToStep)
  return (
    <nav aria-label="Шаги настройки">
      <ol className="flex">
        {steps.map((step, i) => {
          const current = i === stepIndex
          const done = i < stepIndex || (i <= maxStep && !current)
          return (
            <li key={step.id} className="relative flex-1">
              {i > 0 && (
                <span
                  className={`absolute left-[calc(-50%+18px)] right-[calc(50%+18px)] top-[18px] h-px -translate-y-1/2 ${
                    i <= maxStep ? 'bg-accent' : 'bg-line'
                  }`}
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                onClick={() => goToStep(i, 'progress')}
                aria-current={current ? 'step' : undefined}
                className="relative z-10 flex w-full cursor-pointer flex-col items-center gap-1 rounded-lg pb-1 pt-1"
              >
                <span
                  className={`flex size-7 items-center justify-center rounded-full border text-[13px] font-semibold ${
                    current
                      ? 'border-accent bg-accent text-white'
                      : done
                        ? 'border-accent bg-white text-accent'
                        : 'border-line bg-white text-muted'
                  }`}
                >
                  {done ? <CheckIcon width="14" height="14" /> : i + 1}
                </span>
                <span className={`text-[11px] leading-tight ${current ? 'font-semibold text-ink' : 'text-muted'}`}>
                  {step.short}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** Содержимое текущего шага. */
export function StepBody() {
  const stepIndex = useConfigStore((s) => s.stepIndex)
  const step = steps[stepIndex]
  const Content = STEP_COMPONENTS[step.id]
  const ref = useRef<HTMLDivElement>(null)

  // при смене шага прокручиваем панель в начало
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 })
  }, [stepIndex])

  return (
    <div ref={ref} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 pt-1 md:px-4">
      <h2 className="text-xl font-semibold leading-tight">{step.title}</h2>
      <p className="mb-4 mt-1 text-[13px] leading-snug text-muted">{step.hint}</p>
      <Content />
    </div>
  )
}

/** Итоговая цена. Мигает акцентным цветом при пересчёте. */
export function PriceTotal({ className = 'text-2xl' }: { className?: string }) {
  const { price } = usePrice()
  const [flash, setFlash] = useState(false)
  const prev = useRef(price.total)
  useEffect(() => {
    if (prev.current === price.total) return
    prev.current = price.total
    setFlash(true)
    const timer = window.setTimeout(() => setFlash(false), 700)
    return () => window.clearTimeout(timer)
  }, [price.total])
  return (
    <span
      aria-live="polite"
      className={`${className} font-semibold tabular-nums transition-colors duration-300 ${flash ? 'text-accent' : 'text-ink'}`}
    >
      {formatPrice(price.total)}
    </span>
  )
}

export function PriceBreakdown() {
  const { price } = usePrice()
  return (
    <ul className="mt-2 space-y-1 border-t border-line pt-2 text-[13px]">
      {price.lines.map((line) => (
        <li key={line.key} className="flex justify-between gap-3">
          <span className="min-w-0 truncate text-muted">
            {line.label}: <span className="text-ink">{line.value}</span>
          </span>
          <span className={`shrink-0 tabular-nums ${line.price === 0 ? 'text-muted' : ''}`}>
            {line.key === 'base' ? formatPrice(line.price) : formatSurcharge(line.price)}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Цена с расшифровкой и кнопки перехода между шагами. compact — одна строка для телефона. */
export function PanelFooter({ defaultOpen, compact }: { defaultOpen: boolean; compact?: boolean }) {
  const { apartment, price } = usePrice()
  const stepIndex = useConfigStore((s) => s.stepIndex)
  const goToStep = useConfigStore((s) => s.goToStep)
  const [open, setOpen] = useState(defaultOpen)
  const last = stepIndex === steps.length - 1

  const toggle = (
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      aria-expanded={open}
      className={`flex cursor-pointer text-left ${
        compact ? 'min-w-0 flex-1 flex-col' : 'w-full items-end justify-between gap-3'
      }`}
    >
      {compact ? (
        <>
          <span className="flex items-center gap-0.5 text-[12px] text-accent">
            Итого, подробнее
            <ChevronIcon width="14" height="14" className={`transition-transform ${open ? '' : 'rotate-180'}`} />
          </span>
          <PriceTotal className="text-lg leading-tight" />
        </>
      ) : (
        <>
          <span>
            <span className="block text-[12px] text-muted">Итого</span>
            <PriceTotal />
          </span>
          <span className="flex min-h-9 items-center gap-1 text-[13px] text-accent">
            Из чего складывается
            <ChevronIcon width="16" height="16" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </span>
        </>
      )}
    </button>
  )

  const nav = (
    <>
      {stepIndex > 0 && (
        <button
          type="button"
          onClick={() => goToStep(stepIndex - 1, 'back')}
          className={`h-11 shrink-0 cursor-pointer rounded-lg border border-line text-[14px] font-medium transition-colors hover:border-muted/60 ${
            compact ? 'px-3' : 'px-5'
          }`}
        >
          Назад
        </button>
      )}
      {last && (
        <button
          type="button"
          onClick={() => window.print()}
          className={`h-11 cursor-pointer rounded-lg border border-line bg-white text-[14px] font-medium text-ink transition-colors hover:border-navy/40 ${
            compact ? 'shrink-0 px-3' : 'flex-1 px-4'
          }`}
        >
          Скачать смету (PDF)
        </button>
      )}
      {!last && (
        <button
          type="button"
          onClick={() => goToStep(stepIndex + 1, 'next')}
          className={`h-11 cursor-pointer rounded-lg bg-navy text-[14px] font-medium text-white transition-colors hover:bg-navy-light ${
            compact ? 'shrink-0 px-5' : 'flex-1'
          }`}
        >
          {compact ? 'Далее' : `Далее: ${steps[stepIndex + 1].short.toLowerCase()}`}
        </button>
      )}
    </>
  )

  if (compact) {
    return (
      <div className="border-t border-line bg-white px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
        {open && (
          <div className="mb-2 max-h-[40dvh] overflow-y-auto">
            <PriceBreakdown />
          </div>
        )}
        <div className="flex items-center gap-2">
          {toggle}
          {nav}
        </div>
      </div>
    )
  }

  return (
    <div className="border-t border-line bg-white px-4 pb-4 pt-3">
      {toggle}
      {open ? (
        <PriceBreakdown />
      ) : (
        <p className="mt-1 text-[12px] text-muted">
          Базовая смета {formatPrice(apartment.basePrice)} + выбранные опции {formatPrice(price.extras)}
        </p>
      )}
      <div className="mt-3 flex gap-2">{nav}</div>
    </div>
  )
}

export function PanelHeader() {
  const { apartment } = usePrice()
  const openCatalog = useConfigStore((s) => s.openCatalog)
  const navigate = useConfigStore((s) => s.navigate)
  return (
    <div className="px-4 pb-2 pt-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BrandMark className="text-navy" />
          <span className="text-[14px] font-semibold text-navy">FORMA</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={openCatalog}
            className="flex min-h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
          >
            Все квартиры
          </button>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex min-h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <ArrowLeftIcon width="15" height="15" />
            На сайт
          </button>
        </div>
      </div>
      <p className="mb-3 text-[13px] text-muted">
        {apartment.title}, {formatArea(apartment.area)}
      </p>
      <StepProgress />
    </div>
  )
}

/** Правая панель на десктопе. */
export function SidePanel() {
  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col border-l border-line bg-white lg:w-[388px] xl:w-[420px]">
      <PanelHeader />
      <StepBody />
      <PanelFooter defaultOpen={window.innerHeight >= 860} />
    </aside>
  )
}
