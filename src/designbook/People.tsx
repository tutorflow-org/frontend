import { useRef, useState } from 'react'
import { ChevronRight, ChevronDown, Plus } from 'lucide-react'
import type { Lesson } from '../api/client'
import { clock, isLive, minutes, pretty, relativeDay, lessonState, shift } from '../shared/time'
import { Action, Face } from '../ui/fenloop/Controls'
import { Tabs } from '../ui/fenloop/Picker'
import { Almanac, Loupe, MailPlus, Sheet } from '../ui/fenloop/Marks'
import { TeacherRows } from './Activities'
import { lessonDate, now, span, studentChoices, today, zone } from './model'
import { useBook } from './state'
import { norm } from './Teaching'
import './people.css'

const tabs = [
  { id: 'summary', label: 'Обзор' },
  { id: 'lessons', label: 'Занятия' },
  { id: 'work', label: 'Задания' },
] as const
function upcoming(row: Lesson) {
  return row.status === 'planned' && Date.parse(row.ends_at) > now
}
function when(row: Lesson) {
  const date = lessonDate(row)
  return [today, shift(today, 1)].includes(date) ? relativeDay(date, today) : pretty(date)
}
function studentPlan(plan: Lesson[], id: string) {
  return plan
    .filter((l) => l.student_id === id)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
}
function Entries({ rows }: { rows: Lesson[] }) {
  const { show } = useBook()
  return (
    <div>
      {rows.map((row) => (
        <button
          className="fp-entry"
          key={row.id}
          data-ui="lesson-row"
          data-entity={row.id}
          onClick={() => show({ kind: 'lesson', row })}
        >
          <span>
            <strong>{when(row)}</strong>
            <small>{span(row)}</small>
          </span>
          <span>{lessonState(row, now)}</span>
          <ChevronRight size={17} />
        </button>
      ))}
    </div>
  )
}

export function StudentProfile({ index }: { index: number }) {
  const { plan, connectionFor, study, show } = useBook()
  const [tab, select] = useState<(typeof tabs)[number]['id']>('summary')
  const { name, id } = studentChoices[index]!
  const rows = studentPlan(plan, id)
  const future = rows.filter(upcoming)
  const history = rows.filter((row) => !upcoming(row)).reverse()
  const next = future[0]
  const connection = connectionFor(index)
  const connected = connection === 'connected'
  const pending = !connected && connection === 'pending'
  const hasWork =
    index === 0 || index === 2 || study.sheets.some((test) => test.people.includes(index))
  const planLesson = () => show({ kind: 'plan', student: index })
  return (
    <div className="fp-profile">
      <div className="fp-identity">
        <Face name={name} portrait={index} />
        <div>
          <h2>{name}</h2>
          <span>{connected ? 'Подключён' : pending ? 'Ожидает подключения' : 'Не приглашён'}</span>
        </div>
        {!connected && (
          <a href={'#tutor/invite/' + id} className="bk-jump">
            <MailPlus size={19} />
            {pending ? 'Открыть приглашение' : 'Пригласить'}
          </a>
        )}
      </div>
      <Tabs label="Карточка ученика" items={tabs} value={tab} choose={select}>
        {tab === 'summary' && (
          <>
            {next ? (
              <button
                className="fp-nearest"
                data-ui="lesson-row"
                data-entity={next.id}
                onClick={() => show({ kind: 'lesson', row: next })}
              >
                <span className="fp-calendar">
                  <Almanac />
                </span>
                <span>
                  <span>{isLive(next, now) ? 'Идёт занятие' : 'Ближайшее занятие'}</span>
                  <strong>
                    {when(next)}, {span(next)}
                  </strong>
                  <small>
                    {minutes(next)} мин{next.series_id ? ', каждую неделю' : ''}
                  </small>
                </span>
                <ChevronRight size={20} />
              </button>
            ) : (
              <p className="fp-empty">Нет предстоящих занятий</p>
            )}
            <div className="fp-nextline">
              <button type="button" className="bk-jump" onClick={() => select('lessons')}>
                Все занятия ({rows.length})
              </button>
              <button type="button" className="bk-jump" onClick={planLesson}>
                <Plus size={18} />
                Новое занятие
              </button>
            </div>
            {hasWork && (
              <div className="fp-assignments">
                <h3>Задания</h3>
                <TeacherRows student={index} />
              </div>
            )}
            <div className="fp-note">
              <h3>
                <Sheet size={20} />
                Личная заметка
              </h3>
              <p>Оставить в конце урока пять минут на вопросы.</p>
            </div>
          </>
        )}
        {tab === 'lessons' && (
          <>
            <div className="fp-nextline">
              <h3>Ближайшие</h3>
              <button type="button" className="bk-jump" onClick={planLesson}>
                <Plus size={18} />
                Новое занятие
              </button>
            </div>
            {future.length ? (
              <Entries rows={future} />
            ) : (
              <p className="fp-empty">Нет предстоящих занятий</p>
            )}
            {history.length > 0 && (
              <>
                <h3>История</h3>
                <Entries rows={history} />
              </>
            )}
          </>
        )}
        {tab === 'work' && (
          <>
            {hasWork ? (
              <TeacherRows student={index} />
            ) : (
              <p className="fp-empty">Пока нет заданий</p>
            )}
            {connected ? (
              <Action variant="quiet" onClick={() => show({ kind: 'assign', student: index })}>
                Выдать тест из черновика
              </Action>
            ) : (
              <p className="fp-empty">Вы сможете выдать тест после подключения ученика.</p>
            )}
          </>
        )}
      </Tabs>
    </div>
  )
}
export function People() {
  const { plan, show, connectionFor } = useBook()
  const [query, filter] = useState('')
  const [scope, setScope] = useState('all')
  const [chosen, select] = useState('')
  const preview = useRef<HTMLElement>(null)
  const rows = studentChoices.filter(
    (s) =>
      norm(s.name).includes(norm(query)) &&
      (scope === 'all' || connectionFor(s.portrait) !== 'connected'),
  )
  const current = rows.find((s) => s.id === chosen) ?? rows[0]
  return (
    <div className="fp-area">
      <div className="fp-layout">
        <section className="bk-card fp-directory" aria-label="Список учеников">
          <div className="fp-search">
            <Loupe size={21} />
            <input
              aria-label="Поиск по имени"
              value={query}
              onChange={(e) => filter(e.target.value)}
              type="search"
              placeholder="Найти ученика"
            />
          </div>
          <div className="fp-nextline">
            <label className="fp-select">
              <select
                aria-label="Подключение учеников"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
              >
                <option value="all">Все ученики</option>
                <option value="unlinked">Без подключения</option>
              </select>
              <ChevronDown size={16} />
            </label>
            <span aria-live="polite">{rows.length}</span>
          </div>
          <div className="fp-names">
            {rows.map(({ name, id, portrait: i }) => {
              const next = studentPlan(plan, id).find(upcoming)
              const connection = connectionFor(i)
              const unlinked = connection !== 'connected'
              return (
                <button
                  key={id}
                  type="button"
                  className="fp-name"
                  data-ui="student-card"
                  data-entity={id}
                  aria-pressed={id === current?.id}
                  onClick={() => {
                    select(id)
                    if (!preview.current?.getClientRects().length)
                      show({ kind: 'student', index: i })
                  }}
                >
                  <Face name={name} portrait={i} />
                  <span>
                    <strong>{name}</strong>
                    <small>
                      {next ? when(next) + ', ' + clock(next.starts_at, zone) : 'Нет занятий'}
                    </small>
                    {unlinked && (
                      <small>
                        {connection === 'pending' ? 'Ожидает подключения' : 'Не приглашён'}
                      </small>
                    )}
                  </span>
                  <ChevronRight size={17} />
                </button>
              )
            })}
          </div>
          {!rows.length && (
            <p role="status" className="fp-empty">
              {query ? 'Никого не нашли. Проверьте имя.' : 'Все ученики подключены.'}
            </p>
          )}
        </section>
        {current && (
          <section ref={preview} aria-label="Выбранный ученик" className="bk-card fp-preview">
            <StudentProfile key={current.id} index={current.portrait} />
          </section>
        )}
      </div>
    </div>
  )
}
