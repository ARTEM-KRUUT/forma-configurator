import { useState, type FormEvent } from 'react'
import { useConfigStore } from '../../store/configStore'
import { log } from '../../store/logStore'
import { CheckIcon, CloseIcon } from '../icons'

const TASK_OPTIONS = [
  'Подбор и ремонт FORMA S (до 35 м²)',
  'Подбор и ремонт FORMA M (50–60 м²)',
  'Подбор и ремонт FORMA L (от 80 м²)',
  'Индивидуальный проект или B2B-интеграция',
]

export function ConsultModal() {
  const open = useConfigStore((s) => s.consultOpen)
  const context = useConfigStore((s) => s.consultContext)
  const closeConsult = useConfigStore((s) => s.closeConsult)
  const navigate = useConfigStore((s) => s.navigate)

  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [task, setTask] = useState(TASK_OPTIONS[1])
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  if (!open) return null

  const handleClose = () => {
    setError(null)
    setSent(false)
    closeConsult()
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !contact.trim()) {
      setError('Укажите имя и телефон или Telegram для связи')
      return
    }
    setError(null)
    log('lead_submit', {
      source: 'consult_modal',
      context,
      task,
      hasComment: Boolean(comment.trim()),
    })
    setSent(true)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="consult-modal-title"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl border border-line bg-white p-6 shadow-2xl sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Закрыть окно"
          className="absolute right-4 top-4 flex size-9 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors duration-150 hover:border-navy/40"
        >
          <CloseIcon width="18" height="18" strokeWidth="1.5" />
        </button>

        {sent ? (
          <div className="py-4">
            <div className="flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <CheckIcon width="22" height="22" strokeWidth="1.5" />
            </div>
            <h2 id="consult-modal-title" className="mt-5 text-2xl font-semibold tracking-[-0.02em] text-ink">
              Заявка зафиксирована
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Архитектор бюро FORMA свяжется с вами в будни с 10:00 до 19:00 и поможет уточнить планировку и смету.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  handleClose()
                  navigate('catalog')
                }}
                className="cursor-pointer rounded-lg bg-navy px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-light"
              >
                Собрать квартиру в 3D
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="cursor-pointer rounded-lg border border-line bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-navy/40"
              >
                Вернуться на сайт
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="text-xs font-medium text-accent">Разговор с архитектором</div>
            <h2 id="consult-modal-title" className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-ink">
              Обсудить проект
            </h2>
            {context && (
              <p className="mt-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted">
                Контекст обращения: <span className="font-medium text-ink">{context}</span>
              </p>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="consult-name" className="block text-xs font-medium text-muted">
                  Имя *
                </label>
                <input
                  id="consult-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Например, Андрей"
                  className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="consult-contact" className="block text-xs font-medium text-muted">
                  Телефон или Telegram *
                </label>
                <input
                  id="consult-contact"
                  type="text"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="+7 (999) 000-00-00 или @username"
                  className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="consult-task" className="block text-xs font-medium text-muted">
                  Формат квартиры или задача
                </label>
                <select
                  id="consult-task"
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
                >
                  {TASK_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="consult-comment" className="block text-xs font-medium text-muted">
                  Комментарий
                </label>
                <textarea
                  id="consult-comment"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Жилой комплекс, примерный срок сдачи ключей или пожелания"
                  className="mt-1.5 w-full resize-none rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none"
                />
              </div>

              {error && <p className="text-xs font-medium text-red-700">{error}</p>}

              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs text-muted">В прототипе данные сохраняются локально в лог</span>
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg bg-navy px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-navy-light"
                >
                  Отправить заявку
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
