import type { ReactNode } from 'react'
import { formatSurcharge } from '../lib/price'
import { CheckIcon } from './icons'

/** Превью материала: цвет и схематичный рисунок раскладки. */
export function Swatch({
  color,
  texture,
  className = 'size-11',
}: {
  color: string
  texture?: 'planks' | 'tiles'
  className?: string
}) {
  return (
    <svg viewBox="0 0 44 44" className={`${className} shrink-0 rounded-lg border border-black/10`} aria-hidden="true">
      <rect width="44" height="44" fill={color} />
      {texture === 'planks' && (
        <path
          d="M0 11h44M0 22h44M0 33h44M14 0v11M30 11v11M9 22v11M26 33v11"
          stroke="#000"
          strokeOpacity="0.16"
          strokeWidth="1"
        />
      )}
      {texture === 'tiles' && <path d="M0 22h44M22 0v44" stroke="#000" strokeOpacity="0.2" strokeWidth="1" />}
    </svg>
  )
}

interface OptionCardProps {
  title: string
  description?: string
  price: number
  selected: boolean
  onSelect: () => void
  /** превью слева: образец цвета, план и т. п. */
  preview: ReactNode
  /** компактная карточка для сетки в две колонки */
  compact?: boolean
}

/** Карточка варианта: превью, название, доплата. Вся карточка — одна большая зона нажатия. */
export function OptionCard({ title, description, price, selected, onSelect, preview, compact }: OptionCardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`relative flex min-h-[68px] w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
        selected
          ? 'border-accent bg-accent-soft/50 ring-1 ring-accent'
          : 'border-line bg-white hover:border-muted/60'
      }`}
    >
      {preview}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium leading-snug">{title}</span>
        {description && !compact && (
          <span className="mt-0.5 block text-[13px] leading-snug text-muted">{description}</span>
        )}
        <span className={`mt-0.5 block whitespace-nowrap text-[13px] ${price === 0 ? 'text-muted' : 'font-medium text-ink'}`}>
          {formatSurcharge(price)}
        </span>
      </span>
      {(!compact || selected) && (
        <span
          className={`flex shrink-0 items-center justify-center rounded-full ${
            compact ? 'absolute right-2 top-2 size-5' : 'size-6'
          } ${selected ? 'bg-accent text-white' : 'border border-line text-transparent'}`}
        >
          <CheckIcon width="14" height="14" />
        </span>
      )}
    </button>
  )
}
