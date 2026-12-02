import type { SVGProps } from 'react'

function Icon({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  )
}

export const PlanIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <rect x="3" y="3" width="14" height="14" rx="1" />
    <path d="M3 10.5h6.5V17M9.5 3v4" />
  </Icon>
)

export const OverviewIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <path d="M10 2.5 16.5 6v8L10 17.5 3.5 14V6L10 2.5Z" />
    <path d="M3.5 6 10 9.5 16.5 6M10 9.5v8" />
  </Icon>
)

export const InsideIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <path d="M1.8 10S4.8 4.5 10 4.5 18.2 10 18.2 10 15.2 15.5 10 15.5 1.8 10 1.8 10Z" />
    <circle cx="10" cy="10" r="2.4" />
  </Icon>
)

export const ResetIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <path d="M4 10a6 6 0 1 0 1.9-4.4" />
    <path d="M3.5 3.5v3.2h3.2" />
  </Icon>
)

export const HelpIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <circle cx="10" cy="10" r="7.5" />
    <path d="M7.8 7.8a2.3 2.3 0 1 1 3.3 2.1c-.7.4-1.1.9-1.1 1.7" />
    <path d="M10 14.2v.1" />
  </Icon>
)

export const CheckIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon strokeWidth="1.75" {...p}>
    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
  </Icon>
)

export const CloseIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <path d="m5 5 10 10M15 5 5 15" />
  </Icon>
)

export const ChevronIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <path d="m5.5 8 4.5 4.5L14.5 8" />
  </Icon>
)

export const BrandMark = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <rect x="2.5" y="2.5" width="15" height="15" rx="2.5" />
    <path d="M2.5 9.5h7V17.5M9.5 2.5v3.5" />
    <rect x="12" y="12" width="3" height="3" fill="currentColor" stroke="none" />
  </Icon>
)

export const ArrowLeftIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <path d="M15.5 10H4.5M9.5 5 4.5 10l5 5" />
  </Icon>
)

export const ArrowUpRightIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <path d="M6 14 14 6M7.5 6H14v6.5" />
  </Icon>
)

export const MenuIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
  </Icon>
)

export const CubeIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <path d="M10 2.5 16.5 6v8L10 17.5 3.5 14V6L10 2.5Z" />
    <path d="M3.5 6 10 9.5 16.5 6M10 9.5v8" />
  </Icon>
)

export const PrinterIcon = (p: SVGProps<SVGSVGElement>) => (
  <Icon {...p}>
    <path d="M5.5 7V3.5h9V7" />
    <path d="M5.5 13.5H4A1.5 1.5 0 0 1 2.5 12V8.5A1.5 1.5 0 0 1 4 7h12a1.5 1.5 0 0 1 1.5 1.5V12a1.5 1.5 0 0 1-1.5 1.5h-1.5" />
    <rect x="5.5" y="11.5" width="9" height="5" rx="0.5" />
    <path d="M14 9.5h1" />
  </Icon>
)
