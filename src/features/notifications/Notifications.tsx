import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { clock, dateOf, pretty } from '../../shared/time'
import { dayNames } from '../schedule/weekly'
import { useCommand } from '../../shared/useCommand'
import { Heading, Notice, Empty } from '../../ui/primitives'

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

export function useInbox(unread: boolean, offset: number, limit: number) {
  const { api, profile } = useWorkspace()
  const query = { unread, offset, limit }
  return useQuery({
    queryKey: ['workspace', 'notifications', profile.id, query],
    queryFn: ({ signal }) => api.inbox(query, signal),
    refetchInterval: 30000,
    refetchOnWindowFocus: 'always',
    gcTime: 0,
    staleTime: 0,
  })
}

export function BellLink() {
  const inbox = useInbox(true, 0, 1)
  const count = inbox.isError ? 0 : inbox.data?.unread
  return (
    <Link
      className="inbox-link"
      to="/notifications?unread=1"
      aria-label={count ? 'Уведомления, непрочитанных ' + count : 'Уведомления'}
    >
      <Bell size={20} aria-hidden="true" />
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
  const cache = useQueryClient()
  const inbox = useInbox(unread, offset, size + 1)
  const data = inbox.data
  if (data && !data.items.length && offset > 0) setOffset(Math.max(offset - size, 0))
  const when = (value: string) => pretty(dateOf(value, zone)) + ' — ' + clock(value, zone)
  const key = ['workspace', 'notifications', profile.id]
  function read(event?: Models['NoticeView']) {
    void cmd.run(
      async () => {
        try {
          if (!event?.read) await api.markRead(event?.id)
        } finally {
          await cache.invalidateQueries({ queryKey: key })
        }
      },
      () => {
        if (event?.kind === 'connection_closed')
          void nav('/' + profile.role + '/home?panel=settings&history=' + event.id)
        else if (event?.assessment_id)
          void nav(
            (profile.role === 'tutor' ? '/tutor/bank' : '/student/tests') +
              '?issue=' +
              event.assessment_id,
          )
        else if (event?.homework_id) open('homework', { id: event.homework_id })
        else if (event?.lesson_id && event.starts_at)
          open('lesson', { id: event.lesson_id, date: dateOf(event.starts_at, zone) })
        else if (event?.kind === 'materials') void nav('/materials?batch=' + event.id)
      },
    )
  }
  return (
    <>
      <Heading title="Уведомления" />
      <div className="material-toolbar">
        <Link
          className="btn"
          aria-current={unread ? 'page' : undefined}
          to="/notifications?unread=1"
        >
          Непрочитанные
        </Link>
        <Link className="btn" aria-current={!unread ? 'page' : undefined} to="/notifications">
          Все
        </Link>
        {!!data?.unread && (
          <button className="link" disabled={cmd.pending} onClick={() => read()}>
            Прочитать все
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
        <p role="status">Загружаем уведомления…</p>
      ) : data.items.length ? (
        <div className="card fl-records">
          {data.items.slice(0, size).map((event) => (
            <button
              type="button"
              className="message-row"
              key={event.id}
              data-ui="notice-row"
              data-entity={event.id}
              disabled={cmd.pending}
              onClick={() => read(event)}
            >
              <strong>
                {!event.read && <span className="unread-dot" aria-label="Не прочитано" />}
                {labels[event.kind] ?? 'Уведомление'}
                {event.count ? ' — ' + event.count : ''}
              </strong>
              {!!event.days?.length && (
                <span>Дни по исходному расписанию — {dayNames(event.days)}</span>
              )}
              {event.original_start && event.original_start !== event.starts_at && (
                <span>Ранее назначено на {when(event.original_start)}</span>
              )}
              {event.due_at && <span>Срок сдачи — {when(event.due_at)}</span>}
              {event.starts_at && <span>Занятие — {when(event.starts_at)}</span>}
              <small>Получено {when(event.created_at)}</small>
            </button>
          ))}
          <div className="material-toolbar">
            {offset > 0 && (
              <button type="button" className="btn" onClick={() => setOffset(offset - size)}>
                Назад
              </button>
            )}
            {data.items.length > size && (
              <button type="button" className="btn" onClick={() => setOffset(offset + size)}>
                Дальше
              </button>
            )}
          </div>
        </div>
      ) : (
        <Empty title={unread ? 'Непрочитанных уведомлений нет' : 'Уведомлений пока нет'} />
      )}
    </>
  )
}
