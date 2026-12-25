import { useState } from 'react'
import { Check, PenLine, Repeat2, CalendarClock, CircleCheck } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Failure, type Lesson, type PaymentAction } from '../../api/client'
import { Avatar, Confirm, Notice, Sheet } from '../../ui/primitives'
import { cap, lessonTime, cost, dateOf, lessonState, minutes, pretty } from '../../shared/time'
import { useSave } from '../../shared/useCommand'
import { useWorkspace } from '../../shared/workspace'
import { LessonForm } from './LessonForm'

export function LessonPanel({ id, overlay }: { id: string | null; overlay: boolean }) {
  const { api, profile, lessons, close } = useWorkspace()
  const listed = overlay ? lessons.find((item) => item.id === id) : undefined
  const detail = useQuery({
    queryKey: ['workspace', 'lesson', profile.id, id],
    queryFn: ({ signal }) => api.lesson(id!, signal),
    enabled: !!id && !listed,
  })
  const row = listed ?? detail.data
  if (row) return <LessonCard row={row} />
  if (id && detail.isPending)
    return (
      <div role="status" className="toast">
        Загружаем занятие…
      </div>
    )
  const missing =
    !id || (detail.error instanceof Failure && [403, 404, 422].includes(detail.error.status))
  return (
    <div role="alert" className="toast">
      {missing ? 'Занятие недоступно' : 'Не удалось загрузить занятие'}
      {!missing && <button onClick={() => void detail.refetch()}>Повторить</button>}
      <button onClick={close}>Закрыть</button>
    </div>
  )
}
function LessonCard({ row }: { row: Lesson }) {
  const { api, zone, now, today, close, notify } = useWorkspace()
  const [editing, edit] = useState(false)
  const [confirm, ask] = useState<'cancel' | 'clear-payment'>()
  const [payDate, changeDate] = useState('')
  const cmd = useSave()
  const planned = row.status === 'planned'
  const canEdit = planned && (!row.series_id || Date.parse(row.starts_at) >= now)
  function act(action: PaymentAction) {
    const messages = {
      complete: 'Занятие проведено',
      cancel: 'Занятие отменено',
      'mark-paid': 'Оплата отмечена',
      'clear-payment': 'Отметка оплаты снята',
      payment: 'Дата оплаты изменена',
    }
    ask(undefined)
    void cmd.run(api.act(row, action, zone, payDate), () => {
      notify(messages[action])
      changeDate('')
    })
  }
  if (editing) return <LessonForm row={row} onBack={() => edit(false)} />
  return (
    <Sheet
      title="Занятие"
      id="lesson-card"
      close={close}
      dirty={!!payDate && payDate !== row.paid_on}
    >
      <div className="sheet-body">
        <div className="identity">
          <Avatar name={row.student_name} />
          <div>
            <h2>{row.student_name}</h2>
            <small>{lessonState(row, now)}</small>
          </div>
        </div>
        <div className="date-box">
          <CalendarClock size={23} />
          <div>
            <strong>
              {cap(
                pretty(dateOf(row.starts_at, zone), {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }),
              )}
            </strong>
            <small>
              {lessonTime(row, zone)} · {minutes(row)} мин
            </small>
          </div>
        </div>
        {row.series_id && (
          <span className="meta">
            <Repeat2 size={16} />
            Еженедельное занятие
          </span>
        )}
        <dl className="facts">
          <dt>Стоимость</dt>
          <dd>{cost(row.price)}</dd>
          {row.price > 0 && (
            <>
              <dt>Оплата</dt>
              <dd>
                {row.paid_on ? (
                  <button className="link" onClick={() => changeDate(row.paid_on!)}>
                    Оплачено {pretty(row.paid_on)} <PenLine size={14} />
                  </button>
                ) : (
                  'Не оплачено'
                )}
              </dd>
            </>
          )}
        </dl>
        {payDate && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              act('payment')
            }}
          >
            <label>
              Дата оплаты
              <input
                disabled={cmd.pending}
                type="date"
                required
                max={today}
                value={payDate}
                onChange={(e) => changeDate(e.target.value)}
              />
            </label>
            <div className="actions">
              <button
                disabled={cmd.pending}
                type="button"
                className="link danger"
                onClick={() => ask('clear-payment')}
              >
                Снять оплату
              </button>
              <button
                disabled={cmd.pending}
                type="button"
                className="btn"
                onClick={() => changeDate('')}
              >
                Назад
              </button>
              <button className="btn dark" disabled={cmd.pending}>
                Сохранить
              </button>
            </div>
          </form>
        )}
        <Notice error={cmd.error} retryOriginal={cmd.retryOriginal} />
        {!payDate && (
          <>
            <div className="action-stack">
              {planned && (
                <button
                  className="btn dark"
                  disabled={cmd.pending}
                  data-ui="complete-lesson"
                  onClick={() => act('complete')}
                >
                  <Check />
                  Отметить проведённым
                </button>
              )}
              {row.price > 0 && !row.paid_on && (
                <button
                  className={'btn ' + (!planned ? 'dark' : '')}
                  disabled={cmd.pending}
                  data-ui="mark-paid"
                  onClick={() => act('mark-paid')}
                >
                  <CircleCheck />
                  Отметить оплату
                </button>
              )}
            </div>
            {planned && (
              <div className="split">
                {canEdit && (
                  <button
                    className="link"
                    disabled={cmd.pending}
                    onClick={() => {
                      cmd.clear()
                      edit(true)
                    }}
                  >
                    <PenLine />
                    Изменить
                  </button>
                )}
                <button
                  className="link danger"
                  disabled={cmd.pending}
                  onClick={() => ask('cancel')}
                >
                  Отменить занятие
                </button>
              </div>
            )}
          </>
        )}
      </div>
      {confirm && (
        <Confirm
          title={confirm === 'cancel' ? 'Отменить занятие?' : 'Снять отметку оплаты?'}
          body={
            confirm === 'cancel'
              ? 'Занятие останется в истории. Время освободится.' +
                (row.paid_on ? ' Оплата сохранится.' : '')
              : 'Сумма ' + cost(row.price) + ' будет исключена из оплаченных занятий.'
          }
          ok={confirm === 'cancel' ? 'Отменить занятие' : 'Снять оплату'}
          onNo={() => ask(undefined)}
          onYes={() => act(confirm)}
        />
      )}
    </Sheet>
  )
}
