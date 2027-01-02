import { useEffect, useRef, useState } from 'react'
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock3,
  CircleSlash,
  Contrast,
  X,
} from 'lucide-react'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Action, Tag } from '../../ui/fenloop/Controls'
import { StudyStatus } from '../../ui/fenloop/StudyStatus'
import { AttachmentInputs, useFileQueue } from '../materials/AttachmentInputs'
import { WorkTime } from '../homework/WorkMeta'
import { CardView, Feedback, ReadAnswer, PromptExit } from './Shared'
import { useBank, useTestCommand, useDeparture } from './hooks'
import {
  answerValid,
  pointsLabel,
  quantity,
  questionState,
  timeLeft,
  type Answer,
  type Attempt,
  type Issue,
} from './model'
import { ShortInput, WrittenInput } from './ExamInput'
import { ExamGraph } from './ExamGraph'
import { Review } from './Review'

const marks = {
  empty: { label: 'без ответа', Icon: null },
  saved: { label: 'ответ сохранён', Icon: Bookmark },
  skipped: { label: 'пропущен', Icon: CircleSlash },
  pending: { label: 'на проверке', Icon: Clock3 },
  zero: { label: 'без баллов', Icon: X },
  partial: { label: 'частичный балл', Icon: Contrast },
  full: { label: 'полный балл', Icon: Check },
}

function Numbers({
  cards,
  attempt,
  position,
  jump,
  disabled,
  later,
}: {
  later?: number[]
  cards: Models['PublicCard'][]
  attempt?: Attempt
  position: number
  jump: (n: number) => void
  disabled: boolean
}) {
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = strip.current
    const active = row?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (row && active)
      row.scrollLeft +=
        active.getBoundingClientRect().left -
        row.getBoundingClientRect().left -
        (row.clientWidth - active.offsetWidth) / 2
  }, [position])
  return (
    <div ref={strip} className="at-numbers ex-strip" role="group" aria-label="Перейти к вопросу">
      {cards.map((card, i) => {
        const number = card.origin?.position ?? i + 1
        const state = questionState(attempt, i + 1, card.max_points)
        const { label, Icon } = marks[state]
        const flagged = later?.includes(i + 1)
        const description =
          'Вопрос ' + number + (attempt ? ', ' + label : '') + (flagged ? ', на потом' : '')
        return (
          <button
            key={i}
            aria-label={description}
            title={description}
            data-answer-state={state}
            type="button"
            disabled={disabled}
            aria-pressed={i + 1 === position}
            onClick={() => jump(i + 1)}
          >
            {number}
            {flagged ? (
              <Bookmark aria-hidden size={12} fill="currentColor" />
            ) : state === 'saved' ? (
              <Check aria-hidden size={13} />
            ) : (
              Icon && <Icon aria-hidden size={14} />
            )}
          </button>
        )
      })}
    </div>
  )
}

function Timer({ until, refresh }: { until: string; refresh: () => Promise<unknown> }) {
  const [now, tick] = useState(Date.now)
  const expired = Date.parse(until) <= now
  useEffect(() => {
    if (expired) {
      void refresh()
      return
    }
    const id = window.setInterval(() => tick(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [expired, refresh])
  return expired ? (
    <p role="status">Время вышло. Обновляем результат…</p>
  ) : (
    <strong role="timer">Осталось {timeLeft(until, now)}</strong>
  )
}

function AnswerEditor({
  issue,
  attempt,
  position,
  go,
  finish,
  header,
  later,
  toggle,
}: {
  header?: React.ReactNode
  later: number[]
  toggle: () => void
  issue: Issue
  attempt: Attempt
  position: number
  go: (n: number) => void
  finish: () => void
}) {
  const { tests } = useBank()
  const { notify, now } = useWorkspace()
  const card = issue.cards[position - 1]!
  const saved = attempt.answers[position]
  const [initial, setInitial] = useState(saved)
  const [text, change] = useState(initial?.text ?? '')
  const [paths, draw] = useState(initial?.paths ?? [])
  const themes = card.origin?.themes
  const baseTheme = initial?.theme ?? (themes?.length ? 0 : undefined)
  const [theme, pick] = useState(baseTheme)
  const [selected, select] = useState(initial?.selected ?? [])
  const [fileChanges, mark] = useState(false)
  const queue = useFileQueue(
    (initial?.files ?? []).map((id, i) => ({ id, title: 'Файл ' + (i + 1) })),
    mark,
  )
  const [next, request] = useState<number>()
  const task = useTestCommand()
  const dirty =
    theme !== baseTheme ||
    JSON.stringify(initial?.paths ?? []) !== JSON.stringify(paths) ||
    text !== (initial?.text ?? '') ||
    JSON.stringify(initial?.selected ?? []) !== JSON.stringify(selected) ||
    fileChanges
  const guard = useDeparture(dirty)
  const expired = !!attempt.deadline && Date.parse(attempt.deadline) <= now
  const busy = task.pending || queue.uploading
  const conflict = !busy && JSON.stringify(initial) !== JSON.stringify(saved)
  const answer = {
    text: text || null,
    selected,
    ...(paths.length ? { paths } : {}),
    ...(theme != null ? { theme } : {}),
  }
  const valid = answerValid(
    card.kind,
    { ...answer, files: queue.items.map((i) => i.key) },
    card.origin,
  )
  function keepDraft() {
    setInitial(saved)
    mark(JSON.stringify(queue.items.map((f) => f.id)) !== JSON.stringify(saved?.files ?? []))
    task.setError('')
  }
  function move(n: number) {
    if (n === 0) finish()
    else go(n)
  }
  function jump(n: number) {
    if (n === position) return
    if (dirty) request(n)
    else move(n)
  }
  async function save(clear = false, n = position) {
    if (busy || expired || conflict) return
    if (attempt.deadline && Date.parse(attempt.deadline) <= Date.now()) {
      task.setError('Время истекло. Дождитесь обновления результата.')
      return
    }
    async function send(answer: Answer | null) {
      const body = { revision: attempt.revision, answer }
      const result = await task.run(['answer', issue.id, attempt.id, position, body], (key) =>
        tests.answer(issue.id, attempt.id, position, body, key),
      )
      if (result) {
        notify(clear ? 'Ответ очищен' : 'Ответ сохранён')
        move(n)
      }
    }
    if (clear) await send(null)
    else await queue.prepare((files) => send({ ...answer, files }))
  }
  return (
    <>
      <PromptExit blocker={guard.blocker} />
      {header && (
        <div className="ex-timing">
          {header}
          <Action variant="outline" disabled={busy || expired} onClick={() => jump(0)}>
            Сдать тест
          </Action>
        </div>
      )}
      <Numbers
        cards={issue.cards}
        attempt={attempt}
        position={position}
        later={later}
        jump={jump}
        disabled={busy}
      />
      <CardView
        card={card}
        number={position}
        issue={issue.id}
        options={false}
        tools={
          <button
            type="button"
            className="ex-flag"
            onClick={toggle}
            aria-pressed={later.includes(position)}
          >
            <Bookmark size={18} fill={later.includes(position) ? 'currentColor' : 'none'} />
            На потом
          </button>
        }
      >
        <div className={card.origin ? 'at-stack' : 'at-frame'}>
          <fieldset className="at-stack" disabled={busy || expired}>
            {card.kind === 'single' || card.kind === 'multiple' ? (
              <>
                <legend>
                  {card.kind === 'single'
                    ? 'Выберите один ответ'
                    : 'Выберите все подходящие ответы'}
                </legend>
                {card.options.map((o) => (
                  <label key={o} className="at-check">
                    <input
                      type={card.kind === 'single' ? 'radio' : 'checkbox'}
                      name="test-answer"
                      checked={selected.includes(o)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? card.kind === 'single'
                              ? [o]
                              : [...selected, o]
                            : selected.filter((s) => s !== o),
                        )
                      }
                    />
                    {o}
                  </label>
                ))}
              </>
            ) : card.kind === 'short' ? (
              <ShortInput origin={card.origin} value={text} change={change} />
            ) : (
              <>
                {!!themes?.length && (
                  <fieldset className="at-stack">
                    <legend>Тема сочинения</legend>
                    {themes.map((topic, i) => (
                      <label className="at-check" key={i}>
                        <input
                          type="radio"
                          name="exam-theme"
                          checked={theme === i}
                          onChange={() => pick(i)}
                        />
                        {topic}
                      </label>
                    ))}
                  </fieldset>
                )}
                {card.origin?.template === 'oge-math' && card.origin.position === 22 && (
                  <ExamGraph paths={paths} change={draw} disabled={busy || expired} />
                )}
                {card.kind === 'free' && (
                  <WrittenInput origin={card.origin} value={text} change={change} />
                )}
                <AttachmentInputs queue={queue} />
              </>
            )}
            {conflict ? (
              <div className="at-note" role="alert" data-ui="answer-conflict">
                <strong>Ответ изменился в другой вкладке.</strong>
                <p>Сейчас сохранено</p>
                <ReadAnswer issue={issue.id} origin={card.origin} answer={saved} />
                {dirty && (
                  <p>Ваш вариант остался в поле выше. Сравните ответы перед сохранением.</p>
                )}
                <div className="at-row">
                  <Action variant="outline" onClick={() => go(position)}>
                    Принять сохранённый ответ
                  </Action>
                  {dirty && (
                    <Action variant="plain" onClick={keepDraft}>
                      Оставить мой вариант
                    </Action>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="at-row">
                  <Action busy={busy} disabled={!dirty || !valid} onClick={() => void save()}>
                    Сохранить ответ
                  </Action>
                  {saved && (
                    <Action variant="plain" onClick={() => void save(true)}>
                      Очистить ответ
                    </Action>
                  )}
                </div>
                <small role="status">
                  {dirty
                    ? 'Изменения не сохранены.'
                    : saved
                      ? 'Ответ сохранён. До сдачи его можно изменить.'
                      : 'При сдаче учитываются только сохранённые ответы.'}
                </small>
              </>
            )}
          </fieldset>
          {!conflict && <Feedback error={task.error} />}
        </div>
      </CardView>
      {next !== undefined ? (
        <div className="at-note" role="alert">
          <h3>Сохранить ответ перед переходом?</h3>
          <div className="at-row">
            <Action
              disabled={busy || !valid || conflict || expired}
              onClick={() => void save(false, next)}
            >
              Сохранить и перейти
            </Action>
            <Action variant="outline" disabled={busy} onClick={() => move(next)}>
              Перейти без сохранения
            </Action>
            <Action variant="plain" disabled={busy} onClick={() => request(undefined)}>
              Остаться
            </Action>
          </div>
        </div>
      ) : (
        <div className={header ? 'at-between ex-steps' : 'at-between'}>
          <Action
            variant={header ? 'plain' : 'outline'}
            disabled={busy || position === 1}
            onClick={() => jump(position - 1)}
          >
            <ChevronLeft />
            Назад
          </Action>
          {header && (
            <div className="ex-completion">
              <span>
                Сохранено {Object.keys(attempt.answers).length} из {issue.cards.length}
              </span>
              <progress
                aria-label="Сохранено"
                value={Object.keys(attempt.answers).length}
                max={issue.cards.length}
              />
            </div>
          )}
          {position < issue.cards.length && (
            <Action
              variant={header ? 'plain' : 'outline'}
              disabled={busy}
              onClick={() => jump(position + 1)}
            >
              Дальше
              <ChevronRight />
            </Action>
          )}
          {(!header || position === issue.cards.length) && (
            <Action disabled={busy || expired} onClick={() => jump(0)}>
              {header ? 'К сдаче' : 'Сдать тест'}
            </Action>
          )}
        </div>
      )}
    </>
  )
}

export function Solve({
  issue,
  attempt,
  refresh,
}: {
  issue: Issue
  attempt: Attempt
  refresh: () => Promise<unknown>
}) {
  const { tests } = useBank()
  const { notify } = useWorkspace()
  const [position, setPosition] = useState(() =>
    Math.max(1, 1 + issue.cards.findIndex((_, i) => !attempt.answers[i + 1])),
  )
  const markKey = 'fenloop:later:' + attempt.id
  const [later, setLater] = useState<number[]>(() => {
    try {
      const data: unknown = JSON.parse(sessionStorage.getItem(markKey) ?? '[]')
      return Array.isArray(data)
        ? data.filter(
            (n): n is number => Number.isSafeInteger(n) && n >= 1 && n <= issue.cards.length,
          )
        : []
    } catch {
      return []
    }
  })
  useEffect(() => {
    try {
      if (later.length) sessionStorage.setItem(markKey, JSON.stringify(later))
      else sessionStorage.removeItem(markKey)
    } catch {
      /* Bookmarks still work while the page is open. */
    }
  }, [later, markKey])
  const [epoch, reset] = useState(0)
  const [confirm, ask] = useState(false)
  const task = useTestCommand()
  const missing = issue.cards
    .map((q, i) => ({ index: i + 1, number: q.origin?.position ?? i + 1 }))
    .filter((row) => !attempt.answers[row.index])
  async function submit() {
    const body = { allow_empty: !!missing.length }
    const result = await task.run(['submit', issue.id, attempt.id, body], (key) =>
      tests.submit(issue.id, attempt.id, body, key),
    )
    if (result) notify('Тест сдан')
  }
  const exam = issue.cards.some((c) => c.origin)
  const timing = (
    <>
      <strong>
        Попытка {attempt.number} из {issue.limit}
      </strong>
      {attempt.deadline && <Timer until={attempt.deadline} refresh={refresh} />}
    </>
  )
  return (
    <section className={exam && !confirm ? 'at-stack ex-solve' : 'card at-panel'}>
      {(!exam || confirm) && (
        <div className="at-between">
          {timing}
          <Tag>
            Сохранено {issue.cards.length - missing.length} из {issue.cards.length}
          </Tag>
        </div>
      )}
      {confirm ? (
        <div className="at-stack">
          <h2>Сдать тест?</h2>
          <p>
            {missing.length
              ? 'Без ответа — ' +
                missing.length +
                '. Пропущены № ' +
                missing.map((m) => m.number).join(', ') +
                '. '
              : 'Все ответы сохранены. '}
            После сдачи ответы этой попытки нельзя изменить.
          </p>
          {!!later.length && (
            <div className="at-row">
              На потом
              {later.map((n) => (
                <Action
                  key={n}
                  variant="outline"
                  disabled={task.pending}
                  onClick={() => {
                    ask(false)
                    setPosition(n)
                  }}
                >
                  № {issue.cards[n - 1]?.origin?.position ?? n}
                </Action>
              ))}
            </div>
          )}
          <Feedback error={task.error} />
          <div className="at-row">
            <Action
              variant="outline"
              disabled={task.pending}
              onClick={() => {
                ask(false)
                setPosition(missing[0]?.index ?? position)
              }}
            >
              {missing.length ? 'К пропущенному вопросу' : 'Вернуться к тесту'}
            </Action>
            <Action busy={task.pending} onClick={() => void submit()}>
              {missing.length ? 'Сдать с пропусками' : 'Подтвердить сдачу'}
            </Action>
          </div>
        </div>
      ) : (
        <AnswerEditor
          key={epoch}
          header={exam ? timing : undefined}
          later={later}
          toggle={() =>
            setLater((prev) =>
              prev.includes(position)
                ? prev.filter((n) => n !== position)
                : [...prev, position].sort((a, b) => a - b),
            )
          }
          position={position}
          issue={issue}
          attempt={attempt}
          finish={() => ask(true)}
          go={(n) => {
            setPosition(n)
            reset((v) => v + 1)
          }}
        />
      )}
    </section>
  )
}

function AttemptScore({ attempt }: { attempt: Attempt }) {
  if (!attempt.submitted_at) return null
  if (attempt.pending) {
    const waiting = quantity(attempt.pending, 'ответ', 'ответа', 'ответов')
    return (
      <div className="at-score" role="status">
        <strong>{pointsLabel(attempt.earned)}</strong>
        <span>за проверенные ответы</span>
        <StudyStatus state="submitted">{waiting} на проверке</StudyStatus>
      </div>
    )
  }
  return (
    <div className="at-score" role="status">
      <strong>
        {attempt.score?.toLocaleString('ru-RU')} из {attempt.max_points.toLocaleString('ru-RU')},{' '}
        {attempt.percent?.toLocaleString('ru-RU')}%
      </strong>
    </div>
  )
}

function AnswerScore({
  attempt,
  position,
  max,
}: {
  attempt: Attempt
  position: number
  max: number
}) {
  const points = attempt.grades[position]?.points
  if (points == null) return <StudyStatus state="submitted">На ручной проверке</StudyStatus>
  const state = questionState(attempt, position, max)
  const tone =
    state === 'full'
      ? 'passed'
      : state === 'zero'
        ? 'failed'
        : state === 'partial'
          ? 'revision'
          : 'skipped'
  return (
    <StudyStatus state={tone}>
      {points.toLocaleString('ru-RU')} из {max.toLocaleString('ru-RU')}
    </StudyStatus>
  )
}

export function Results({
  issue,
  attempt,
  busy,
}: {
  issue: Issue
  attempt?: Attempt
  busy: (v: boolean) => void
}) {
  const { student } = useBank()
  const [editing, setEditing] = useState(false)
  const guard = useDeparture(editing)
  const [position, choose] = useState(() => {
    const first =
      !student && attempt?.submitted_at
        ? issue.cards.findIndex((_, i) => attempt.grades[i + 1]?.points === null)
        : -1
    return first >= 0 ? first + 1 : 1
  })
  const card = issue.cards[position - 1]
  const question = useRef<HTMLElement>(null)
  function move(next: number) {
    choose(next)
    if (!student) return
    requestAnimationFrame(() => {
      const current = question.current
      if (!current) return
      current.focus({ preventScroll: true })
      current.scrollIntoView({ block: 'nearest' })
    })
  }
  const numbers = card && (
    <Numbers
      cards={issue.cards}
      attempt={attempt}
      position={position}
      jump={move}
      disabled={editing}
    />
  )
  return (
    <section className={student ? 'at-student-result' : 'card at-panel'}>
      <PromptExit blocker={guard.blocker} />
      {attempt && (
        <div className={student ? 'at-result-summary card' : 'at-note'}>
          <div className={student ? 'at-attempt-heading' : 'at-between'}>
            <h2>Попытка {attempt.number}</h2>
            {attempt.submitted_at ? (
              <small>
                Сдана <WorkTime value={attempt.submitted_at} />
              </small>
            ) : attempt.stopped_at ? (
              'Остановлена'
            ) : (
              'Ещё не сдана'
            )}
          </div>
          <AttemptScore attempt={attempt} />
          {attempt.submitted_at && issue.cards.some((c) => c.origin) && (
            <div className="ex-feedback">
              {(['full', 'partial', 'zero', 'pending', 'skipped'] as const).map((state) => {
                const list = issue.cards.flatMap((c, i) =>
                  questionState(attempt, i + 1, c.max_points) === state ? [i + 1] : [],
                )
                if (!list.length) return null
                const target = list.find((n) => n > position) ?? list[0]!
                return (
                  <button
                    type="button"
                    key={state}
                    data-state={state}
                    disabled={editing}
                    onClick={() => move(target)}
                  >
                    {
                      {
                        full: 'Верно',
                        partial: 'Частично',
                        zero: 'Без баллов',
                        pending: 'На проверке',
                        skipped: 'Пропущено',
                      }[state]
                    }{' '}
                    · {list.length}
                  </button>
                )
              })}
            </div>
          )}
          {student && numbers && (
            <div className="at-result-nav">
              <strong>Вопросы</strong>
              {numbers}
            </div>
          )}
        </div>
      )}
      {!card ? (
        attempt && (
          <p className={student ? 'card at-panel' : undefined}>
            Условия недоступны. Результат попытки сохранён.
          </p>
        )
      ) : (
        <article
          className={student ? 'card at-panel at-result-question' : 'at-stack'}
          ref={question}
          aria-label={'Вопрос ' + (card.origin?.position ?? position)}
          tabIndex={student ? -1 : undefined}
        >
          {!student && numbers}
          <CardView
            card={card}
            number={position}
            issue={issue.id}
            showKey={!student}
            studentResult={student}
          >
            {attempt?.submitted_at && (
              <>
                <div className={student ? 'at-result-answer' : 'at-frame'}>
                  <div className="at-between">
                    <strong>{student ? 'Ваш ответ' : 'Ответ ученика'}</strong>
                    {student && (
                      <AnswerScore attempt={attempt} position={position} max={card.max_points} />
                    )}
                  </div>
                  <ReadAnswer
                    issue={issue.id}
                    origin={card.origin}
                    answer={attempt.answers[position]}
                  />
                </div>
                <Review
                  key={position}
                  issue={issue}
                  attempt={attempt}
                  position={position}
                  onEditing={(v) => {
                    setEditing(v)
                    busy(v)
                  }}
                />
              </>
            )}
          </CardView>
          {(!student || issue.cards.length > 1) && (
            <div className="at-between at-result-steps">
              <Action
                variant="outline"
                disabled={editing || position === 1}
                onClick={() => move(position - 1)}
              >
                <ChevronLeft />
                Назад
              </Action>
              {student && (
                <span aria-live="polite" aria-atomic="true">
                  {position} из {issue.cards.length}
                </span>
              )}
              <Action
                variant="outline"
                disabled={editing || position === issue.cards.length}
                onClick={() => move(position + 1)}
              >
                Дальше
                <ChevronRight />
              </Action>
            </div>
          )}
        </article>
      )}
    </section>
  )
}
