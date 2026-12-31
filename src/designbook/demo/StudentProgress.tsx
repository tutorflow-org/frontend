import { SubmittedAnswer } from './GraphPad'
import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { pretty } from '../../shared/time'
import { Prompt } from './WorkBuilder'
import { useBook } from '../state'
import { percent, summarize, total, type Topic, type WorkResult } from './studentReport'

export function Accuracy({ topics }: { topics: Topic[] }) {
  const { sum } = summarize(topics)
  if (!total(sum))
    return (
      <p className="sc-muted">
        Здесь появятся результаты после проверки заданий с однозначным ответом.
      </p>
    )
  return (
    <div className="sc-result" data-ui="student-score">
      <div className="sc-ring">
        <svg viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="44" />
          {sum.right > 0 && (
            <circle
              cx="50"
              cy="50"
              r="44"
              pathLength="100"
              strokeDasharray={percent(sum) + ' 100'}
            />
          )}
        </svg>
        <strong>{percent(sum)}%</strong>
      </div>
      <dl>
        <dt>Верно</dt>
        <dd>{sum.right}</dd>
        <dt>С ошибкой</dt>
        <dd>{sum.wrong}</dd>
        <dt>Пропущено</dt>
        <dd>{sum.skipped}</dd>
      </dl>
    </div>
  )
}

export function Topics({ rows, review }: { rows: Topic[]; review?: (topic: string) => void }) {
  return (
    <div className="sc-topics">
      {rows.map((t) => (
        <div key={t.name}>
          <div>
            <b>{t.name}</b>{' '}
            <span>
              {t.right} из {total(t)} верно
            </span>
          </div>
          <div className="sc-bar" aria-hidden>
            <i style={{ width: percent(t) + '%' }} />
          </div>
          <small>
            {review && t.wrong > 0 ? (
              <button
                type="button"
                className="sc-error-link"
                aria-label={'Разобрать ошибки по теме «' + t.name + '»'}
                onClick={() => review(t.name)}
              >
                С ошибкой {t.wrong} <ChevronRight size={15} />
              </button>
            ) : (
              <>С ошибкой {t.wrong}</>
            )}
            <span className="sc-skip">Пропущено {t.skipped}</span>
          </small>
        </div>
      ))}
    </div>
  )
}

function MistakeReview({
  works,
  rows,
  topic,
  select,
  back,
}: {
  works: WorkResult[]
  rows: Topic[]
  topic: string
  select: (name: string) => void
  back: () => void
}) {
  const { show } = useBook()
  const [index, move] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true })
    const panel = heading.current?.closest('[role=tabpanel]')
    if (panel) panel.scrollTop = 0
  }, [])
  const topics = rows.filter((t) => t.wrong)
  const filter = topics.some((t) => t.name === topic) ? topic : ''
  const entries = works.flatMap((work) =>
    work.mistakes
      .filter((m) => !filter || m.question.topic === filter)
      .map((m) => ({ work, ...m })),
  )
  const pos = Math.min(index, entries.length - 1)
  const entry = entries[pos]
  if (!entry) return null
  const { work, question, answer, number, comment } = entry
  return (
    <section className="sc-review" data-ui="mistake-review">
      <div className="sc-heading">
        <h3 ref={heading} tabIndex={-1}>
          Разбор ошибок
        </h3>
        <button className="link" onClick={back}>
          К темам
        </button>
      </div>
      <div className="sc-browse">
        {topics.length > 1 ? (
          <select
            aria-label="Тема ошибки"
            value={filter}
            onChange={(e) => {
              select(e.target.value)
              move(0)
            }}
          >
            <option value="">Все темы</option>
            {topics.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name} ({t.wrong})
              </option>
            ))}
          </select>
        ) : (
          <span>{question.topic}</span>
        )}
        <div className="sc-arrows">
          <button
            type="button"
            className="icon-btn"
            aria-label="Предыдущая ошибка"
            disabled={!pos}
            onClick={() => move(pos - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <span>
            {pos + 1} из {entries.length}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Следующая ошибка"
            disabled={pos === entries.length - 1}
            onClick={() => move(pos + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <p className="sc-muted">
          {work.title}
          {work.date && ', ' + pretty(work.date, { day: 'numeric', month: 'long' })}
        </p>
        <h4>
          Задание № {number}
          {topics.length > 1 && ' — ' + question.topic}
        </h4>
        <Prompt question={question} />
        <dl className={question.written ? 'sc-answers sc-written' : 'sc-answers'}>
          <div>
            <dt>Ответ ученика</dt>
            <dd>
              <SubmittedAnswer question={question} answer={answer} />
            </dd>
          </div>
          <div>
            <dt>{question.written ? 'Для проверки' : 'Верный ответ'}</dt>
            <dd>{question.correct.join(', ')}</dd>
          </div>
        </dl>
        {comment && <p className="sc-muted">Ваш комментарий — {comment}</p>}
      </div>
      {work.sheet != null && (
        <button
          className="link"
          onClick={() =>
            show({ kind: 'quiz', id: work.sheet!, inspect: true, initialQuestion: number - 1 })
          }
        >
          Открыть проверку <ChevronRight size={17} />
        </button>
      )}
    </section>
  )
}

export function StudentProgress({ works }: { works: WorkResult[] }) {
  const checked = works
    .filter((w) => w.topics.length)
    .sort((a, b) => (b.date || 'z').localeCompare(a.date || 'z'))
  const [picked, pick] = useState('')
  const [review, setReview] = useState<string | null>(null)
  const openButton = useRef<HTMLButtonElement>(null)
  const selected = checked.find((w) => w.key === picked)
  const scope = selected ? [selected] : checked
  const topics = scope.flatMap((w) => w.topics)
  const count = scope.reduce((n, w) => n + w.mistakes.length, 0)
  const reviewing = review !== null && count > 0
  function back() {
    setReview(null)
    requestAnimationFrame(() => openButton.current?.focus())
  }
  const { rows, practice } = summarize(topics)
  return (
    <div className={reviewing ? 'sc-columns sc-reviewing' : 'sc-columns'}>
      <section>
        <h3>Результаты заданий</h3>
        <Accuracy topics={topics} />
        {checked.length > 0 && (
          <>
            <h4>Последние работы</h4>
            <div className="sc-trend" aria-label="Доля верных ответов по работам">
              {checked
                .slice(0, 6)
                .reverse()
                .map((w, index) => {
                  const value = percent(summarize(w.topics).sum)
                  return (
                    <button
                      key={w.key}
                      type="button"
                      aria-pressed={selected === w}
                      aria-label={w.title + ', верно ' + value + '%'}
                      title={w.title}
                      onClick={() => {
                        pick(selected === w ? '' : w.key)
                        setReview(null)
                      }}
                    >
                      <b>{value}%</b>
                      <i style={{ height: Math.max(3, value * 0.88) }} />
                      <span>
                        {w.date
                          ? pretty(w.date, { day: 'numeric', month: 'short' })
                          : '№ ' + (index + 1)}
                      </span>
                    </button>
                  )
                })}
            </div>
            <p className="sc-muted">Выберите столбец, чтобы посмотреть одну работу.</p>
            {!reviewing && count > 0 && (
              <button
                ref={openButton}
                className="btn sc-review-link"
                data-ui="mistake-open"
                onClick={() => setReview('')}
              >
                Разобрать ошибки <ChevronRight size={17} />
              </button>
            )}
          </>
        )}
      </section>
      {reviewing ? (
        <MistakeReview works={scope} rows={rows} topic={review} select={setReview} back={back} />
      ) : (
        <section>
          <div className="sc-heading">
            <h3>Темы</h3>
            {selected && (
              <button className="link" onClick={() => pick('')}>
                Все работы
              </button>
            )}
          </div>
          {selected && <p className="sc-selected-title">{selected.title}</p>}
          {practice.length > 0 && (
            <p className="sc-revise">
              Стоит повторить — {practice.map((t) => t.name.toLowerCase()).join(', ')}.
            </p>
          )}
          {rows.length ? (
            <Topics rows={rows} review={setReview} />
          ) : (
            <p className="sc-muted">Пока нет проверенных заданий по темам.</p>
          )}
          <p className="sc-muted">
            Для повторения отмечаем темы с двумя и более ошибками или пропусками, где верно меньше
            80% ответов.
          </p>
        </section>
      )}
    </div>
  )
}

function WorkDates({ work }: { work: WorkResult }) {
  const format = (day: string) => pretty(day, { day: 'numeric', month: 'short', year: 'numeric' })
  const dates = [
    work.sent && 'Выдано ' + format(work.sent),
    work.due ? 'Срок сдачи — ' + format(work.due) : work.sent && 'Без срока',
    work.status !== 'active' && work.date && 'Сдано ' + format(work.date),
  ].filter(Boolean)
  return dates.length ? <small>{dates.join(', ')}</small> : null
}

function WorkRow({ work }: { work: WorkResult }) {
  const { show } = useBook()
  const { sum } = summarize(work.topics)
  const result =
    work.status === 'pending'
      ? 'Проверить'
      : work.status === 'active'
        ? work.subtitle || 'Выдано'
        : work.subtitle || sum.right + ' из ' + total(sum)
  return (
    <button
      className="sc-line"
      data-ui="student-work"
      onClick={() => {
        if (work.sheet != null) show({ kind: 'quiz', id: work.sheet, inspect: true })
        else if (work.item) show({ kind: 'work', item: work.item, role: 'tutor' })
      }}
    >
      <span>
        <b>{work.title}</b>
        <WorkDates work={work} />
      </span>
      <strong>{result}</strong>
      <ChevronRight size={17} />
    </button>
  )
}

export function StudentHomework({
  current,
  history,
  recipient,
}: {
  current: WorkResult[]
  history: WorkResult[]
  recipient?: number
}) {
  const { show } = useBook()
  return (
    <section>
      <div className="sc-heading">
        <h3>Домашние работы</h3>
        {recipient != null && (
          <button className="btn" onClick={() => show({ kind: 'assign', student: recipient })}>
            <Plus />
            Выдать работу
          </button>
        )}
      </div>
      {current.map((work) => (
        <WorkRow work={work} key={work.key} />
      ))}
      {!current.length && <p className="sc-muted">Выданных работ пока нет.</p>}
      {recipient == null && (
        <p className="sc-muted">
          Выдавать работы можно после подключения активного ученика во вкладке «Контакты».
        </p>
      )}
      {history.length > 0 && (
        <>
          <h4>Архив практики</h4>
          {history.map((work) => {
            const { sum, rows } = summarize(work.topics)
            return (
              <details className="sc-archive" key={work.key}>
                <summary className="sc-line">
                  <span>
                    <b>{work.title}</b>
                    <small>{pretty(work.date!)}</small>
                  </span>
                  <strong>
                    {sum.right} из {total(sum)}
                  </strong>
                  <ChevronRight size={17} />
                </summary>
                <Topics rows={rows} />
              </details>
            )
          })}
        </>
      )}
    </section>
  )
}
