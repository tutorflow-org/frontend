import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useMemo, useState } from 'react'
import type { Lesson } from '../../api/client'
import { Search, ChevronRight, Plus } from 'lucide-react'
import { useWorkspace } from '../../shared/workspace'
import { Avatar, Empty, Heading } from '../../ui/primitives'
import { clock, cost, dateOf, relativeDay } from '../../shared/time'

export function Students() {
  const { students: active, lessons, now, today, zone, open, api, profile } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const archived = params.get('view') === 'archive'
  const archive = useQuery({
    queryKey: ['workspace', 'students', profile.id, 'archive'],
    queryFn: ({ signal }) => api.students(signal, true),
    enabled: archived,
  })
  const students = archived ? (archive.data ?? []) : active
  const [search, filter] = useState('')
  const rows = students.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))
  const upcoming = useMemo(() => {
    const next = new Map<string, Lesson>()
    for (const lesson of lessons) {
      if (lesson.status !== 'planned' || Date.parse(lesson.ends_at) <= now) continue
      const found = next.get(lesson.student_id)
      if (!found || Date.parse(lesson.starts_at) < Date.parse(found.starts_at))
        next.set(lesson.student_id, lesson)
    }
    return next
  }, [lessons, now])
  const add = () => open('new-student')
  return (
    <>
      <Heading
        title="Ученики"
        action={
          <button className="btn dark" onClick={add}>
            <Plus />
            Ученик
          </button>
        }
      />
      <section className="card directory" data-ui="students">
        <div className="directory-search">
          <label className="search">
            <Search />
            <input
              aria-label="Поиск учеников"
              type="search"
              placeholder="Поиск по имени"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
          </label>
          <div className="chips" role="group" aria-label="Список учеников">
            <button
              className="chip"
              aria-pressed={!archived}
              onClick={() => {
                filter('')
                void setParams({})
              }}
            >
              Активные
            </button>
            <button
              className="chip"
              aria-pressed={archived}
              onClick={() => {
                filter('')
                void setParams({ view: 'archive' })
              }}
            >
              Архив
            </button>
          </div>
        </div>
        {archived && archive.isLoadingError ? (
          <Empty
            title="Не удалось загрузить архив"
            action={
              <button className="btn" onClick={() => void archive.refetch()}>
                Повторить
              </button>
            }
          />
        ) : archived && archive.isPending ? (
          <p role="status">Загружаем архив…</p>
        ) : rows.length ? (
          <>
            <div className="student-grid table-head">
              <span>Ученик</span>
              <span>Ближайшее занятие</span>
              <span>Длительность</span>
              <span>Стоимость</span>
            </div>
            {rows.map((student) => {
              const next = upcoming.get(student.id)
              return (
                <button
                  className="row student-grid"
                  key={student.id}
                  data-ui="student-row"
                  data-entity={student.id}
                  onClick={() => open('student', { id: student.id })}
                >
                  <span className="person">
                    <Avatar name={student.name} />
                    <strong>{student.name}</strong>
                  </span>
                  <span>
                    {next
                      ? relativeDay(dateOf(next.starts_at, zone), today) +
                        ', ' +
                        clock(next.starts_at, zone)
                      : archived
                        ? 'В архиве'
                        : 'Нет занятий'}
                  </span>
                  <span>{student.duration ? student.duration + ' мин' : '—'}</span>
                  <span>{cost(student.price)}</span>
                  <ChevronRight className="arrow" size={17} />
                </button>
              )
            })}
          </>
        ) : (
          <Empty
            title={
              students.length ? 'Такого имени нет' : archived ? 'Архив пуст' : 'Пока нет учеников'
            }
            action={
              !archived && (
                <button className="btn" onClick={add}>
                  Добавить ученика
                </button>
              )
            }
          />
        )}
      </section>
    </>
  )
}
