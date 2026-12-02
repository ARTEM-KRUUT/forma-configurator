import { useState, type FormEvent } from 'react'
import { useConfigStore } from '../../store/configStore'
import { log } from '../../store/logStore'
import { CheckIcon } from '../icons'

const TASK_CHOICES = [
  'FORMA S (до 35 м²)',
  'FORMA M (50–60 м²)',
  'FORMA L (от 80 м²)',
  'Индивидуальное проектирование',
  'Интеграция 3D-конфигуратора (B2B)',
]

export function ContactsPage() {
  const navigate = useConfigStore((s) => s.navigate)

  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [task, setTask] = useState(TASK_CHOICES[1])
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !contact.trim()) {
      setError('Пожалуйста, заполните имя и телефон или Telegram')
      return
    }
    setError(null)
    log('lead_submit', {
      source: 'contacts_page',
      task,
      hasComment: Boolean(comment.trim()),
    })
    setSent(true)
  }

  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="max-w-2xl">
          <div className="text-xs font-medium text-accent">Контакты</div>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-5xl">
            Студия в Москве и встреча с архитектором
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted">
            Приходите в офис на Берсеневской набережной посмотреть образцы отделки вживую или оставьте заявку, чтобы
            обсудить планировку и смету онлайн.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Studio Info + Architectural Grid Card */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-line bg-white p-6 sm:p-8">
              <div className="text-xs font-medium text-muted">Прямые контакты</div>
              <dl className="mt-5 space-y-4 text-sm">
                <div>
                  <dt className="text-xs text-muted">Адрес офиса</dt>
                  <dd className="mt-0.5 font-medium text-ink">Москва, Берсеневская наб., 6, стр. 3</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Телефон</dt>
                  <dd className="mt-0.5 font-medium tabular-nums text-ink">+7 (495) 128-40-90</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Электронная почта</dt>
                  <dd className="mt-0.5 font-medium text-ink">hello@forma-bureau.ru</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Режим работы</dt>
                  <dd className="mt-0.5 font-medium text-ink">По будням, 10:00–19:00 · по предварительной записи</dd>
                </div>
              </dl>
            </div>

            {/* Architectural Grid Schematic Card */}
            <div className="overflow-hidden rounded-2xl border border-navy/15 bg-navy p-6 text-white sm:p-8">
              <div className="flex items-center justify-between text-xs text-muted-dark">
                <span className="font-medium text-white/75">Схема расположения</span>
                <span className="tabular-nums">55.7418° N, 37.6096° E</span>
              </div>

              <svg viewBox="0 0 360 150" className="mt-5 w-full rounded-xl border border-white/10 bg-navy-light/50" aria-hidden="true">
                <defs>
                  <pattern id="forma-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                    <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect width="360" height="150" fill="url(#forma-grid)" />
                <path d="M0 98 C90 88, 175 112, 260 94 C305 84, 335 88, 360 92" fill="none" stroke="rgba(140,155,171,0.35)" strokeWidth="14" />
                <line x1="88" y1="0" x2="112" y2="150" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
                <line x1="230" y1="0" x2="215" y2="150" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
                <circle cx="172" cy="64" r="18" fill="rgba(30,95,168,0.28)" />
                <circle cx="172" cy="64" r="6" fill="#1E5FA8" stroke="#ffffff" strokeWidth="2" />
                <rect x="190" y="47" width="116" height="32" rx="6" fill="rgba(13,27,42,0.9)" stroke="rgba(255,255,255,0.2)" />
                <text x="200" y="61" fill="#ffffff" fontSize="9.5" fontWeight="600">Бюро FORMA</text>
                <text x="200" y="72" fill="#8C9BAB" fontSize="8">Красный Октябрь · 6 мин от м. Кропоткинская</text>
              </svg>

              <p className="mt-4 text-xs leading-relaxed text-muted-dark">
                В шоуруме представлены реальные выкрасы стен, образцы дубовой доски, керамогранита и фасадов кухни из
                нашего 3D-конфигуратора.
              </p>
            </div>
          </div>

          {/* Right: Inline Consultation Form */}
          <div className="rounded-2xl border border-line bg-white p-6 sm:p-8 lg:col-span-7">
            {sent ? (
              <div className="py-6">
                <div className="flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
                  <CheckIcon width="22" height="22" strokeWidth="1.5" />
                </div>
                <h2 className="mt-5 text-2xl font-semibold tracking-[-0.02em] text-ink">
                  Спасибо, заявка принята
                </h2>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                  Мы зафиксировали ваше обращение. Пока ждёте ответа архитектора, можете протестировать планировки и
                  отделку в 3D-конфигураторе.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('catalog')}
                    className="cursor-pointer rounded-lg bg-navy px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-light"
                  >
                    Собрать квартиру в 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSent(false)
                      setName('')
                      setContact('')
                      setComment('')
                    }}
                    className="cursor-pointer rounded-lg border border-line bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-navy/40"
                  >
                    Отправить ещё одну заявку
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="text-xs font-medium text-accent">Обратная связь</div>
                <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-ink">
                  Встреча в студии или онлайн-разбор
                </h2>
                <p className="mt-1.5 text-sm text-muted">
                  Опишите вашу квартиру или задачу, и мы подготовим варианты планировок к созвону
                </p>

                <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-medium text-muted">
                        Имя *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ваше имя"
                        className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-phone" className="block text-xs font-medium text-muted">
                        Телефон или Telegram *
                      </label>
                      <input
                        id="contact-phone"
                        type="text"
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder="+7 (999) 000-00-00 или @nik"
                        className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-task" className="block text-xs font-medium text-muted">
                      Формат квартиры или задача
                    </label>
                    <select
                      id="contact-task"
                      value={task}
                      onChange={(e) => setTask(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
                    >
                      {TASK_CHOICES.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="contact-comment" className="block text-xs font-medium text-muted">
                      Комментарий
                    </label>
                    <textarea
                      id="contact-comment"
                      rows={4}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Название ЖК, площадь, желаемый срок начала ремонта или вопросы по конфигурации"
                      className="mt-1.5 w-full resize-none rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none"
                    />
                  </div>

                  {error && <p className="text-xs font-medium text-red-700">{error}</p>}

                  <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-xs text-muted">
                      В учебном прототипе форма валидируется и записывает событие в лог ?debug=1
                    </span>
                    <button
                      type="submit"
                      className="cursor-pointer rounded-lg bg-navy px-6 py-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-light"
                    >
                      Отправить заявку
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
