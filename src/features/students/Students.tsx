import { useMemo, useState } from 'react'
import type { Lesson } from '../../api/client'
import { Search, ChevronRight, Plus } from 'lucide-react'
import { useWorkspace } from '../../shared/workspace'
import { Avatar, Empty, Heading } from '../../ui/primitives'
import { clock, cost, dateOf, relativeDay } from '../../shared/time'

export function Students() {
  const { students, lessons, now, today, zone, open } = useWorkspace()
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
          <span>Всего: {students.length}</span>
        </div>
        {rows.length ? (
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
            title={students.length ? 'Такого имени нет' : 'Пока нет учеников'}
            action={
              <button className="btn" onClick={add}>
                Добавить ученика
              </button>
            }
          />
        )}
      </section>
    </>
  )
}
