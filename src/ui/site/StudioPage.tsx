import { TEAM_MEMBERS } from '../../data/bureauData'
import { useConfigStore } from '../../store/configStore'

const VISUALIZATION_PILLARS = [
  {
    index: '01',
    title: 'Быстрый выбор без лишнего шума',
    text: 'В браузерном конфигураторе покупатель сразу видит геометрию комнат, свет и сочетание оттенков. Блеск глянцевых шейдеров и лишний декор не отвлекают от планировки.',
  },
  {
    index: '02',
    title: 'Мгновенная работа на смартфоне',
    text: 'Облегчённая макетная 3D-сцена без многомегабайтных текстур и тяжёлых GLTF-моделей открывается за доли секунды и держит стабильный FPS на мобильных устройствах.',
  },
  {
    index: '03',
    title: 'Защита от «3D-стресса»',
    text: 'Три ограниченных режима камеры («План», «Обзор», «Внутри») со срезкой ближних стен и плавным переходом к выбранной опции не дают пользователю заблудиться в пространстве.',
  },
]

export function StudioPage() {
  const navigate = useConfigStore((s) => s.navigate)
  const openConsult = useConfigStore((s) => s.openConsult)

  return (
    <>
      {/* Bureau Manifesto & Image */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-16">
          <div className="lg:col-span-6">
            <div className="text-xs font-medium text-accent">О бюро FORMA</div>
            <h1 className="mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-5xl">
              Проектируем квартиры как точную инженерно-архитектурную систему
            </h1>
            <p className="mt-5 text-base leading-relaxed text-muted">
              Московское бюро FORMA объединяет проектирование интерьеров с разработкой интерактивных 3D-инструментов
              выбора комплектации. Мы убрали разрыв между эскизом и сметой: каждое решение сразу привязано к реальному
              бюджету и срокам стройки.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('catalog')}
                className="cursor-pointer rounded-lg bg-navy px-5 py-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-light"
              >
                Собрать квартиру в 3D
              </button>
              <button
                type="button"
                onClick={() => openConsult('Знакомство с бюро')}
                className="cursor-pointer rounded-lg border border-line bg-white px-5 py-3 text-sm font-medium text-ink transition-colors duration-150 hover:border-navy/40"
              >
                Обсудить проект
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-line bg-white">
              <img
                src={`${import.meta.env.BASE_URL}images/studio-team.png`}
                alt="Архитектурное бюро FORMA: работа над макетом и чертежами"
                className="aspect-16/11 w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Thesis Rationale Section */}
      <section className="bg-navy text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-3xl">
            <div className="text-xs font-medium text-white/75">Методология и исследование (ВКР · РТУ МИРЭА)</div>
            <h2 className="mt-3 text-2xl font-semibold tracking-[-0.02em] sm:text-4xl">
              Почему макетная 3D-визуализация, а не тяжёлый фотореализм
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-muted-dark sm:text-base">
              Главная гипотеза нашей проектной методики: чистый архитектурный макет с мягкими тенями, масштабной
              мебелью и предсказуемыми режимами камеры помогает неподготовленному покупателю быстрее и увереннее
              выбрать планировку и отделку.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {VISUALIZATION_PILLARS.map((item) => (
              <div key={item.index} className="rounded-2xl border border-white/15 bg-white/[0.03] p-6">
                <div className="text-xs font-medium tabular-nums text-muted-dark">{item.index}</div>
                <h3 className="mt-3 text-lg font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-dark">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Team Members */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-accent">Команда</div>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
              Архитекторы и инженеры бюро
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {TEAM_MEMBERS.map((member) => (
              <article key={member.id} className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-6">
                <div>
                  <div className="flex size-12 items-center justify-center rounded-xl bg-navy text-sm font-semibold text-white">
                    {member.initials}
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-ink">{member.name}</h3>
                  <div className="mt-1 text-xs font-medium text-accent">{member.role}</div>
                  <div className="mt-1 text-xs text-muted">{member.experience}</div>
                  <p className="mt-3 text-sm leading-relaxed text-muted">{member.bio}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
