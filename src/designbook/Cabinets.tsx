import { outstanding } from './homeModel'
import { AssignedRow } from './Teaching'
import { useState } from 'react'
import { ArrowRight, ArrowUpRight, CheckCheck, ChevronRight, Plus } from 'lucide-react'
import { Timepiece, Folio, Sheet } from '../ui/fenloop/Marks'
import type { CalendarLesson } from '../api/client'
import { nextLessons } from '../features/connections/studentCalendar'
import { pretty, shift, cap, relativeDay, clock } from '../shared/time'
import { lessonName } from '../shared/calendar'
import { Action, EmptyState, Face, Segments } from '../ui/fenloop/Controls'
import { LessonLine } from '../ui/fenloop/LessonLine'
import { useBook } from './state'
import {
  dayLabel,
  exercises,
  lessonDate,
  now,
  portrait,
  states,
  students,
  today,
  tutors,
  zone,
  type ExampleState,
  type Role,
  type Work,
} from './model'
import { Example, Guide, Jump, RoleSwitch, Title } from './common'
import mascot from './assets/fennec.webp'
import flower from './assets/flower.webp'
import spring from './assets/spring.webp'
import clockArt from './assets/alarm.webp'
import plane from './assets/fennec-flight.webp'
import reader from './assets/fennec-reader.webp'
import calendar from './assets/reminder.webp'

function Cover() {
  return (
    <div className="bk-cover">
      <div className="bk-intro">
        <h1 id="book-title" tabIndex={-1}>
          Дизайн-
          <span>
            бук
            <svg aria-hidden viewBox="0 0 170 17">
              <path d="M3 11Q69 -2 167 5M30 15Q93 6 144 11" />
            </svg>
          </span>
        </h1>
        <p>Компоненты и правила для кабинетов репетитора и ученика</p>
        <a href="#components">
          К компонентам <ArrowRight size={19} />
        </a>
      </div>
      <div className="bk-art" aria-hidden="true">
        <img className="bk-flower" alt="" src={flower} />
        <img className="bk-spring" alt="" src={spring} />
        <span className="bk-stars">
          ✦<sup>✦</sup>
        </span>
        <img className="bk-mascot" alt="" src={mascot} />
        <svg className="bk-dash" viewBox="0 0 60 48">
          <path
            d="M4 23 10 5M20 31 39 13M29 43 53 38"
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
            stroke="currentColor"
          />
        </svg>
        <div className="bk-note">
          Это Фин!
          <svg viewBox="0 0 85 48">
            <path
              d="M4 31 Q47 60 78 8M58 14 79 5 81 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  )
}

export function LessonList({ items, dates = false }: { items: CalendarLesson[]; dates?: boolean }) {
  const { show } = useBook()
  return (
    <div className="fl-stack">
      {items.map((row) => (
        <LessonLine
          key={row.id}
          lesson={row}
          showDay={dates}
          now={now}
          zone={zone}
          portrait={portrait(row)}
          onOpen={(lesson) => show({ kind: 'lesson', row: lesson })}
        />
      ))}
    </div>
  )
}

export function Agenda({
  retry,
  state,
  role,
  inside = false,
}: {
  inside?: boolean
  retry: () => void
  state: ExampleState
  role: Role
}) {
  const { plan, studentPlan, show, setRole } = useBook()
  const [selected, pick] = useState(0)
  const days = [today, shift(today, 1), shift(today, 2)]
  const byDay = days.map((date) =>
    plan.filter((l) => lessonDate(l) === date && l.status !== 'cancelled'),
  )
  const rows = byDay[selected] ?? []
  const left = rows.filter((l) => l.status === 'planned' && Date.parse(l.ends_at) > now).length
  const pupil = role === 'student'
  const remaining = nextLessons({ lessons: studentPlan, next_lesson: null, tutors: [] }, now)
  const start = Math.min(
    Math.max(0, rows.length - 5),
    Math.max(
      0,
      rows.findIndex((l) => Date.parse(l.ends_at) > now),
    ),
  )
  return (
    <section className="bk-card bk-agenda">
      <div className="bk-between">
        <h3>{pupil ? 'Ближайшие занятия' : 'Занятия'}</h3>
        <a
          className="bk-jump"
          href={
            (inside ? '#' + role + '/schedule/' : '#schedule/') + (pupil ? today : days[selected])
          }
          onClick={() => setRole(role)}
        >
          Расписание <ArrowUpRight size={16} />
        </a>
      </div>
      <Example
        state={state}
        retry={retry}
        empty={
          <EmptyState
            art={<img src={pupil ? plane : calendar} alt="" />}
            title={pupil ? 'Пока нет подключённых репетиторов' : 'Пока нет занятий'}
          >
            {pupil ? (
              <span>Откройте ссылку от репетитора и войдите в этот аккаунт.</span>
            ) : (
              <Action onClick={() => show({ kind: 'plan' })}>
                <Plus />
                Запланировать занятие
              </Action>
            )}
          </EmptyState>
        }
      >
        {pupil ? (
          <LessonList items={remaining.slice(0, 5)} dates />
        ) : (
          <>
            <div className="bk-days" role="group" aria-label="Ближайшие дни">
              {days.map((date, i) => (
                <button
                  type="button"
                  key={date}
                  aria-pressed={i === selected}
                  onClick={() => pick(i)}
                >
                  <span>
                    <strong>
                      {i === 0
                        ? 'Сегодня'
                        : i === 1
                          ? 'Завтра'
                          : cap(pretty(date, { weekday: 'long' }))}
                    </strong>
                    <small>{pretty(date)}</small>
                  </span>
                  <b>{byDay[i]?.length}</b>
                </button>
              ))}
            </div>
            <div className="bk-between bk-caption">
              <span>
                {selected === 0
                  ? 'Осталось ' + left + ' из ' + rows.length
                  : 'Занятий за день — ' + rows.length}
              </span>
              <span>МСК</span>
            </div>
            {rows.length ? (
              <LessonList items={rows.slice(start, start + 5)} />
            ) : (
              <EmptyState title="В этот день занятий нет" />
            )}
          </>
        )}
      </Example>
    </section>
  )
}
export function useWorkList(all = false) {
  const { answers, study } = useBook()
  const items = (Object.keys(exercises) as Work[]).filter((key) => all || answers[key] == null)
  return [
    ...items.map((key) => ({ key, due: exercises[key].date })),
    ...(all ? study.personal : study.active).map((test) => ({ test, due: test.due || 'z' })),
  ].sort((a, b) => a.due.localeCompare(b.due))
}
export function HomeworkRows({ all = false, limit }: { all?: boolean; limit?: number }) {
  const { answers, show } = useBook()
  const rows = useWorkList(all)
  if (!rows.length) return <EmptyState title="Все работы сданы" art={<CheckCheck />} />
  return (
    <>
      {rows.slice(0, limit).map((row) => {
        if ('test' in row) return <AssignedRow key={row.test.id} test={row.test} />
        const key = row.key
        const info = exercises[key]
        const result = answers[key]
        return (
          <button
            key={key}
            type="button"
            className="bk-task"
            onClick={() => show({ kind: 'work', role: 'student', item: key })}
          >
            <span className="bk-icon" data-tone={key === 'fraction' ? 'lilac' : 'blue'}>
              <Sheet />
            </span>
            <span>
              <strong>{info.name}</strong>
              <small>Задание от {key === 'fraction' ? 'Марии Волковой' : 'Ильи Соколова'}</small>
              <small>
                {result ? (key === 'fraction' ? 'Проверено' : 'На проверке') : info.due}
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
        )
      })}
    </>
  )
}
export function Attention({
  inside = false,
  role,
  state,
  marksOnly = false,
  all = false,
}: {
  role: Role
  state: ExampleState
  inside?: boolean
  all?: boolean
  marksOnly?: boolean
}) {
  const { plan, reviewed, show, answers, study } = useBook()
  const pending = outstanding(plan, reviewed || marksOnly)
  const pupil = role === 'student'
  const count = pupil
    ? Object.keys(exercises).length - Object.keys(answers).length + study.active.length
    : pending.length
  const blank = state === 'empty' || !count
  return (
    <section className="bk-card bk-attention">
      <div className="bk-row">
        <h3>{pupil ? 'Нужно сделать' : inside && all ? 'Осталось сделать' : 'Требует внимания'}</h3>
        {(!inside || all || count > (pupil ? 2 : 3)) && (
          <span className="bk-count">{blank ? 0 : count}</span>
        )}
        {inside && pupil && (
          <a href="#student/work" className="bk-jump">
            Все задания
          </a>
        )}
      </div>
      {blank ? (
        <EmptyState
          title={pupil ? 'Всё сделано' : 'Всё в порядке'}
          art={inside ? <CheckCheck /> : <img src={plane} alt="" />}
        />
      ) : pupil ? (
        <HomeworkRows limit={inside ? 2 : undefined} />
      ) : (
        <>
          {pending.slice(0, all ? pending.length : 3).map(({ row: missing }) =>
            missing ? (
              <button
                key={missing.id}
                type="button"
                className="bk-task"
                onClick={() => show({ kind: 'lesson', row: missing })}
              >
                <span className="bk-icon" data-tone="peach">
                  <Timepiece />
                </span>
                <span>
                  <strong>Отметить проведение</strong>
                  <small>
                    {lessonName(missing)}, {relativeDay(lessonDate(missing), today).toLowerCase()} в{' '}
                    {clock(missing.starts_at, zone)}
                  </small>
                </span>
                <ChevronRight size={17} />
              </button>
            ) : (
              <button
                key="essay"
                type="button"
                className="bk-task"
                onClick={() => show({ kind: 'work', role: 'tutor', item: 'reading' })}
              >
                <span className="bk-icon" data-tone="lilac">
                  <Folio />
                </span>
                <span>
                  <strong>Проверить работу</strong>
                  <small>Сочинение Сони Ким</small>
                </span>
                <ChevronRight size={17} />
              </button>
            ),
          )}
        </>
      )}
      {!blank && !all && !pupil && count > 3 && (
        <Jump id={inside ? 'tutor/attention' : 'tutor/tasks'}>Все дела</Jump>
      )}
      {!inside && !blank && !all && (
        <div className={'bk-tip ' + (pupil ? 'bk-school' : '')}>
          <div>
            <strong>{pupil ? 'Все задания вместе' : 'План на день'}</strong>
            <span>
              {pupil ? 'Откройте работы от всех репетиторов.' : 'Время занятий указано по Москве.'}
            </span>
            {pupil && <Jump id="work">К заданиям</Jump>}
          </div>
          <img src={pupil ? reader : clockArt} alt="" />
        </div>
      )}
    </section>
  )
}

export function Tasks() {
  return (
    <>
      <Title title="Дела репетитора">
        <Jump id="tutor">К кабинету</Jump>
      </Title>
      <Attention role="tutor" state="ready" all />
    </>
  )
}

function TwoPanels({ role, state, retry }: { role: Role; state: ExampleState; retry: () => void }) {
  return (
    <div className="bk-twin">
      <Agenda state={state} retry={retry} role={role} />
      <Attention role={role} state={state} />
    </div>
  )
}
export function Overview() {
  const { role } = useBook()
  return (
    <>
      <Cover />
      <div className="bk-section-head">
        <div className="bk-row">
          <h2>Кабинеты</h2>
          <a className="bk-jump" href={'#' + role + '/home'}>
            Открыть кабинет <ArrowUpRight size={16} />
          </a>
        </div>
        <RoleSwitch />
      </div>

      <div className="fh-portals">
        <a href="#tutor/home">
          <span>Главная репетитора</span>
          <ArrowUpRight />
        </a>
        <a href="#student/home">
          <span>Главная ученика</span>
          <ArrowUpRight />
        </a>
      </div>
      <a className="bk-jump" href="#workbench">
        Все рабочие сценарии версии 2.0 <ArrowUpRight size={18} />
      </a>
      <div className="bk-tiles">
        <a href="#foundation">
          <span className="bk-swatches">
            <i />
            <i />
            <i />
          </span>
          <strong>Цвет и шрифт</strong>
          <ArrowUpRight />
        </a>
        <a href="#schedule">
          <img src={calendar} alt="" />
          <strong>Расписание</strong>
          <ArrowUpRight />
        </a>
        <a href="#work">
          <img src={plane} alt="" />
          <strong>Домашняя работа</strong>
          <ArrowUpRight />
        </a>
      </div>
    </>
  )
}
export function Cabinet({ role }: { role: Role }) {
  const { show, connectionFor } = useBook()
  const [state, setState] = useState<ExampleState>('ready')
  const pupil = role === 'student'
  return (
    <>
      <Title
        title={pupil ? 'Кабинет ученика' : 'Кабинет репетитора'}
        sub="Откройте кабинет, чтобы посмотреть обновлённую главную. Ниже можно проверить отдельные состояния блоков."
      >
        <div className="bk-row">
          <a href={'#' + role + '/home'} className="fh-launch">
            Открыть кабинет <ArrowUpRight size={17} />
          </a>
          <Segments value={state} choose={setState} options={states} label="Наполнение кабинета" />
        </div>
      </Title>
      <div className="bk-hello">
        <div>
          <h2>Добрый день, {pupil ? 'Анна' : 'Мария'}!</h2>
          <p>{dayLabel(today)}, Москва</p>
        </div>
        {pupil ? (
          <img src={plane} alt="" />
        ) : (
          <Action onClick={() => show({ kind: 'plan' })}>
            <Plus />
            Запланировать занятие
          </Action>
        )}
      </div>
      <TwoPanels role={role} state={state} retry={() => setState('ready')} />
      {state !== 'empty' && (
        <section className="bk-card bk-roster">
          <h3>
            {pupil ? 'Репетиторы' : 'Ученики'}{' '}
            <span className="bk-mini">{pupil ? 'Связи' : 'Контакты'}</span>
          </h3>
          <div className="bk-people">
            {pupil
              ? tutors.map((name) => (
                  <div key={name}>
                    <Face name={name} />
                    <span>
                      <strong>{name}</strong>
                      <small>Вы подключены</small>
                    </span>
                  </div>
                ))
              : students.map((name, index) => (
                  <button key={name} onClick={() => show({ kind: 'student', index })}>
                    <Face name={name} portrait={index} />
                    <span>
                      <strong>{name}</strong>
                      <small>
                        {connectionFor(index) === 'connected'
                          ? 'Подключён'
                          : connectionFor(index) === 'pending'
                            ? 'Ожидает подключения'
                            : 'Не приглашён'}
                      </small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))}
          </div>
        </section>
      )}
      <Guide title={pupil ? 'Доступ ученика' : 'Приоритет действий'}>
        {pupil
          ? 'Расписание объединяет занятия от всех репетиторов. Ученик видит только своё время и материалы. Изменять занятия может репетитор.'
          : 'На главной остаются занятия и три последних дела. В интерактивном кабинете оплаты также доступны из дел и карточек уроков. Карточки учеников показаны ниже как отдельный компонент.'}{' '}
        Блок заданий — концепт следующего этапа.
      </Guide>
    </>
  )
}
