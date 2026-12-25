import { useState } from 'react'
import { Search, ChevronRight, Plus } from 'lucide-react'
import { useWorkspace } from '../../shared/workspace'
import { Avatar, Empty, Heading } from '../../ui/primitives'
import { clock, cost, dateOf, relativeDay } from '../../shared/time'

export function Students() {
  const { students, lessons, now, today, zone, open } = useWorkspace()
  const [search, filter] = useState('')
  const rows = students.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))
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
              const next = lessons.find(
                (x) =>
                  x.student_id === student.id &&
                  x.status === 'planned' &&
                  Date.parse(x.ends_at) > now,
              )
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
