import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCheck, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { clock, dateOf, pretty, shift } from '../../shared/time'
import { dayNames } from '../schedule/weekly'
import { useCommand } from '../../shared/useCommand'
import { Heading, Notice, Empty } from '../../ui/primitives'
import { Almanac, Chime, Folio, Pair, Pocket, Sheet, Timepiece } from '../../ui/fenloop/Marks'
import { useTutorSubmissions, type Submission } from './useTutorSubmissions'
import './notifications.css'

const labels: Record<string, string> = {
  connection_closed: 'Подключение закрыто',
  assessment_assigned: 'Новый тест',
  assessment_submitted: 'Тест отправлен на проверку',
  assessment_graded: 'Тест проверен',
  assessment_cancelled: 'Тест отменён',
  assessment_corrected: 'Результаты теста обновлены',
  homework_assigned: 'Новое задание',
  homework_edited: 'Условие задания изменено',
  homework_deadline: 'Изменён срок сдачи',
  homework_returned: 'Задание возвращено на доработку',
  homework_graded: 'Задание проверено',
  homework_cancelled: 'Задание отменено',
  homework_submitted: 'Получено решение',
  assignment_day: 'До срока сдачи сутки',
  materials: 'Новые материалы',
  series: 'Назначена серия занятий',
  scheduled: 'Новое занятие',
  rescheduled: 'Занятие перенесено',
  cancelled: 'Занятие отменено',
  restored: 'Занятие восстановлено',
  hour: 'До занятия один час',
  day: 'До занятия сутки',
}

type InboxEvent = Models['NoticeView']

function EventIcon({ event }: { event: InboxEvent }) {
  if (event.kind === 'materials') return <Pocket />
  if (event.kind === 'connection_closed') return <Pair />
  if (['hour', 'day', 'assignment_day', 'homework_deadline'].includes(event.kind))
    return <Timepiece />
  if (event.assessment_id) return <Folio />
  if (event.homework_id) return <Sheet />
  return event.lesson_id ? <Almanac /> : <Chime />
}

function EventContent({ event, submission }: { event: InboxEvent; submission?: Submission }) {
  const { today, zone } = useWorkspace()
  const received = dateOf(event.created_at, zone)
  const date = (day: string) =>
    day.slice(0, 4) === today.slice(0, 4)
      ? pretty(day)
      : pretty(day, { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '')
  const when = (value: string) => (
    <time dateTime={value}>
      {date(dateOf(value, zone))} в {clock(value, zone)}
    </time>
  )
  const receivedDay =
    received === today ? 'Сегодня' : received === shift(today, -1) ? 'Вчера' : date(received)
  return (
    <>
      <span className="nt-icon">
        <EventIcon event={event} />
        {event.read ? (
          <span className="sr-only">Прочитано</span>
        ) : (
          <span className="nt-unread" role="img" aria-label="Не прочитано" />
        )}
      </span>
      <span className="nt-body">
        <strong>
          {submission?.student || labels[event.kind] || 'Уведомление'}
          {event.count ? ' — ' + event.count : ''}
        </strong>
        {submission?.title && <span className="nt-title">{submission.title}</span>}
        {event.starts_at && <span>Занятие {when(event.starts_at)}</span>}
        {event.original_start && event.original_start !== event.starts_at && (
          <span>Ранее назначено на {when(event.original_start)}</span>
        )}
        {!!event.days?.length && <span>Дни по исходному расписанию — {dayNames(event.days)}</span>}
        {event.due_at ? (
          <span>Срок сдачи {when(event.due_at)}</span>
        ) : (
          ['homework_assigned', 'assessment_assigned', 'homework_deadline'].includes(
            event.kind,
          ) && <span>Без срока сдачи</span>
        )}
      </span>
      <time
        className="nt-received"
        dateTime={event.created_at}
        title={date(received) + ' в ' + clock(event.created_at, zone)}
      >
        <span className="sr-only">Получено </span>
        {receivedDay} в {clock(event.created_at, zone)}
      </time>
    </>
  )
}

const polling = {
  refetchInterval: 30000,
  refetchOnWindowFocus: 'always',
  gcTime: 0,
  staleTime: 0,
} as const
const countKey = (id: string) => ['workspace', 'notifications', id, 'count'] as const

export function useUnreadCount() {
  const { api, profile } = useWorkspace()
  const { pathname } = useLocation()
  const count = useQuery({
    queryKey: countKey(profile.id),
    queryFn: async ({ signal }) =>
      (await api.inbox({ unread: true, offset: 0, limit: 1 }, signal)).unread,
    ...polling,
    // В открытой ленте общее число приходит вместе с каждой страницей.
    enabled: !pathname.split('/').includes('notifications'),
  })
  return count.data
}

export function BellLink() {
  const count = useUnreadCount()
  return (
    <Link
      className="inbox-link"
      to="/notifications?unread=1"
      aria-label={count ? 'Уведомления, непрочитанных ' + count : 'Уведомления'}
    >
      <Chime size={20} />
      <span>Уведомления</span>
      {!!count && <b className="count">{count}</b>}
    </Link>
  )
}

const size = 25
export function Notifications() {
  const [params] = useSearchParams()
  const unread = params.has('unread')
  return <Inbox key={String(unread)} unread={unread} />
}

function Inbox({ unread }: { unread: boolean }) {
  const { profile, api, open, zone } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const cmd = useCommand()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const cache = useQueryClient()
  const key = ['workspace', 'notifications', profile.id]
  const query = { unread, offset, limit: size + 1 }
  const inbox = useQuery({
    queryKey: [...key, query],
    queryFn: ({ signal }) => api.inbox(query, signal),
    ...polling,
  })
  const data = inbox.data
  const events = data?.items.slice(0, size) ?? []
  const submissions = useTutorSubmissions(events)
  useEffect(() => {
    if (data) cache.setQueryData(countKey(profile.id), data.unread)
  }, [cache, profile.id, data])
  if (data && !data.items.length && offset > 0) setOffset(Math.max(offset - size, 0))
  function destination({ kind, id, assessment_id, homework_id, lesson_id, starts_at }: InboxEvent) {
    if (kind === 'connection_closed')
      return {
        label: 'Открыть историю',
        follow: () => void nav('/' + profile.role + '/home?panel=settings&history=' + id),
      }
    if (assessment_id) {
      const path = profile.role === 'tutor' ? '/tutor/bank' : '/student/tests'
      return { label: 'Открыть тест', follow: () => void nav(path + '?issue=' + assessment_id) }
    }
    if (homework_id)
      return { label: 'Открыть задание', follow: () => open('homework', { id: homework_id }) }
    if (lesson_id && starts_at)
      return {
        label: 'Открыть занятие',
        follow: () => open('lesson', { id: lesson_id, date: dateOf(starts_at, zone) }),
      }
    if (kind === 'materials')
      return { label: 'Открыть материалы', follow: () => void nav('/materials?batch=' + id) }
  }
  function read(event?: InboxEvent, follow?: () => void) {
    if (event?.read) return follow?.()
    void cmd.run(
      async () => {
        try {
          await api.markRead(event?.id)
        } finally {
          void cache.invalidateQueries({ queryKey: key })
        }
      },
      () => follow?.(),
    )
  }
  return (
    <>
      <Heading title="Уведомления" />
      <section
        className="card nt-center"
        data-ui="notification-center"
        aria-label="Лента уведомлений"
      >
        <div className="nt-toolbar">
          <div className="nt-tabs" role="group" aria-label="Фильтр уведомлений">
            <Link aria-current={unread ? 'page' : undefined} to={pathname + '?unread=1'}>
              Непрочитанные
              {!!data?.unread && <b>{data.unread}</b>}
            </Link>
            <Link aria-current={!unread ? 'page' : undefined} to={pathname}>
              Все
            </Link>
          </div>
          {!!data?.unread && (
            <button
              className="nt-read-all"
              type="button"
              disabled={cmd.pending}
              onClick={() => read()}
            >
              <CheckCheck size={19} aria-hidden="true" /> Прочитать все
            </button>
          )}
        </div>
        <Notice error={cmd.error} />
        {inbox.isError ? (
          <Empty
            title="Не удалось загрузить уведомления"
            action={
              <button className="btn" onClick={() => void inbox.refetch()}>
                Повторить
              </button>
            }
          />
        ) : !data ? (
          <p role="status" className="nt-loading">
            Загружаем уведомления…
          </p>
        ) : data.items.length ? (
          <>
            <ul className="nt-list" role="list">
              {events.map((event) => {
                const target = destination(event)
                const solution =
                  profile.role === 'tutor' && event.kind === 'homework_submitted'
                    ? event.homework_id
                    : null
                return (
                  <li key={event.id}>
                    <button
                      type="button"
                      className="nt-row"
                      data-ui="notice-row"
                      data-entity={event.id}
                      data-read={event.read}
                      data-submission={solution ? true : undefined}
                      disabled={cmd.pending || (event.read && !target)}
                      onClick={() => read(event, target?.follow)}
                    >
                      <EventContent
                        event={event}
                        submission={solution ? submissions.get(solution) : undefined}
                      />
                      {target ? (
                        <span className="nt-action">
                          {solution ? (
                            'Открыть решение'
                          ) : (
                            <span className="sr-only">{target.label}</span>
                          )}
                          <ChevronRight size={19} aria-hidden="true" />
                        </span>
                      ) : (
                        !event.read && <span className="sr-only">Отметить прочитанным</span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
            {(offset > 0 || data.items.length > size) && (
              <div className="nt-pager">
                {offset > 0 && (
                  <button type="button" className="btn" onClick={() => setOffset(offset - size)}>
                    <ChevronLeft size={18} aria-hidden="true" /> Назад
                  </button>
                )}
                {data.items.length > size && (
                  <button
                    type="button"
                    className="btn nt-forward"
                    onClick={() => setOffset(offset + size)}
                  >
                    Дальше <ChevronRight size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <Empty title={unread ? 'Непрочитанных уведомлений нет' : 'Уведомлений пока нет'} />
        )}
      </section>
    </>
  )
}
