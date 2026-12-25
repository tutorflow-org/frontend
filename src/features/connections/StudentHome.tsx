import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router'
import { Check, X } from 'lucide-react'
import { Avatar, Empty, Heading } from '../../ui/primitives'
import { useWorkspace } from '../../shared/workspace'
import { cap, pretty } from '../../shared/time'
import { LessonRow } from '../schedule/LessonRows'
import { calendarPeriod, nextLessons, studentReadOptions } from './studentCalendar'
import '../../styles/connections.css'

export function StudentHome() {
  const { profile, api, today, zone, now } = useWorkspace()
  const { state } = useLocation()
  const [connected, show] = useState(state?.connected === profile.id)
  const period = calendarPeriod(today, 7, zone)
  const schedule = useQuery({
    queryKey: ['workspace', 'student-calendar', profile.id, period],
    queryFn: ({ signal }) => api.studentCalendar(period, signal),
    ...studentReadOptions,
  })
  const { data } = schedule
  const lessons = data ? nextLessons(data, now) : []
  return (
    <>
      <Heading
        title={profile.name ? 'Здравствуйте, ' + profile.name : 'Главная'}
        sub={cap(
          pretty(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
        )}
      />
      {connected && (
        <div className="connected-banner" role="status">
          <Check size={18} /> Вы подключены
          <button
            type="button"
            className="icon-btn"
            aria-label="Скрыть"
            onClick={() => show(false)}
          >
            <X />
          </button>
        </div>
      )}
      {schedule.isError ? (
        <div className="empty" role="alert">
          Не удалось загрузить расписание.
          <button className="btn" onClick={() => void schedule.refetch()}>
            Повторить
          </button>
        </div>
      ) : !data ? (
        <div className="empty" role="status">
          Загружаем расписание…
        </div>
      ) : (
        <div className="dashboard student-home" data-ui="student-home">
          <section className="card agenda" data-ui="agenda">
            <div className="section-title">
              <h2>Ближайшие занятия</h2>
              <Link className="link" to="/schedule">
                Расписание
              </Link>
            </div>
            {lessons.length ? (
              <div className="rows">
                {lessons.slice(0, 5).map((row) => (
                  <LessonRow key={row.id} row={row} showDate />
                ))}
              </div>
            ) : (
              <Empty
                title={
                  data.tutors.length
                    ? 'Ближайших занятий нет'
                    : 'Пока нет подключённых репетиторов. Откройте ссылку от репетитора и войдите в этот аккаунт.'
                }
              />
            )}
          </section>
          {!!data.tutors.length && (
            <section className="card tutor-list" data-ui="student-tutors">
              <div className="section-title">
                <h2>
                  Репетиторы <b className="count">{data.tutors.length}</b>
                </h2>
              </div>
              {data.tutors.map((tutor) => (
                <div key={tutor.id} className="row" data-entity={tutor.id}>
                  <Avatar name={tutor.name} />
                  <div>
                    <strong>{tutor.name}</strong>
                    <small>{tutor.archived ? 'Перерыв в занятиях' : 'Вы подключены'}</small>
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </>
  )
}
