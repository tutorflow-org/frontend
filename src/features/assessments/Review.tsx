import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Action, Tag } from '../../ui/fenloop/Controls'
import { QuickComments } from '../../ui/fenloop/QuickComments'
import { useBank, useTestCommand } from './hooks'
import { canRecheck, pageSize, type Attempt, type Issue, type Card } from './model'
import { DateTime, Feedback, PageButtons, Waiting } from './Shared'

function IssueLabel({ id, attempt }: { id: string; attempt?: string }) {
  const { tests, key } = useBank()
  const { students } = useWorkspace()
  const info = useQuery({
    queryKey: [...key, 'issue', id],
    queryFn: ({ signal }) => tests.issue(false, id, signal),
    staleTime: 30000,
  })
  const detail = info.data
  if (!detail) return <Waiting query={info} />
  const number = detail.attempts.find((a) => a.id === attempt)?.number
  return (
    <span>
      <strong>
        {students.find((s) => s.id === detail.student_id)?.name ?? 'Ученик из архива'}
      </strong>{' '}
      — {detail.title || 'Без названия'}
      {number ? ', попытка ' + number : ''}
    </span>
  )
}
const outcomes = {
  updated: 'Обновлено',
  changed: 'Версия изменилась',
  started: 'Уже начат',
  unavailable: 'Недоступно',
}
export function Corrections({ source, replacement }: { source: string; replacement: string }) {
  const { key, tests } = useBank()
  const task = useTestCommand()
  const query = useQuery({
    queryKey: [...key, 'candidates', source],
    queryFn: ({ signal }) => tests.candidates(source, signal),
  })
  const [offset, setOffset] = useState(0)
  const [targets, select] = useState<Models['ChangeTarget'][]>([])
  const [result, setResult] = useState<Models['CorrectionResult']>()
  async function apply() {
    const body = { source, replacement, targets }
    const data = await task.run(['correct', body], (key) => tests.correct(body, key))
    if (data) setResult(data)
  }
  if (result)
    return (
      <section className="card at-panel">
        <h3>Результат замены</h3>
        {Object.entries(result.results).map(([id, status]) => (
          <div className="at-between" key={id}>
            <IssueLabel id={id} />
            <Tag>{outcomes[status]}</Tag>
          </div>
        ))}
      </section>
    )
  if (!query.data) return <Waiting query={query} />
  if (!query.data.length) return null
  return (
    <section className="card at-panel">
      <h3>Заменить карточку в выданных тестах</h3>
      <p>Замена возможна до начала первой попытки. Выберите по одному вопросу для каждой работы.</p>
      {query.data.slice(offset, offset + pageSize).map((c) => (
        <div className="at-between" key={c.issue_id}>
          <IssueLabel id={c.issue_id} />
          {c.started ? (
            <Tag>Уже начат</Tag>
          ) : (
            <label>
              Вопрос
              <select
                disabled={task.pending}
                value={targets.find((t) => t.issue_id === c.issue_id)?.position ?? ''}
                onChange={(e) => {
                  const next = targets.filter((t) => t.issue_id !== c.issue_id)
                  if (e.target.value)
                    next.push({
                      issue_id: c.issue_id,
                      version_id: c.version_id,
                      position: Number(e.target.value),
                    })
                  select(next)
                }}
              >
                <option value="">Не менять</option>
                {c.positions.map((p) => (
                  <option key={p} value={p}>
                    № {p}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      ))}
      <PageButtons offset={offset} total={query.data.length} set={setOffset} />
      {targets.length > 100 && <p>За один раз можно изменить до 100 тестов.</p>}
      <Feedback error={task.error} />
      <Action
        disabled={!targets.length || targets.length > 100}
        busy={task.pending}
        onClick={() => void apply()}
      >
        Заменить в выбранных тестах ({targets.length})
      </Action>
    </section>
  )
}

function RecheckPlan({ body, close }: { body: Models['RecheckInput']; close: () => void }) {
  const { tests, key } = useBank()
  const { notify } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const task = useTestCommand()
  const plan = useQuery({
    queryKey: [...key, 'recheck', body],
    queryFn: ({ signal }) => tests.preview(body, signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const preview = plan.data
  if (!preview) return <Waiting query={plan} />
  async function apply(token: string) {
    const changes = { ...body, token }
    if (await task.run(['recheck', changes], (key) => tests.recheck(changes, key))) {
      notify('Ключ обновлён. Перепроверка завершена.')
      close()
    }
  }
  return (
    <div className="at-stack">
      <p>Новый ключ применяется ко всем выдачам этой версии. Ручные оценки сохранятся.</p>
      {!preview.items.length && <p>Сданных попыток пока нет.</p>}
      {preview.items.slice(offset, offset + pageSize).map((item) => (
        <div className="at-between" key={item.attempt_id}>
          <IssueLabel id={item.issue_id} attempt={item.attempt_id} />
          <strong>
            {item.before ?? 'Без оценки'} → {item.after ?? 'Без оценки'}
            {item.manual ? ' (вручную)' : ''}
          </strong>
        </div>
      ))}
      <PageButtons offset={offset} total={preview.items.length} set={setOffset} />
      <Feedback error={task.error} />
      <Action busy={task.pending || plan.isFetching} onClick={() => void apply(preview.token)}>
        Применить ключ и перепроверить
      </Action>
    </div>
  )
}
function Recheck({
  card,
  version,
  position,
  close,
}: {
  card: Card
  version: string
  position: number
  close: () => void
}) {
  const [text, change] = useState(card.keys.join('\n'))
  const [body, setBody] = useState<Models['RecheckInput']>()
  const keys = text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  const invalid =
    !keys.length ||
    keys.length > 100 ||
    keys.some((k) => k.length > 500 || (card.options.length && !card.options.includes(k))) ||
    new Set(keys).size !== keys.length ||
    (card.kind === 'single' && keys.length !== 1)
  return (
    <div className="at-frame">
      <h3>Перепроверка вопроса № {position}</h3>
      <label>
        Новый ключ, по одному ответу в строке
        <textarea
          rows={3}
          value={text}
          onChange={(e) => {
            change(e.target.value)
            setBody(undefined)
          }}
        />
      </label>
      {invalid && <small>Проверьте ответы. Укажите допустимые значения без повторов.</small>}
      {body ? (
        <RecheckPlan key={JSON.stringify(body.keys)} body={body} close={close} />
      ) : (
        <Action disabled={invalid} onClick={() => setBody({ version_id: version, keys, position })}>
          Посмотреть изменения
        </Action>
      )}
      <Action variant="plain" onClick={close}>
        Отмена
      </Action>
    </div>
  )
}

export function Review({
  issue,
  attempt,
  position,
  onEditing,
}: {
  issue: Issue
  attempt: Attempt
  position: number
  onEditing: (value: boolean) => void
}) {
  const { tests, student } = useBank()
  const { profile, notify } = useWorkspace()
  const task = useTestCommand()
  const card = issue.cards[position - 1]
  const grade = attempt.grades[position]
  const [action, edit] = useState<'grade' | 'overall' | 'recheck'>()
  const [comment, change] = useState('')
  const [points, give] = useState('')
  const [revision, setRevision] = useState(attempt.revision)
  function start(next: typeof action) {
    edit(next)
    onEditing(!!next)
    setRevision(attempt.revision)
    change((next === 'grade' ? grade?.comment : attempt.comment) ?? '')
    give(String(grade?.points ?? ''))
    task.setError('')
  }
  if (!card || !attempt.submitted_at) return null
  const allowed = !student && !issue.cancelled_at
  const gradeDetails = grade && (!student || grade.comment || grade.history.length > 1)
  if (student && !gradeDetails && !attempt.comment) return null
  async function save() {
    const body: Models['AttemptGrade'] =
      action === 'grade'
        ? { revision, position, points: Number(points), comment: comment.trim() || null }
        : { revision, comment: comment.trim() || null }
    if (
      await task.run(['grade', issue.id, attempt.id, body], (key) =>
        tests.grade(issue.id, attempt.id, body, key),
      )
    ) {
      notify(action === 'grade' ? 'Оценка сохранена' : 'Комментарий сохранён')
      start(undefined)
    }
  }
  return (
    <div className="at-stack">
      {grade && gradeDetails && (
        <div className="at-note">
          {student ? (
            grade.comment && <strong>Комментарий репетитора</strong>
          ) : (
            <strong>
              {grade.points == null
                ? 'На ручной проверке'
                : grade.points + ' из ' + card.max_points}
            </strong>
          )}
          {grade.comment && <p className="at-text">{grade.comment}</p>}
          {grade.history.length > 1 && (
            <details>
              <summary>История проверки</summary>
              {grade.history.map((item, i) => (
                <div className="at-stack" key={i}>
                  <small>
                    <DateTime value={item.at} />, {item.manual ? 'вручную' : 'автоматически'}
                  </small>
                  <span>
                    {item.points?.toLocaleString('ru-RU') ?? 'Без оценки'} {item.comment}
                  </span>
                </div>
              ))}
            </details>
          )}
        </div>
      )}
      {attempt.comment && <p className="at-text">Комментарий ко всей работе — {attempt.comment}</p>}
      {allowed &&
        (!action ? (
          <div className="at-row">
            <Action onClick={() => start('grade')}>
              {grade?.points == null ? 'Оценить ответ' : 'Изменить оценку'}
            </Action>
            <Action variant="outline" onClick={() => start('overall')}>
              Комментарий к работе
            </Action>
            {canRecheck(card) && (
              <Action variant="plain" onClick={() => start('recheck')}>
                Перепроверить ключ
              </Action>
            )}
          </div>
        ) : action === 'recheck' && canRecheck(card) ? (
          <Recheck
            card={card}
            version={issue.version_id}
            position={position}
            close={() => start(undefined)}
          />
        ) : (
          <form
            className="at-frame"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            {action === 'grade' && (
              <label>
                Баллы из {card.max_points}
                <input
                  type="number"
                  step={card.origin ? 1 : 0.5}
                  min={0}
                  max={card.max_points}
                  required
                  value={points}
                  onChange={(e) => give(e.target.value)}
                />
              </label>
            )}
            <label>
              {action === 'grade' ? 'Комментарий к ответу' : 'Комментарий ко всей работе'}
              <textarea
                rows={3}
                maxLength={10000}
                value={comment}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <QuickComments
              owner={profile.id}
              key={profile.id}
              insert={(value) => change([comment.trim(), value].filter(Boolean).join(' '))}
            />
            <Feedback error={task.error} />
            {revision !== attempt.revision && (
              <p>Проверка обновилась. Сравните результат и подтвердите сохранение ещё раз.</p>
            )}
            <div className="at-row">
              {revision !== attempt.revision ? (
                <Action variant="outline" onClick={() => setRevision(attempt.revision)}>
                  Я сверил результат
                </Action>
              ) : (
                <Action type="submit" busy={task.pending}>
                  Сохранить
                </Action>
              )}
              <Action variant="plain" disabled={task.pending} onClick={() => start(undefined)}>
                Отмена
              </Action>
            </div>
          </form>
        ))}
    </div>
  )
}
