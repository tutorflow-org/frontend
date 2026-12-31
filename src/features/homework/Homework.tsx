import { Link } from 'react-router'
import { Plus, ChevronRight } from 'lucide-react'
import { ChoiceMenu } from '../../designbook/demo/ChoiceMenu'
import { EmptyState } from '../../ui/fenloop/Controls'
import { Folio } from '../../ui/fenloop/Marks'
import pencil from '../../designbook/assets/pencil.webp'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { WorkFilter } from '../../api/homework'
import { useWorkspace } from '../../shared/workspace'
import { Heading } from '../../ui/primitives'
import { studentReadOptions } from '../connections/studentCalendar'
import { gradeLabel, moment, statusLabels, type Work } from './summary'

const size = 25
function WorkRows({ filters, full = false }: { filters: WorkFilter; full?: boolean }) {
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
              <span className="fl-work-name">
                {full && <Folio />}
                <strong>{work.title}</strong>
              </span>
              <span>
                {learner && learner + ', '}
                {statusLabels[work.status]}
                {work.grade !== null && ', ' + gradeLabel(work, work.grade)}
              </span>
              <small>{work.due_at ? 'Срок сдачи ' + moment(work.due_at, zone) : 'Без срока'}</small>
              {full && <ChevronRight className="fl-work-open" size={19} aria-hidden />}
            </button>
          )
        })
      ) : full ? (
        <EmptyState
          art={<img src={pencil} alt="" />}
          title={filters.status ? 'Нет заданий с таким статусом' : 'Заданий пока нет'}
        >
          <span>
            {filters.status
              ? 'Выберите другой статус или вернитесь ко всем заданиям.'
              : profile.role === 'student'
                ? 'Здесь появятся задания репетитора, ваши ответы и комментарии к ним.'
                : 'Выдайте первую работу ученику. Здесь можно будет проверить ответ или вернуть его на доработку.'}
          </span>
        </EmptyState>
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
          Новое задание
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
              <Plus size={19} />
              Новое задание
            </button>
          )
        }
      />
      <div className="material-toolbar">
        <ChoiceMenu<Work['status'] | 'all'>
          label="Статус задания"
          name="fl-work-filter"
          value={status ?? 'all'}
          onChange={(v) => filter(v === 'all' ? undefined : v)}
          options={[
            { id: 'all', label: 'Все задания' },
            ...(Object.keys(statusLabels) as Work['status'][]).map((id) => ({
              id,
              label: statusLabels[id],
            })),
          ]}
        />
        <Link className="link" to={profile.role === 'tutor' ? '/tutor/bank' : '/student/tests'}>
          {profile.role === 'tutor' ? 'Собрать тест' : 'Мои тесты'} <ChevronRight size={17} />
        </Link>
      </div>
      <section className="card fl-records">
        <WorkRows full key={status ?? 'all'} filters={{ status }} />
      </section>
    </>
  )
}
