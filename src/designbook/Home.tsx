import { useId } from 'react'
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Pocket, Sheet } from '../ui/fenloop/Marks'
import type { CalendarLesson } from '../api/client'
import { hasOverlap, lessonName } from '../shared/calendar'
import { clock, day, pretty, cap, isLive, lessonState, dateOf, shift } from '../shared/time'
import { Action, Face, DialogPanel } from '../ui/fenloop/Controls'
import { Attention, useWorkList } from './Cabinets'
import { useBook } from './state'
import { dayLabel, exercises, lessonDate, now, portrait, today, zone, type Role } from './model'
import { library } from './study'
import {
  type AgendaDay,
  dayPage,
  shownDates,
  initialLayout,
  lessonCount,
  lessonWord,
  plural,
  outstanding,
  overviewDays,
  weekCounts,
} from './homeModel'

function useHomeLayout(role: Role) {
  const { layouts, setLayouts } = useBook()
  const update = (patch: Partial<typeof initialLayout>) =>
    setLayouts((prev) => ({ ...prev, [role]: { ...prev[role], ...patch } }))
  return { current: layouts[role], update }
}
const schedule = (role: Role, date: string) => '#' + role + '/schedule/' + date
type MetricProps = { title: string; short: string; value: number; href: string; note?: string }
function Metric({ title, value, href, note, short }: MetricProps) {
  return (
    <a className="fh-metric" aria-label={short + ', ' + value} href={href} title={note}>
      <b>{value}</b>
      <span className="fh-metric-title">{title}</span>
      <span className="fh-metric-brief">{short}</span>
    </a>
  )
}

function Metrics({ role, first }: { role: Role; first: AgendaDay }) {
  const { plan, layouts, answers, study, paid, reviewed } = useBook()
  const count = Object.keys(exercises).length - Object.keys(answers).length + study.active.length
  const unread = library.filter((m) => !study.opened.includes(m.id)).length
  const checks = Number(!reviewed)
  const missing = outstanding(plan, true).length
  const payments = layouts[role].payments
  const ends = first.items
    .map((row) => row.ends_at)
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0]
  const timeNote = !ends
    ? 'свободный день'
    : !first.count
      ? 'идёт со вчера'
      : first.remaining === first.count
        ? 'до ' + clock(ends, zone)
        : 'осталось ' + first.remaining
  return (
    <section className="fh-metrics" aria-label="Сводка">
      <Metric
        title={lessonWord(first.count) + ' сегодня'}
        short="Занятий сегодня"
        value={first.count}
        note={timeNote}
        href={schedule(role, today)}
      />
      {role === 'tutor' ? (
        <>
          <Metric
            title={checks === 1 ? 'работа на проверке' : 'работ на проверке'}
            short="На проверке"
            value={checks}
            href="#tutor/work/pending"
          />
          {payments ? (
            <Metric
              title={paid ? 'уроков к оплате' : 'урок к оплате'}
              short="К оплате"
              value={paid ? 0 : 1}
              href="#tutor/finance/due"
            />
          ) : (
            <Metric
              title={plural(missing, 'урок', 'урока', 'уроков') + ' без отметки'}
              short="Без отметки"
              value={missing}
              href="#tutor/attention/marks"
            />
          )}
        </>
      ) : (
        <>
          <Metric
            title={plural(count, 'задание', 'задания', 'заданий')}
            short="Задания"
            value={count}
            href="#student/work"
          />
          <Metric
            title={plural(unread, 'новый материал', 'новых материала', 'новых материалов')}
            short="Новые материалы"
            value={unread}
            href="#student/materials/unread"
          />
        </>
      )}
    </section>
  )
}

function Row({ row }: { row: CalendarLesson }) {
  const { show } = useBook()
  const start = clock(row.starts_at, zone)
  const end = clock(row.ends_at, zone)
  const live = isLive(row, now)
  const begins = lessonDate(row)
  const ends = dateOf(row.ends_at, zone)
  const crosses = begins !== ends
  const label = lessonName(row)
  const status = lessonState(row, now)
  return (
    <button
      type="button"
      className="fl-lesson fh-slot"
      data-ui="lesson-row"
      data-entity={row.id}
      data-live={live}
      onClick={() => show({ kind: 'lesson', row })}
    >
      <span className="fh-interval" data-overnight={crosses}>
        {crosses ? (
          <>
            {pretty(begins)}, {start}
            <br />
            {pretty(ends)}, {end}
          </>
        ) : (
          start + '–' + end
        )}
      </span>
      <Face name={label} portrait={portrait(row)} />
      <span className="fh-name">{label}</span>
      <span className="fh-indicators">
        {hasOverlap(row) && <span className="fh-overlap">Пересечение</span>}
        {status !== 'Запланировано' && <span className="fh-when">{status}</span>}
      </span>
    </button>
  )
}

function DayBlock({
  info,
  role,
  opened,
  onToggle,
}: {
  info: AgendaDay
  role: Role
  opened: boolean
  onToggle: () => void
}) {
  const id = useId()
  const { date, items, remaining, count } = info
  const { show } = useBook()
  const { current: layout, update } = useHomeLayout(role)
  const setPage = (value: number) => update({ page: { ...layout.page, [date]: value } })
  const { from, until, index, min, max } = dayPage(info, layout.page[date] ?? 0)
  const current = date === today
  const title = current
    ? 'Сегодня'
    : date === shift(today, 1)
      ? 'Завтра'
      : cap(pretty(date, { weekday: 'long' }))
  const rangeStart = from + 1
  return (
    <section className="fh-day">
      <div className="fh-day-head">
        <button
          className="fh-day-toggle"
          aria-expanded={opened}
          aria-controls={id}
          onClick={(event) => {
            const section = event.currentTarget.closest('section')
            onToggle()
            if (!opened) requestAnimationFrame(() => section?.scrollIntoView({ block: 'nearest' }))
          }}
        >
          <span>
            <strong>{title}</strong>
            <span>{pretty(date)}</span>
          </span>
          <span className="fh-count">
            {current && count && count !== remaining
              ? 'Осталось ' + remaining + ' из ' + count
              : count
                ? lessonCount(count)
                : items.length
                  ? 'Идёт занятие'
                  : 'Свободно'}
          </span>
          <ChevronDown size={18} aria-hidden />
        </button>
      </div>
      <div id={id} hidden={!opened}>
        {items.length > 0 ? (
          <div className="fh-rows">
            {items.slice(from, until).map((row) => (
              <Row key={row.id} row={row} />
            ))}
          </div>
        ) : (
          <div className="fh-free">
            <span>На этот день занятий нет</span>
            {role === 'tutor' && (
              <button className="bk-jump" onClick={() => show({ kind: 'plan', date })}>
                <Plus size={16} />
                Добавить занятие
              </button>
            )}
          </div>
        )}
        {max > min && (
          <div className="fh-pages">
            <button
              aria-label={'Предыдущие занятия, ' + pretty(date)}
              disabled={index === min}
              onClick={() => setPage(index - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <span aria-live="polite">
              {rangeStart}–{until} из {items.length}
            </span>
            <button
              aria-label={'Следующие занятия, ' + pretty(date)}
              disabled={index === max}
              onClick={() => setPage(index + 1)}
            >
              <ChevronRight size={18} />
            </button>
            <a className="bk-jump" href={schedule(role, date)}>
              Весь день <ArrowUpRight size={16} />
            </a>
          </div>
        )}
      </div>
    </section>
  )
}

type Overview = ReturnType<typeof overviewDays>
function Upcoming({ role, view, focusDate }: { role: Role; view: Overview; focusDate?: string }) {
  const { plans, later } = view
  const { current, update } = useHomeLayout(role)
  const preset = plans.some((p) => p.date === focusDate)
    ? plans.map((p) => p.date === focusDate)
    : shownDates(plans)
  const open = preset.map((value, i) => current.expanded[plans[i]!.date] ?? value)
  return (
    <section className="bk-card bk-agenda fh-upcoming">
      <div className="fh-card-head">
        <h2>Ближайшие занятия</h2>
      </div>
      {plans.map((p, i) => (
        <DayBlock
          key={p.date}
          info={p}
          role={role}
          opened={!!open[i]}
          onToggle={() => update({ expanded: { ...current.expanded, [p.date]: !open[i] } })}
        />
      ))}
      {!plans.some((p) => p.items.length) && later && (
        <a href={schedule(role, lessonDate(later))} className="fh-follow">
          <strong>Следующее занятие</strong>
          <span>
            {dayLabel(lessonDate(later))} в {clock(later.starts_at, zone)}
          </span>
          <ArrowUpRight size={18} />
        </a>
      )}
    </section>
  )
}

function Week({ role, buckets }: { role: Role; buckets: Overview['buckets'] }) {
  const {
    current: { weekOffset: offset },
    update,
  } = useHomeLayout(role)
  const setOffset = (weekOffset: number) => update({ weekOffset })
  const { week, peak, total } = weekCounts(buckets, today, offset)
  const first = week[0]!.date
  const last = week[6]!.date
  const period =
    day(first).month === day(last).month
      ? day(first).day + '–' + pretty(last)
      : pretty(first) + ' – ' + pretty(last)
  return (
    <section className="bk-card fh-week">
      <div className="fh-card-head">
        <h2>Нагрузка недели</h2>
        <strong aria-live="polite">{lessonCount(total)}</strong>
      </div>
      <div className="fh-range">
        <span aria-live="polite">{period}</span>
        {offset !== 0 && (
          <button type="button" className="bk-jump" onClick={() => setOffset(0)}>
            Текущая
          </button>
        )}
        <button aria-label="Предыдущая неделя" onClick={() => setOffset(offset - 1)}>
          <ChevronLeft size={20} />
        </button>
        <button aria-label="Следующая неделя" onClick={() => setOffset(offset + 1)}>
          <ChevronRight size={20} />
        </button>
      </div>
      <ol className="fh-bars" aria-label="Занятия по дням недели">
        {week.map(({ date, count }) => (
          <li key={date}>
            <a
              aria-current={date === today ? 'date' : undefined}
              href={schedule(role, date)}
              aria-label={dayLabel(date) + ', ' + lessonCount(count)}
              title={'Открыть ' + pretty(date)}
            >
              <b>{count}</b>
              <span
                className="fh-bar"
                data-empty={!count}
                style={{ height: count ? (68 * count) / peak + '%' : '3px' }}
              />
              <span className="fh-weekday">{cap(pretty(date, { weekday: 'short' }))}</span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function HomeSettings({ role, onClose }: { role: Role; onClose: () => void }) {
  const { current, update } = useHomeLayout(role)
  return (
    <DialogPanel title="Настроить главную" onClose={onClose}>
      <div className="bk-flow fh-settings">
        <h3>{role === 'tutor' ? 'Кабинет репетитора' : 'Кабинет ученика'}</h3>
        <label>
          <input
            type="checkbox"
            checked={current.chart}
            onChange={(e) => update({ chart: e.target.checked })}
          />
          Нагрузка недели
        </label>
        <div className="bk-row">
          <Action onClick={onClose}>Готово</Action>
          <Action variant="quiet" onClick={() => update(initialLayout)}>
            По умолчанию
          </Action>
        </div>
      </div>
    </DialogPanel>
  )
}

function NextWork() {
  const { show } = useBook()
  const works = useWorkList()
  const next = works.find((item) => 'test' in item && item.test.started) ?? works[0]
  if (!next)
    return (
      <a className="fh-launch" aria-label="Материалы" href="#student/materials">
        <Pocket size={19} />
        <span className="fh-text">Материалы</span>
      </a>
    )
  const label =
    'test' in next ? (next.test.started ? 'Продолжить тест' : 'Открыть тест') : 'Открыть задание'
  const name = 'test' in next ? next.test.title : exercises[next.key].name
  return (
    <Action
      title={label + ' «' + name + '»'}
      aria-label={label + ' «' + name + '»'}
      onClick={() =>
        show(
          'test' in next
            ? { kind: 'quiz', id: next.test.id, inspect: false }
            : { kind: 'work', role: 'student', item: next.key },
        )
      }
    >
      <Sheet />
      <span className="fh-text">{label}</span>
    </Action>
  )
}
export function Home({ role, focusDate }: { role: Role; focusDate?: string }) {
  const { show, plan, studentPlan, layouts } = useBook()
  const child = role === 'student'
  const data = overviewDays(child ? studentPlan : plan, today, zone, now)
  const layout = layouts[role]
  return (
    <div className="fh-home">
      <div className="fh-welcome">
        <h1 id="book-title" tabIndex={-1}>
          Добрый&nbsp;день, {child ? 'Анна' : 'Мария'}!
        </h1>
        <a className="fh-date-phone" href={schedule(role, today)}>
          {dayLabel(today)}
        </a>
        <div className="fh-actions">
          {child ? (
            <NextWork />
          ) : (
            <Action aria-label="Запланировать занятие" onClick={() => show({ kind: 'plan' })}>
              <Plus />
              <span className="fh-wide">Новое занятие</span>
            </Action>
          )}
        </div>
      </div>
      {role === 'tutor' && layout.metrics && <Metrics role={role} first={data.plans[0]!} />}
      <div className="fh-board">
        <Upcoming role={role} view={data} focusDate={focusDate} />
        <div className="fh-today">
          <Attention role={role} inside state="ready" />
          {layout.chart && <Week role={role} buckets={data.buckets} />}
        </div>
      </div>
    </div>
  )
}
