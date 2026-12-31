import { Link } from 'react-router'
import { useLive } from '../../learning/context'
import { lessonTopic } from '../../shared/calendar'
import { useState } from 'react'
import { Check, PenLine, Repeat2, CalendarClock, CircleCheck, Ellipsis, Trash2 } from 'lucide-react'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { useQuery } from '@tanstack/react-query'
import { Failure, type Lesson, type PaymentAction } from '../../api/client'
import { Avatar, Confirm, Notice, Sheet } from '../../ui/primitives'
import { cap, lessonTime, cost, dateOf, lessonState, minutes, pretty } from '../../shared/time'
import { useSave } from '../../shared/useCommand'
import { useWorkspace } from '../../shared/workspace'
import { RelatedHomework } from '../homework/Homework'
import { AttachedMaterials } from '../materials/Materials'
import { LessonForm } from './LessonForm'
import { LessonRemoval } from './LessonRemoval'
import { ConflictNotice, confirmSlots } from './ConflictNotice'
import { useLessonUndo } from './LessonUndo'
import { dayNames, shortDate } from './weekly'
import '../../styles/lessonActions.css'

type Editor = 'one' | 'following' | 'delete' | 'finish'

export function LessonPanel({ id, overlay }: { id: string | null; overlay: boolean }) {
  const { api, profile, lessons, close } = useWorkspace()
  const [editor, edit] = useState<Editor>()
  const listed = overlay ? lessons.find((item) => item.id === id) : undefined
  const detail = useQuery({
    queryKey: ['workspace', 'lesson', profile.id, id],
    queryFn: ({ signal }) => api.lesson(id!, signal),
    enabled: !!id && !listed && (!editor || editor === 'one'),
    initialData: listed,
    gcTime: 0,
  })
  const row = listed ?? detail.data
  if (row) {
    if (editor === 'one' || editor === 'following')
      return <LessonForm row={row} scope={editor} onBack={() => edit(undefined)} />
    if (editor === 'delete' || editor === 'finish')
      return <LessonRemoval row={row} action={editor} onBack={() => edit(undefined)} />
    return <LessonCard row={row} edit={edit} />
  }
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
function LessonCard({ row, edit }: { row: Lesson; edit: (editor: Editor) => void }) {
  const live = useLive()
  const { api, zone, now, today, close, notify } = useWorkspace()
  const undo = useLessonUndo()
  const [confirm, ask] = useState<'cancel' | 'clear-payment'>()
  const [payment, changePayment] = useState<{ initial: Lesson; date: string }>()
  const payDate = payment?.date ?? ''
  const cmd = useSave()
  const planned = row.status === 'planned'
  const canEditSeries =
    !!row.series_id && !row.student_archived && planned && Date.parse(row.starts_at) >= now
  const quickUndo = undo.lessonId === row.id && row.status === 'cancelled'
  const busy = cmd.pending || undo.pending
  const conflicts = cmd.error?.conflicts ?? []
  const paymentChanged =
    !!payment &&
    (payment.initial.payment_version !== row.payment_version ||
      payment.initial.price !== row.price ||
      payment.initial.paid_on !== row.paid_on)
  const paymentBlocked = paymentChanged || cmd.error?.code === 'payment_changed'
  function restore() {
    if (row.status !== 'completed' && row.status !== 'cancelled') return
    void cmd.run(
      api.restoreLesson(row.id, {
        status: row.status,
        version: row.version,
        confirmed_overlaps: confirmSlots(conflicts),
      }),
      () => {
        undo.clear()
        notify('Отметка снята')
      },
    )
  }
  function act(action: PaymentAction) {
    ask(undefined)
    if (paymentBlocked && (action === 'payment' || action === 'clear-payment')) return
    const messages = {
      complete: 'Занятие проведено',
      cancel: 'Занятие отменено',
      'mark-paid': 'Оплата отмечена',
      'clear-payment': 'Отметка оплаты снята',
      payment:
        action === 'payment' && payment?.initial.paid_on?.slice(0, 7) !== payDate.slice(0, 7)
          ? 'Оплата учтена за ' + pretty(payDate, { month: 'long', year: 'numeric' })
          : 'Дата оплаты изменена',
    }
    void cmd.run(api.act(payment?.initial ?? row, action, zone, payDate), (result) => {
      if (action === 'cancel' && 'version' in result && typeof result.version === 'string') {
        undo.offer({ id: result.id, version: result.version })
      } else {
        if (undo.lessonId === row.id) undo.clear()
        notify(messages[action])
      }
      changePayment(undefined)
    })
  }
  return (
    <Sheet
      title="Занятие"
      id="lesson-card"
      close={close}
      dirty={!!payment && payDate !== payment.initial.paid_on}
    >
      <div className="sheet-body">
        <div className="identity">
          <Avatar personId={row.student_id} name={row.student_name} />
          <div>
            <h2>{row.student_name}</h2>
            {lessonTopic(row) && <p className="lesson-topic">{lessonTopic(row)}</p>}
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
              {lessonTime(row, zone)}, {minutes(row)} мин
            </small>
          </div>
        </div>
        {row.series_id && (
          <span className="meta">
            <Repeat2 size={16} />
            Еженедельно, {dayNames(row.series_days ?? [])}
            {row.series_until ? ' до ' + shortDate(row.series_until) : ', без даты окончания'}
            {row.series_timezone && row.series_timezone !== zone && ', ' + row.series_timezone}
          </span>
        )}
        {row.student_archived && <p className="meta">Ученик в архиве</p>}
        <dl className="facts">
          <dt>Стоимость</dt>
          <dd>{cost(row.price)}</dd>
          {row.price > 0 && (
            <>
              <dt>Оплата</dt>
              <dd>
                {row.paid_on ? (
                  <button
                    className="link"
                    disabled={busy || !!payment}
                    onClick={() => {
                      cmd.clear()
                      changePayment({ initial: row, date: row.paid_on! })
                    }}
                  >
                    Оплачено {shortDate(row.paid_on)} <PenLine size={14} />
                  </button>
                ) : (
                  'Не оплачено'
                )}
              </dd>
            </>
          )}
        </dl>
        {payment && (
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
                disabled={busy || paymentBlocked}
                type="date"
                required
                max={today}
                value={payDate}
                onChange={(e) => changePayment({ ...payment, date: e.target.value })}
              />
            </label>
            {!busy && paymentChanged && (
              <div className="notice" role="alert">
                {row.paid_on ? (
                  <>
                    Оплата изменилась. Проверьте сумму и дату в карточке. Ваши изменения не
                    применены.
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        cmd.clear()
                        changePayment({
                          initial: row,
                          date: payDate === payment.initial.paid_on ? row.paid_on! : payDate,
                        })
                      }}
                    >
                      Продолжить с новыми данными
                    </button>
                  </>
                ) : (
                  'Отметку оплаты уже сняли. Введённая дата не сохранена.'
                )}
              </div>
            )}
            <div className="actions">
              <button
                disabled={busy || paymentBlocked}
                type="button"
                className="link danger"
                onClick={() => ask('clear-payment')}
              >
                Снять оплату
              </button>
              <button
                disabled={busy}
                type="button"
                className="btn"
                onClick={() => {
                  cmd.clear()
                  changePayment(undefined)
                }}
              >
                Назад
              </button>
              <button className="btn dark" disabled={busy || paymentBlocked}>
                Сохранить
              </button>
            </div>
          </form>
        )}
        {paymentChanged ? null : cmd.error?.code === 'payment_changed' &&
          !payment &&
          row.paid_on ? (
          <div className="notice" role="alert">
            Оплата уже отмечена. Проверьте сумму и дату в карточке.
          </div>
        ) : conflicts.length ? (
          <ConflictNotice conflicts={conflicts} zone={zone} />
        ) : (
          <Notice error={cmd.error} retryOriginal={cmd.retryOriginal} />
        )}
        {quickUndo && undo.prompt}
        {!payment && (
          <>
            <div className="action-stack">
              {planned && (
                <button
                  className="btn dark"
                  disabled={busy}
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
                  disabled={busy}
                  data-ui="mark-paid"
                  onClick={() => act('mark-paid')}
                >
                  <CircleCheck />
                  Отметить оплату
                </button>
              )}
            </div>
            {!planned && !quickUndo && (
              <div className="actions lesson-restore">
                {conflicts.length > 0 && (
                  <button className="link" disabled={busy} onClick={cmd.clear}>
                    Оставить как есть
                  </button>
                )}
                <button className="btn" disabled={busy} data-ui="restore-lesson" onClick={restore}>
                  {conflicts.length
                    ? 'Вернуть с пересечением'
                    : row.status === 'cancelled'
                      ? 'Снять отмену'
                      : 'Снять проведение'}
                </button>
              </div>
            )}
            {live && (
              <>
                <RelatedHomework
                  lesson={row.id}
                  student={row.student_id}
                  archived={row.student_archived}
                />
                {!row.student_archived && row.assignment_connection_id && (
                  <Link
                    className="link"
                    to={'/tutor/bank?lesson=' + row.id + '&student=' + row.student_id}
                  >
                    Выдать тест к занятию
                  </Link>
                )}
                <AttachedMaterials
                  lesson={row.id}
                  student={row.student_id}
                  archived={row.student_archived}
                />
              </>
            )}
            <div className="split lesson-links">
              <button
                className="link"
                disabled={busy}
                onClick={() => {
                  cmd.clear()
                  edit('one')
                }}
              >
                <PenLine />
                Изменить
              </button>
              {planned && (
                <button className="link danger" disabled={busy} onClick={() => ask('cancel')}>
                  Отменить занятие
                </button>
              )}
              {!row.student_archived && (
                <Menu.Root>
                  <Menu.Trigger className="icon-btn" disabled={busy} aria-label="Ещё">
                    <Ellipsis />
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Content
                      className="menu lesson-menu"
                      sideOffset={6}
                      collisionPadding={10}
                      align="end"
                    >
                      {canEditSeries && (
                        <Menu.Item onSelect={() => edit('finish')}>
                          <Repeat2 />
                          Завершить повторы
                        </Menu.Item>
                      )}
                      <Menu.Item className="danger" onSelect={() => edit('delete')}>
                        <Trash2 />
                        Удалить
                      </Menu.Item>
                    </Menu.Content>
                  </Menu.Portal>
                </Menu.Root>
              )}
            </div>
            {canEditSeries && (
              <button
                className="link series-edit"
                disabled={busy}
                onClick={() => {
                  cmd.clear()
                  edit('following')
                }}
              >
                <Repeat2 />
                Изменить повторы
              </button>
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
              : row.student_name +
                ', ' +
                shortDate(dateOf(row.starts_at, zone)) +
                '. Из учёта уйдёт ' +
                cost(payment?.initial.price ?? row.price) +
                '. Изменится только отметка в учёте. Деньги не возвращаются.'
          }
          ok={confirm === 'cancel' ? 'Отменить занятие' : 'Снять оплату'}
          onNo={() => ask(undefined)}
          onYes={() => act(confirm)}
        />
      )}
    </Sheet>
  )
}
