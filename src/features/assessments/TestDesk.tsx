import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Info } from 'lucide-react'
import { Failure } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Action, Tag } from '../../ui/fenloop/Controls'
import { Almanac, Folio, Pile, Timepiece } from '../../ui/fenloop/Marks'
import { StudyStatus } from '../../ui/fenloop/StudyStatus'
import { Confirm } from '../../ui/primitives'
import { useBank, useTestCommand } from './hooks'
import { Back, DateTime, Feedback, Waiting } from './Shared'
import { Adjust } from './Assign'
import { Results, Solve } from './Attempt'
import { TestDeadline } from './StudentTests'
import { issueStatus, quantity, statusOf, studentStates, type Issue } from './model'
import './student-detail.css'

function StudentOverview({
  issue,
  solving,
  start,
  busy,
}: {
  issue: Issue
  solving: boolean
  start?: () => void
  busy: boolean
}) {
  const { now } = useWorkspace()
  const status = issueStatus(issue, now)
  const warningWindow = (issue.duration || 60) * 60000
  const remaining = issue.due_at ? Date.parse(issue.due_at) - now : Infinity
  const deadline = (
    <div className="at-test-deadline">
      <dt>
        <Almanac size={19} />
        Срок сдачи
      </dt>
      <dd>
        <TestDeadline due={issue.due_at} />
      </dd>
    </div>
  )
  return (
    <div className="at-test-intro">
      <div className="at-test-brief">
        <div className="at-test-heading">
          <h1 id="page-title" tabIndex={-1}>
            {issue.title || 'Тест без названия'}
          </h1>
          <StudyStatus state={studentStates[status].state}>{status}</StudyStatus>
        </div>
        {issue.instruction && <p className="at-text">{issue.instruction}</p>}
        {!solving && (
          <dl className="at-test-facts">
            <div>
              <dt>
                <Folio size={19} />
                Вопросов
              </dt>
              <dd>{issue.count}</dd>
            </div>
            <div>
              <dt>
                <Pile size={19} />
                {start ? 'Попыток осталось' : 'Использовано попыток'}
              </dt>
              <dd>
                {start ? issue.limit - issue.attempt_count : issue.attempt_count} из {issue.limit}
              </dd>
            </div>
            <div>
              <dt>
                <Timepiece size={19} />
                На попытку
              </dt>
              <dd>
                {issue.duration
                  ? quantity(issue.duration, 'минута', 'минуты', 'минут')
                  : 'Без таймера'}
              </dd>
            </div>
            {!start && deadline}
          </dl>
        )}
      </div>
      {start && (
        <div className="at-start-test">
          <dl>{deadline}</dl>
          <Action busy={busy} onClick={start}>
            {issue.attempt_count ? 'Начать новую попытку' : 'Начать тест'}
            <ArrowRight aria-hidden />
          </Action>
        </div>
      )}
      {start && (issue.duration || issue.due_at) && (
        <p className="at-test-notice">
          <Info size={18} aria-hidden />
          <span>
            {remaining < warningWindow && (
              <strong>До сдачи осталось около {Math.ceil(remaining / 60000)} мин. </strong>
            )}
            {issue.duration ? 'Когда время закончится' : 'Когда наступит срок сдачи'}, мы отправим
            только сохранённые ответы.
          </span>
        </p>
      )}
    </div>
  )
}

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
  const examMode = solving && issue.cards.some((c) => c.origin)
  const canStart = student && !active && !closed && !expired && issue.attempt_count < issue.limit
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
      {examMode ? (
        <div className="ex-toolbar">
          {back}
          <h1 id="page-title" tabIndex={-1}>
            {issue.title || 'Тест'}
          </h1>
          {issue.instruction && (
            <details>
              <summary>Инструкция</summary>
              <p className="at-text">{issue.instruction}</p>
            </details>
          )}
        </div>
      ) : (
        back
      )}
      {detail.isError && <Waiting query={detail} />}
      {!examMode && (
        <section className={student ? 'card at-panel at-test-overview' : 'card at-panel'}>
          {student ? (
            <StudentOverview
              issue={issue}
              solving={solving}
              start={canStart ? () => ask('start') : undefined}
              busy={task.pending}
            />
          ) : (
            <>
              <div className="at-between">
                <h2>{issue.title || 'Тест без названия'}</h2>
                <Tag>{issueStatus(issue, now)}</Tag>
              </div>
              <strong>{name || 'Ученик из архива'}</strong>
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
              {issue.instruction && <p className="at-text">{issue.instruction}</p>}
            </>
          )}
          {issue.corrected_at && (
            <small>
              Карточки обновлены <DateTime value={issue.corrected_at} />
            </small>
          )}
          {issue.best != null && (
            <strong>Лучший результат — {issue.best.toLocaleString('ru-RU')}</strong>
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
      )}
      {!solving && issue.attempts.length > 1 && (
        <div className="at-row" role="group" aria-label="Выбор попытки">
          {issue.attempts.map((a) => (
            <Action
              key={a.id}
              variant={selected?.id === a.id ? 'quiet' : 'outline'}
              aria-pressed={selected?.id === a.id}
              disabled={editing}
              onClick={() => pick(a.id)}
            >
              {student ? 'Попытка ' : '№ '}
              {a.number} — {statusOf(a)}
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
