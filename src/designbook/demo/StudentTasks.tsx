import { useLive } from '../../learning/context'
import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, ChevronRight, Check, ArrowRight, Download } from 'lucide-react'
import { Tabs } from '../../ui/fenloop/Picker'
import { Plot } from './TaskMaterial'
import { downloadSheet } from './worksheet'
import { pretty } from '../../shared/time'
import { useBook } from '../state'
import { exercises, zone, type Work } from '../model'
import { todayIn } from './store'
import {
  awaitingReview,
  awaitingScore,
  expired,
  gradedCount,
  score,
  library,
  sheetTeacher,
  sheetQuestion,
  type TestSheet,
} from '../study'
import { formats, questionCount, sampleById } from './exam'

function status(s: TestSheet) {
  if (expired(s, todayIn(zone))) return 'Срок прошёл'
  if (s.done) {
    if (s.format === 'practice') return 'Тренировка завершена'
    if (s.format === 'paper') return s.checked ? 'Проверено' : 'На проверке'
    if (awaitingReview(s).length) return 'На проверке'
    if (awaitingScore(s)) return 'Ждём результат'
    const graded = gradedCount(s)
    if (!graded) return 'Самопроверка'
    return (
      (s.selfStudy && graded < s.items.length ? 'Краткие ответы — ' : 'Верно ') +
      score(s) +
      ' из ' +
      graded
    )
  }
  return s.started
    ? 'Сохранено ' + Object.keys(s.saved).length + ' из ' + s.items.length
    : s.due
      ? 'До ' + pretty(s.due)
      : 'Без срока'
}
function subject(s: TestSheet) {
  return sampleById.get(s.items[0]!)?.subject ?? s.title
}
export function SubjectMark({ subject }: { subject: string }) {
  const russian = subject.includes('Русский')
  return (
    <span className="qa-symbol" data-ru={russian} aria-hidden>
      {russian ? 'Аа' : '√x'}
    </span>
  )
}
function Assignment({
  sheet: s,
  featured,
  enter,
}: {
  sheet: TestSheet
  featured: boolean
  enter: () => void
}) {
  const sample = sampleById.get(s.items[0]!)
  const description = [
    sample?.exam,
    formats[s.format ?? 'test'].toLowerCase(),
    questionCount(s.items.length),
  ]
    .filter(Boolean)
    .join(', ')
  const art = sample?.visual
  const preview = !s.assignment && art && art !== 'audio' && art !== 'table'
  return featured ? (
    <button data-ui="student-assignment" className="qa-next" onClick={enter}>
      <span>
        <span className="qa-byline">{description}</span>
        <strong>{s.title}</strong>
        <span className="qa-info">{sheetTeacher(s)}</span>
        {s.started && <span className="qa-info">{status(s)}</span>}
        <span className="qa-go">
          <span>
            {s.started ? 'Продолжить' : s.format === 'paper' ? 'Открыть лист' : 'Начать'}{' '}
            <ArrowRight size={17} />
          </span>
          {s.due && 'До ' + pretty(s.due)}
        </span>
      </span>
      {preview && (
        <span className="qa-sample" aria-hidden>
          <Plot type={art} />
        </span>
      )}
    </button>
  ) : (
    <button data-ui="student-assignment" className="qa-entry" onClick={enter}>
      <SubjectMark subject={subject(s)} />
      <span>
        <strong>{s.title}</strong>
        <small>{description}</small>
        <small>{sheetTeacher(s)}</small>
      </span>
      <b>
        {status(s)}
        {s.started && !s.done && s.due && <small>До {pretty(s.due)}</small>}
      </b>
      <ChevronRight size={17} />
    </button>
  )
}
function VariantDownload({ sheet }: { sheet: TestSheet }) {
  const { notify } = useBook()
  const [busy, setBusy] = useState(false)
  const label = 'Скачать PDF — ' + sheet.title
  return (
    <button
      className="qa-download"
      data-ui="variant-pdf"
      data-entity={sheet.id}
      title={label}
      aria-label={label}
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await downloadSheet(
            sheet.title,
            sheet.items.map((id) => sheetQuestion(sheet, id)),
          )
        } catch {
          notify('Не удалось подготовить лист. Попробуйте ещё раз.')
        } finally {
          setBusy(false)
        }
      }}
    >
      <Download size={18} />
    </button>
  )
}

export function StudentTasks({ original }: { original: boolean }) {
  const { study, show, answers } = useBook()
  const notes = useLive()?.notes ?? (original ? library : [])
  const [tab, pick] = useState<'open' | 'all'>('open')
  const variants = study.personal.filter((s) => s.variant)
  const tasks = study.personal.filter((s) => !s.variant)
  const single = (['fraction', 'reading'] as Work[]).filter((k) => original && answers[k])
  const today = todayIn(zone)
  const pending = study.active
  const open = pending.length
  const all = tab === 'all'
  const visible = all ? [...pending, ...tasks.filter((s) => s.done || expired(s, today))] : pending
  function enter(s: TestSheet) {
    if (s.variant && !s.started)
      study.setSheets((list) => list.map((x) => (x.id === s.id ? { ...x, started: true } : x)))
    show({ kind: 'quiz', id: s.id })
  }
  return (
    <div className={'qa-home' + (!variants.length ? ' qa-alone' : '')}>
      <div>
        <section className="card ex-box qa-inbox">
          <h2>Задания от репетитора</h2>
          <Tabs
            label="Фильтр работ"
            value={tab}
            choose={pick}
            items={[
              { id: 'open', label: 'Нужно сделать', count: open },
              { id: 'all', label: 'Все', count: tasks.length + single.length },
            ]}
          >
            {visible.map((s, i) => (
              <Assignment
                key={s.id}
                sheet={s}
                featured={i === 0 && open > 0}
                enter={() => enter(s)}
              />
            ))}
            {all &&
              single.map((k) => {
                const info = exercises[k]
                return (
                  <button
                    key={k}
                    className="qa-entry"
                    onClick={() => show({ kind: 'work', role: 'student', item: k })}
                  >
                    <SubjectMark subject={k === 'reading' ? 'Русский язык' : 'Математика'} />
                    <span>
                      <strong>{info.name}</strong>
                      <small>{k === 'reading' ? 'Развёрнутый ответ' : 'Выбор ответа'}</small>
                      <small>{info.tutor}</small>
                    </span>
                    <b>{k === 'reading' ? 'На проверке' : 'Проверено'}</b>
                    <ChevronRight size={17} />
                  </button>
                )
              })}
            {!(all ? tasks.length + single.length : open) && (
              <p className="sc-muted">
                {tasks.length + single.length ? 'Нет работ к сдаче' : 'Заданий пока нет'}
              </p>
            )}
          </Tabs>
        </section>
        {notes.length > 0 && (
          <section className="card ex-box qa-books">
            <div className="ex-line">
              <h2>Материалы</h2>
              <Link className="link" to="/student/materials">
                Все материалы <ArrowUpRight size={16} />
              </Link>
            </div>
            {notes.slice(0, 2).map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  study.read((old) => (old.includes(m.id) ? old : [...old, m.id]))
                  show({ kind: 'read', id: m.id })
                }}
              >
                <span>{m.title}</span>
                <ChevronRight size={16} />
              </button>
            ))}
          </section>
        )}
      </div>
      {variants.length > 0 && (
        <section className="card ex-box qa-papers">
          <h2>Экзаменационные варианты</h2>
          <p>
            Решайте онлайн или скачайте лист для печати.
            {variants.some((s) => s.selfStudy) &&
              ' Краткие ответы проверяются автоматически после сдачи. Развёрнутые — для самопроверки.'}
          </p>
          {(['ЕГЭ', 'ОГЭ'] as const).map((exam) => (
            <div key={exam}>
              <h3>{exam}</h3>
              {variants
                .filter((s) => sampleById.get(s.items[0]!)?.exam === exam)
                .map((s) => (
                  <div className="qa-paper-row" key={s.id}>
                    <button
                      data-ui="exam-variant"
                      aria-label={
                        s.title + ', ' + (s.started ? status(s) : questionCount(s.items.length))
                      }
                      data-entity={s.id}
                      className="qa-entry"
                      onClick={() => enter(s)}
                    >
                      <SubjectMark subject={subject(s)} />
                      <span>
                        <strong>{subject(s)}</strong>
                        <small>{s.started ? status(s) : questionCount(s.items.length)}</small>
                        {s.started && !s.done && (
                          <progress
                            max={s.items.length}
                            value={Object.keys(s.saved).length}
                            aria-label="Сохранено"
                          />
                        )}
                      </span>
                      {s.done ? <Check size={18} /> : <ChevronRight size={18} />}
                    </button>
                    <VariantDownload sheet={s} />
                  </div>
                ))}
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
