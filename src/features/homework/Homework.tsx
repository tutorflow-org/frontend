import { Link } from 'react-router'
import { Plus, ChevronRight, Paperclip } from 'lucide-react'
import { ChoiceMenu } from '../../designbook/demo/ChoiceMenu'
import { EmptyState } from '../../ui/fenloop/Controls'
import { Folio, Pile } from '../../ui/fenloop/Marks'
import pencil from '../../designbook/assets/pencil.webp'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { WorkFilter } from '../../api/homework'
import { useWorkspace } from '../../shared/workspace'
import { Heading } from '../../ui/primitives'
import { studentReadOptions } from '../connections/studentCalendar'
import { homeworkInbox } from './inbox'
import { WorkMeta } from './WorkMeta'
import { statusLabels, studentState, workStatus, type StudentFilter, type Work } from './summary'

const size = 25
const studentFilters = [
  { id: 'needed', label: 'Нужно сделать' },
  { id: 'overdue', label: 'Срок прошёл' },
] as const
function WorkRows({
  filters,
  full = false,
  focus,
}: {
  filters: WorkFilter
  full?: boolean
  focus?: StudentFilter
}) {
  const { api, profile, open, students, now } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const query = { ...filters, limit: size + 1, offset }
  const list = useQuery<Work[]>({
    ...(focus
      ? homeworkInbox({ api, profile })
      : {
          queryKey: ['workspace', 'homework', profile.id, 'list', query],
          queryFn: ({ signal }) => api.homework.list(profile.role === 'student', query, signal),
        }),
    ...studentReadOptions,
  })
  if (list.isError)
    return (
      <button type="button" className="link" onClick={() => void list.refetch()}>
        Повторить загрузку заданий
      </button>
    )
  if (!list.data) return <small role="status">Загружаем задания…</small>
  const rows = focus
    ? list.data.filter((work) => studentState(work, now)[focus]).slice(offset, offset + size + 1)
    : list.data
  if (!rows.length && offset > 0) setOffset(Math.max(0, offset - size))
  return (
    <>
      {rows.length ? (
        <div className={full ? 'hw-list hw-full' : 'hw-list'}>
          {full && (
            <div className="hw-columns" aria-hidden>
              <span>Задание</span>
              <span>Статус</span>
              <span>Срок сдачи</span>
            </div>
          )}
          {rows.slice(0, size).map((work) => {
            const status = workStatus(work, now)
            const subtitle = !('student_id' in work)
              ? status.hint
              : filters.student_id || filters.lesson_id
                ? work.completion === 'check'
                  ? 'Отметка о выполнении'
                  : 'Письменное решение'
                : students.find((s) => s.id === work.student_id)?.name
            return (
              <button
                type="button"
                key={work.id}
                className="hw-row"
                data-ui="homework-row"
                data-entity={work.id}
                onClick={() => open('homework', { id: work.id })}
              >
                <span className="hw-name">
                  {full && (
                    <span className="hw-icon">
                      <Folio size={22} />
                    </span>
                  )}
                  <span>
                    <strong>{work.title}</strong>
                    {(subtitle || (work.files.length > 0 && work.status !== 'cancelled')) && (
                      <span className="hw-subtitle">
                        {subtitle}
                        {work.files.length > 0 && work.status !== 'cancelled' && (
                          <span>
                            <Paperclip size={15} aria-hidden />
                            <span className="sr-only">Вложений </span>
                            {work.files.length}
                          </span>
                        )}
                      </span>
                    )}
                  </span>
                </span>
                <WorkMeta work={work} status={status} />
                <ChevronRight className="hw-arrow" size={20} aria-hidden />
              </button>
            )
          })}
        </div>
      ) : full ? (
        <EmptyState
          art={<img src={pencil} alt="" />}
          title={
            focus === 'needed'
              ? 'Пока нет заданий к выполнению'
              : focus === 'overdue'
                ? 'Нет пропущенных сроков'
                : filters.status
                  ? 'Нет заданий с таким статусом'
                  : 'Заданий пока нет'
          }
        >
          <span>
            {filters.status || focus
              ? 'Выберите другой статус или вернитесь ко всем заданиям.'
              : profile.role === 'student'
                ? 'Здесь появятся задания репетитора, ваши ответы и комментарии к ним.'
                : 'Выдайте первую работу ученику. Здесь можно будет проверить ответ или вернуть его на доработку.'}
          </span>
        </EmptyState>
      ) : (
        <p>{profile.role === 'student' && filters.lesson_id ? 'Пока нет' : 'Заданий пока нет'}</p>
      )}
      {offset > 0 && (
        <button type="button" className="btn" onClick={() => setOffset(offset - size)}>
          Назад
        </button>
      )}
      {rows.length > size && (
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
      <h3>{profile.role === 'student' && <Folio size={21} />}Задания</h3>
      <WorkRows filters={lesson ? { lesson_id: lesson } : { student_id: student }} />
      {profile.role === 'tutor' && student && !archived && (
        <button type="button" className="btn" onClick={() => open('assign', { student, lesson })}>
          Новое задание
        </button>
      )}
    </section>
  )
}

export function StudentAssignments({
  student,
  archived,
  connected,
}: {
  student: string
  archived: boolean
  connected: boolean
}) {
  const { open } = useWorkspace()
  const [status, choose] = useState<Work['status'] | 'all'>('all')
  const statuses = ['submitted', 'assigned', 'revision', 'graded', 'cancelled'] as const
  return (
    <section
      className="sc-assignments"
      data-ui="related-homework"
      aria-label="Домашние работы ученика"
    >
      <div className="sc-work-toolbar">
        <ChoiceMenu<Work['status'] | 'all'>
          label="Статус задания"
          value={status}
          onChange={choose}
          options={[
            { id: 'all', label: 'Все статусы' },
            ...statuses.map((id) => ({ id, label: statusLabels[id] })),
          ]}
        />
        {!archived && (
          <div>
            {connected && (
              <Link className="btn" to={'/tutor/bank?student=' + student}>
                <Pile size={19} /> Выдать тест
              </Link>
            )}
            <button type="button" className="btn dark" onClick={() => open('assign', { student })}>
              <Plus size={19} /> Новое задание
            </button>
          </div>
        )}
      </div>
      <WorkRows
        key={status}
        filters={{ student_id: student, status: status === 'all' ? undefined : status }}
        full
      />
      {connected && (
        <Link className="link sc-test-link" to={'/tutor/bank?tab=issues&student=' + student}>
          Выданные тесты <ChevronRight size={17} />
        </Link>
      )}
    </section>
  )
}

export function Homework() {
  const { profile, open } = useWorkspace()
  type Filter = Work['status'] | StudentFilter | 'all'
  const [selected, filter] = useState<Filter>('all')
  const view =
    selected === 'needed' || selected === 'overdue'
      ? { filters: {}, focus: selected }
      : { filters: { status: selected === 'all' ? undefined : selected } }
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
        <ChoiceMenu<Filter>
          label="Статус задания"
          name="fl-work-filter"
          value={selected}
          onChange={filter}
          options={[
            { id: 'all', label: 'Все задания' },
            ...(profile.role === 'student' ? studentFilters : []),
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
        <WorkRows full key={selected} {...view} />
      </section>
    </>
  )
}
