import { options } from '../../config'
import type { PortfolioProject } from '../../data/bureauData'
import { formatArea, formatPrice } from '../../lib/price'
import { useConfigStore } from '../../store/configStore'
import { Swatch } from '../OptionCard'
import { CheckIcon, CloseIcon } from '../icons'

interface ProjectModalProps {
  project: PortfolioProject | null
  onClose: () => void
}

export function ProjectModal({ project, onClose }: ProjectModalProps) {
  const openPreset = useConfigStore((s) => s.openPreset)
  const openConsult = useConfigStore((s) => s.openConsult)

  if (!project) return null

  const pkg = options.packages.find((p) => p.id === project.preset.packageId) ?? options.packages[0]
  const floorOpt = options.groups.floor.options.find((o) => o.id === pkg.floor)
  const wallsOpt = options.groups.walls.options.find((o) => o.id === pkg.walls)
  const doorsOpt = options.groups.doors.options.find((o) => o.id === pkg.doors)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-line bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть карточку проекта"
          className="absolute right-4 top-4 z-10 flex size-10 cursor-pointer items-center justify-center rounded-lg border border-line bg-white/90 text-ink shadow-sm backdrop-blur-xs transition-colors duration-150 hover:bg-surface"
        >
          <CloseIcon width="18" height="18" strokeWidth="1.5" />
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="bg-surface lg:col-span-7">
            <img
              src={project.image}
              alt={project.title}
              className="h-64 w-full object-cover sm:h-80 lg:h-full lg:min-h-[420px]"
            />
          </div>

          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted">
                <span>FORMA {project.category}</span>
                <span>·</span>
                <span className="tabular-nums">{project.year}</span>
              </div>

              <h2 id="project-modal-title" className="mt-3 text-2xl font-semibold tracking-[-0.02em] text-ink">
                {project.title}
              </h2>
              <p className="mt-1 text-xs text-muted">{project.location}</p>

              <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface p-3.5">
                <div>
                  <div className="text-xs text-muted">Площадь</div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums text-ink">{formatArea(project.area)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted">Бюджет под ключ</div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums text-ink">{formatPrice(project.budget)}</div>
                </div>
              </div>

              <div className="mt-5 space-y-3 text-sm leading-relaxed">
                <div>
                  <div className="text-xs font-medium text-muted">Задача</div>
                  <p className="mt-1 text-ink">{project.task}</p>
                </div>
                <div>
                  <div className="text-xs font-medium text-muted">Решение бюро</div>
                  <p className="mt-1 text-ink">{project.solution}</p>
                </div>
              </div>

              <ul className="mt-4 space-y-1.5">
                {project.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-muted">
                    <CheckIcon width="14" height="14" strokeWidth="1.5" className="mt-0.5 shrink-0 text-accent" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 border-t border-line pt-4">
                <div className="text-xs font-medium text-muted">Палитра пакета «{pkg.title}»</div>
                <div className="mt-2.5 flex flex-wrap gap-3">
                  {[
                    { label: 'Пол', opt: floorOpt },
                    { label: 'Стены', opt: wallsOpt },
                    { label: 'Двери', opt: doorsOpt },
                  ].map(
                    ({ label, opt }) =>
                      opt && (
                        <div key={label} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5">
                          <Swatch color={opt.color} texture={opt.texture} className="size-6" />
                          <div className="leading-tight">
                            <div className="text-[10px] text-muted">{label}</div>
                            <div className="text-xs font-medium text-ink">{opt.title}</div>
                          </div>
                        </div>
                      ),
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 border-t border-line pt-5">
              <button
                type="button"
                onClick={() => {
                  onClose()
                  openPreset(project.preset.apartmentId, project.preset.layoutId, project.preset.packageId)
                }}
                className="w-full cursor-pointer rounded-lg bg-navy px-4 py-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-light"
              >
                Примерить палитру в 3D
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  openConsult(project.title)
                }}
                className="w-full cursor-pointer rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-navy/40"
              >
                Обсудить похожий проект
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
