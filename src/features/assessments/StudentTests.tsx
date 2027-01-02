import type { Models } from '../../api/client'
import { clock, dateOf, pretty, shift } from '../../shared/time'
import { useWorkspace } from '../../shared/workspace'
import { StudyStatus } from '../../ui/fenloop/StudyStatus'
import { issueStatus, pointsLabel, quantity, studentStates } from './model'
import './student-tests.css'

type Test = Models['IssueSummary']

export function TestDeadline({ due }: { due: string | null }) {
  const { today, zone } = useWorkspace()
  if (!due) return <span className="at-no-date">Без срока</span>
  const date = dateOf(due, zone)
  const year = date.slice(0, 4)
  const day =
    date === today
      ? 'Сегодня'
      : date === shift(today, 1)
        ? 'Завтра'
        : pretty(date) + (year === today.slice(0, 4) ? '' : ' ' + year)
  return (
    <time dateTime={due}>
      {day}
      <small>до {clock(due, zone)}</small>
    </time>
  )
}

export function IssuedTests({ items, open }: { items: Test[]; open: (id: string) => void }) {
  const { now, profile, students } = useWorkspace()
  const tutor = profile.role === 'tutor'
  return (
    <section className="at-student-tests" aria-label="Выданные тесты">
      <div className="card at-tests-list">
        <div className="at-tests-head" aria-hidden="true">
          <span>Название</span>
          <span>Срок сдачи</span>
          <span>Попытки</span>
          <span>Статус</span>
        </div>
        {items.map((item) => {
          const status = issueStatus(item, now)
          const { state, action } = studentStates[status]
          const review = tutor && status === 'На проверке'
          return (
            <button
              type="button"
              className="at-test-row"
              key={item.id}
              data-ui="issued-test"
              data-entity={item.id}
              onClick={() => open(item.id)}
            >
              <span className="at-test-name">
                <strong>{item.title || 'Тест без названия'}</strong>
                <small>
                  {tutor ? (
                    (students.find((s) => s.id === item.student_id)?.name ?? 'Ученик из архива')
                  ) : (
                    <>
                      {quantity(item.count, 'вопрос', 'вопроса', 'вопросов')},{' '}
                      {item.duration
                        ? quantity(item.duration, 'минута', 'минуты', 'минут')
                        : 'без таймера'}
                    </>
                  )}
                </small>
              </span>
              <span className="at-test-due">
                <span className="at-test-label">Срок сдачи</span>
                <TestDeadline due={item.due_at} />
              </span>
              <span className="at-test-tries">
                <span className="at-test-label">Попытки</span>
                {item.attempt_count} из {item.limit}
              </span>
              <span className="at-test-state">
                <StudyStatus state={state}>{status}</StudyStatus>
                {item.best != null && (
                  <small>
                    <span className="sr-only">Лучший результат </span>
                    {pointsLabel(item.best)}
                  </small>
                )}
              </span>
              <span
                className="at-test-action"
                data-primary={tutor ? review : status === 'Выдан' || status === 'В работе'}
              >
                {tutor ? (review ? 'Проверить' : 'Открыть') : action}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
