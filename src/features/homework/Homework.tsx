import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { WorkFilter } from '../../api/homework'
import { useWorkspace } from '../../shared/workspace'
import { Heading } from '../../ui/primitives'
import { studentReadOptions } from '../connections/studentCalendar'
import { gradeLabel, moment, statusLabels, type Work } from './summary'

const size = 25
function WorkRows({ filters }: { filters: WorkFilter }) {
  const { api, profile, open, students, zone } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const query = { ...filters, limit: size + 1, offset }
  const list = useQuery<Work[]>({
    queryKey: ['workspace', 'homework', profile.id, 'list', query],
    queryFn: ({ signal }) => api.homework.list(profile.role === 'student', query, signal),
    ...studentReadOptions,
  })
  if (list.isError)
    return (
      <button type="button" className="link" onClick={() => void list.refetch()}>
        Повторить загрузку заданий
      </button>
    )
  if (!list.data) return <small role="status">Загружаем задания…</small>
  if (!list.data.length && offset > 0) setOffset(Math.max(0, offset - size))
  return (
    <>
      {list.data.length ? (
        list.data.slice(0, size).map((work) => {
          const learner =
            'student_id' in work ? students.find((s) => s.id === work.student_id)?.name : undefined
          return (
            <button
              type="button"
              key={work.id}
              className="message-row"
              data-ui="homework-row"
              data-entity={work.id}
              onClick={() => open('homework', { id: work.id })}
            >
              <strong>{work.title}</strong>
              <span>
                {learner && learner + ' · '}
                {statusLabels[work.status]}
                {work.grade !== null && ' · ' + gradeLabel(work, work.grade)}
              </span>
              <small>{work.due_at ? 'Срок · ' + moment(work.due_at, zone) : 'Без срока'}</small>
            </button>
          )
        })
      ) : (
        <p>Заданий пока нет</p>
      )}
      {offset > 0 && (
        <button type="button" className="btn" onClick={() => setOffset(offset - size)}>
          Назад
        </button>
      )}
      {list.data.length > size && (
        <button type="button" className="btn" onClick={() => setOffset(offset + size)}>
          Дальше
        </button>
      )}
    </>
  )
}

export function RelatedHomework({
  lesson,
  student,
  archived,
}: {
  lesson?: string
  student?: string
  archived?: boolean
}) {
  const { open, profile } = useWorkspace()
  return (
    <section className="attachments" data-ui="related-homework">
      <h3>Задания</h3>
      <WorkRows filters={lesson ? { lesson_id: lesson } : { student_id: student }} />
      {profile.role === 'tutor' && student && !archived && (
        <button type="button" className="btn" onClick={() => open('assign', { student, lesson })}>
          Задать задание
        </button>
      )}
    </section>
  )
}

export function Homework() {
  const { profile, open } = useWorkspace()
  const [status, filter] = useState<Work['status']>()
  return (
    <>
      <Heading
        title="Домашние задания"
        action={
          profile.role === 'tutor' && (
            <button className="btn dark" onClick={() => open('assign')}>
              Задать задание
            </button>
          )
        }
      />
      <div className="material-toolbar">
        <select
          aria-label="Статус задания"
          value={status ?? ''}
          onChange={(e) => filter((e.target.value || undefined) as Work['status'] | undefined)}
        >
          <option value="">Все задания</option>
          {Object.entries(statusLabels).map(([id, title]) => (
            <option value={id} key={id}>
              {title}
            </option>
          ))}
        </select>
      </div>
      <section className="card">
        <WorkRows key={status ?? 'all'} filters={{ status }} />
      </section>
    </>
  )
}
