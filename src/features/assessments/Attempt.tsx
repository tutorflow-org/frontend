import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Check } from 'lucide-react'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Action, Tag } from '../../ui/fenloop/Controls'
import { AttachmentInputs, useFileQueue } from '../materials/AttachmentInputs'
import { CardView, Feedback, ReadAnswer, DateTime, PromptExit } from './Shared'
import { useBank, useTestCommand, useDeparture } from './hooks'
import { answerValid, timeLeft, type Answer, type Attempt, type Issue } from './model'
import { Review } from './Review'

function Numbers({
  cards,
  attempt,
  position,
  jump,
  disabled,
}: {
  cards: Models['PublicCard'][]
  attempt?: Attempt
  position: number
  jump: (n: number) => void
  disabled: boolean
}) {
  return (
    <div className="at-numbers" role="group" aria-label="Перейти к вопросу">
      {cards.map((card, i) => {
        const number = card.origin?.position ?? i + 1
        const done = !!attempt?.answers[i + 1]
        return (
          <button
            key={i}
            aria-label={'Вопрос ' + number + (done ? ', ответ сохранён' : '')}
            type="button"
            disabled={disabled}
            aria-pressed={i + 1 === position}
            onClick={() => jump(i + 1)}
          >
            {number}
            {done && <Check size={14} />}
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
}: {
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
  const [selected, select] = useState(initial?.selected ?? [])
  const [fileChanges, mark] = useState(false)
  const queue = useFileQueue(
    (initial?.files ?? []).map((id, i) => ({ id, title: 'Файл ' + (i + 1) })),
    mark,
  )
  const [next, request] = useState<number>()
  const task = useTestCommand()
  const dirty =
    text !== (initial?.text ?? '') ||
    JSON.stringify(initial?.selected ?? []) !== JSON.stringify(selected) ||
    fileChanges
  const guard = useDeparture(dirty)
  const expired = !!attempt.deadline && Date.parse(attempt.deadline) <= now
  const busy = task.pending || queue.uploading
  const conflict = !busy && JSON.stringify(initial) !== JSON.stringify(saved)
  const valid = answerValid(card.kind, { text, selected, files: queue.items.map((i) => i.key) })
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
    else await queue.prepare((files) => send({ text: text || null, selected, files }))
  }
  return (
    <>
      <PromptExit blocker={guard.blocker} />
      <Numbers
        cards={issue.cards}
        attempt={attempt}
        position={position}
        jump={jump}
        disabled={busy}
      />
      <CardView card={card} number={position} issue={issue.id} options={false} />
      <div className="at-frame">
        <fieldset className="at-stack" disabled={busy || expired}>
          {card.kind === 'single' || card.kind === 'multiple' ? (
            <>
              <legend>
                {card.kind === 'single' ? 'Выберите один ответ' : 'Выберите все подходящие ответы'}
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
            <label>
              Краткий ответ
              <input
                value={text}
                autoComplete="off"
                maxLength={500}
                onChange={(e) => change(e.target.value)}
              />
            </label>
          ) : (
            <>
              {card.kind === 'free' && (
                <label>
                  Ваше решение
                  <textarea
                    rows={6}
                    value={text}
                    maxLength={50000}
                    onChange={(e) => change(e.target.value)}
                  />
                </label>
              )}
              <AttachmentInputs queue={queue} />
            </>
          )}
          {conflict ? (
            <div className="at-note" role="alert" data-ui="answer-conflict">
              <strong>Ответ изменился в другой вкладке.</strong>
              <p>Сейчас сохранено</p>
              <ReadAnswer issue={issue.id} answer={saved} />
              {dirty && <p>Ваш вариант остался в поле выше. Сравните ответы перед сохранением.</p>}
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
        <div className="at-between">
          <Action
            variant="outline"
            disabled={busy || position === 1}
            onClick={() => jump(position - 1)}
          >
            <ChevronLeft />
            Назад
          </Action>
          {position < issue.cards.length && (
            <Action variant="outline" disabled={busy} onClick={() => jump(position + 1)}>
              Дальше
              <ChevronRight />
            </Action>
          )}
          <Action disabled={busy || expired} onClick={() => jump(0)}>
            Сдать тест
          </Action>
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
  return (
    <section className="card at-panel">
      <div className="at-between">
        <strong>
          Попытка {attempt.number} из {issue.limit}
        </strong>
        {attempt.deadline && <Timer until={attempt.deadline} refresh={refresh} />}
        <Tag>
          Сохранено {issue.cards.length - missing.length} из {issue.cards.length}
        </Tag>
      </div>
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
  return (
    <section className="card at-panel">
      <PromptExit blocker={guard.blocker} />
      {attempt && (
        <div className="at-note">
          <div className="at-between">
            <strong>Попытка {attempt.number}</strong>
            {attempt.submitted_at ? (
              <DateTime value={attempt.submitted_at} />
            ) : attempt.stopped_at ? (
              'Остановлена'
            ) : (
              'Ещё не сдана'
            )}
          </div>
          {attempt.submitted_at &&
            (attempt.pending ? (
              <p>
                За проверенные ответы — {attempt.earned} баллов. Ждут проверки — {attempt.pending}.
              </p>
            ) : (
              <h2>
                {attempt.score} из {attempt.max_points}, {attempt.percent}%
              </h2>
            ))}
        </div>
      )}
      {!card ? (
        attempt && <p>Условия недоступны. Результат попытки сохранён.</p>
      ) : (
        <>
          <Numbers
            cards={issue.cards}
            attempt={attempt}
            position={position}
            jump={choose}
            disabled={editing}
          />
          <CardView card={card} number={position} issue={issue.id} showKey={!student} />
          {attempt?.submitted_at && (
            <>
              <div className="at-frame">
                <strong>{student ? 'Ваш ответ' : 'Ответ ученика'}</strong>
                <ReadAnswer issue={issue.id} answer={attempt.answers[position]} />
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
          <div className="at-between">
            <Action
              variant="outline"
              disabled={editing || position === 1}
              onClick={() => choose(position - 1)}
            >
              <ChevronLeft />
              Назад
            </Action>
            <Action
              variant="outline"
              disabled={editing || position === issue.cards.length}
              onClick={() => choose(position + 1)}
            >
              Дальше
              <ChevronRight />
            </Action>
          </div>
        </>
      )}
    </section>
  )
}
