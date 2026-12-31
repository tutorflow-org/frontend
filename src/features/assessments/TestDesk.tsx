import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Failure } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Action, Tag } from '../../ui/fenloop/Controls'
import { Confirm } from '../../ui/primitives'
import { useBank, useTestCommand } from './hooks'
import { Back, DateTime, Feedback, Waiting } from './Shared'
import { Adjust } from './Assign'
import { Results, Solve } from './Attempt'
import { issueStatus, statusOf } from './model'

export function TestDesk({ id }: { id: string }) {
  const { student, tests, key, go, params } = useBank()
  const { students, now, notify } = useWorkspace()
  const [picked, pick] = useState<string>()
  const [editing, edit] = useState(false)
  const [adjust, open] = useState(false)
  const [confirm, ask] = useState<'start' | 'stop'>()
  const task = useTestCommand()
  const detail = useQuery({
    queryKey: [...key, 'issue', id],
    queryFn: ({ signal }) => tests.issue(student, id, signal),
    refetchInterval: 15000,
    gcTime: 0,
    retry: 1,
  })
  const back = (
    <Back
      onClick={() => go(student ? {} : { tab: 'issues', batch: params.get('batch') ?? undefined })}
    >
      {student ? 'Все тесты' : 'К выданным тестам'}
    </Back>
  )
  const issue = detail.data
  const unavailable =
    detail.error instanceof Failure && [401, 403, 404].includes(detail.error.status)
  if (!issue || unavailable)
    return (
      <>
        {back}
        <Waiting query={detail} />
      </>
    )
  const name = students.find((s) => s.id === issue.student_id)?.name
  const active = issue.attempts.find((a) => a.id === issue.active_attempt)
  const selected =
    issue.attempts.find((a) => a.id === picked) ??
    (!student ? issue.attempts.find((a) => a.pending > 0) : active) ??
    issue.attempts.at(-1)
  const closed = !!issue.cancelled_at || issue.archived
  const expired = !!issue.due_at && Date.parse(issue.due_at) <= now
  const solving = student && !!active && !closed && !!issue.cards.length
  const canStart = student && !active && !closed && !expired && issue.attempt_count < issue.limit
  const duration = issue.duration ? issue.duration * 60000 : Infinity
  const remaining = issue.due_at ? Date.parse(issue.due_at) - now : Infinity
  async function send() {
    ask(undefined)
    if (confirm === 'stop') {
      if (await task.run(['cancel', id], (key) => tests.cancel(id, key))) notify('Тест отменён')
    } else {
      const data = await task.run(['start', id], (key) => tests.start(id, key))
      if (data) pick(data.id)
    }
  }
  return (
    <>
      {back}
      {detail.isError && <Waiting query={detail} />}
      <section className="card at-panel">
        <div className="at-between">
          <h2>{issue.title || 'Тест без названия'}</h2>
          <Tag>{issueStatus(issue, now)}</Tag>
        </div>
        {!student && <strong>{name || 'Ученик из архива'}</strong>}
        {!solving && (
          <>
            <div className="at-row">
              <span>Вопросов — {issue.count}</span>
              <span>
                Попытки {issue.attempt_count} из {issue.limit}
              </span>
              <span>{issue.duration ? issue.duration + ' мин. на попытку' : 'Без таймера'}</span>
            </div>
            <span>
              {issue.due_at ? (
                <>
                  До <DateTime value={issue.due_at} />
                </>
              ) : (
                'Без срока сдачи'
              )}
            </span>
          </>
        )}
        {issue.instruction && <p className="at-text">{issue.instruction}</p>}
        {issue.corrected_at && (
          <small>
            Карточки обновлены <DateTime value={issue.corrected_at} />
          </small>
        )}
        {issue.best != null && <strong>Лучший результат — {issue.best}</strong>}
        {canStart && (
          <>
            {remaining < duration && (
              <p>До общего срока осталось около {Math.ceil(remaining / 60000)} мин.</p>
            )}
            {(issue.duration || issue.due_at) && (
              <p>
                По окончании времени или при наступлении срока работа сдастся автоматически.
                Учитываются только сохранённые ответы.
              </p>
            )}
            <Action busy={task.pending} onClick={() => ask('start')}>
              {issue.attempt_count ? 'Начать новую попытку' : 'Начать тест'}
            </Action>
          </>
        )}
        {!student &&
          !closed &&
          (adjust ? (
            <Adjust issue={issue} close={() => open(false)} />
          ) : (
            <div className="at-row">
              <Action
                disabled={editing || task.pending}
                variant="outline"
                onClick={() => open(true)}
              >
                Срок и попытки
              </Action>
              <Action
                disabled={editing || task.pending}
                variant="plain"
                onClick={() => ask('stop')}
              >
                Отменить тест
              </Action>
            </div>
          ))}
        <Feedback error={task.error} />
        {confirm && (
          <Confirm
            title={confirm === 'stop' ? 'Отменить тест?' : 'Начать попытку?'}
            body={
              confirm === 'stop'
                ? 'Ученик потеряет доступ к вопросам. Активная попытка будет остановлена.'
                : 'Будет использована одна попытка. ' +
                  (issue.duration
                    ? 'Таймер идёт даже при закрытии страницы.'
                    : 'Сохранённые ответы останутся доступны до сдачи.')
            }
            ok={confirm === 'stop' ? 'Отменить тест' : 'Начать'}
            onNo={() => ask(undefined)}
            onYes={() => void send()}
          />
        )}
      </section>
      {!solving && issue.attempts.length > 1 && (
        <div className="at-row">
          {issue.attempts.map((a) => (
            <Action
              key={a.id}
              variant={selected?.id === a.id ? 'quiet' : 'outline'}
              aria-pressed={selected?.id === a.id}
              disabled={editing}
              onClick={() => pick(a.id)}
            >
              № {a.number} — {statusOf(a)}
            </Action>
          ))}
        </div>
      )}
      {solving ? (
        <Solve key={active.id} issue={issue} attempt={active} refresh={detail.refetch} />
      ) : (
        !adjust &&
        (selected || !student) && (
          <Results
            key={selected?.id ?? 'preview'}
            issue={issue}
            attempt={selected}
            busy={(value) => {
              if (value) pick(selected?.id)
              edit(value)
            }}
          />
        )
      )}
    </>
  )
}
