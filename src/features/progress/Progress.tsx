import { useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChevronDown, ChevronRight, Clock3 } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { Failure } from '../../api/client'
import type { Period } from '../../api/progress'
import { ChoiceMenu } from '../../designbook/demo/ChoiceMenu'
import { clock, dateOf, pretty } from '../../shared/time'
import { Almanac, Folio, Timepiece } from '../../ui/fenloop/Marks'
import { StudyStatus } from '../../ui/fenloop/StudyStatus'
import { zoneName } from '../../shared/zoneNames'
import { useWorkspace } from '../../shared/workspace'
import { DateField } from '../../ui/DateField'
import { Segments } from '../../ui/fenloop/Controls'
import { StudentPicker } from '../../ui/fenloop/Picker'
import { Empty, Heading } from '../../ui/primitives'
import { calendarPeriod, studentReadOptions } from '../connections/studentCalendar'
import {
  dates,
  workGroups,
  type ResultFilter,
  lastDays,
  metrics,
  periodFromSearch,
  periodError,
  resultLabel,
  type Result,
  type Summary,
} from './model'
import { Reports } from './Reports'
import './progress.css'

function useToday() {
  const { profile, now } = useWorkspace()
  // Progress dates use the profile timezone on the server, with UTC as its fallback.
  return dateOf(new Date(now).toISOString(), profile.timezone || 'UTC')
}

function useSummary(subject: string, period: Period) {
  const { api, profile } = useWorkspace()
  return useQuery({
    queryKey: ['workspace', 'progress', profile.id, 'summary', subject, profile.timezone, period],
    queryFn: ({ signal }) =>
      profile.role === 'tutor'
        ? api.progress.student(subject, period, signal)
        : api.progress.mine(subject, period, signal),
    ...studentReadOptions,
    enabled: !!subject && !periodError(period),
  })
}

const metricIcons = [Almanac, Timepiece, Folio] as const

function SummaryCounts({ data }: { data: Summary }) {
  return (
    <dl className="pg-counts" data-ui="progress-counts">
      {metrics(data).map(({ title, count }, index) => {
        const Icon = metricIcons[index]!
        return (
          <div key={title}>
            <dt>
              <Icon size={20} />
              {title}
            </dt>
            <dd>{count}</dd>
          </div>
        )
      })}
    </dl>
  )
}

function Retry({ retry, stale = false }: { retry: () => void; stale?: boolean }) {
  return (
    <div role="alert" className="pg-retry">
      {stale ? 'Не удалось обновить результаты. Показаны предыдущие данные.' : 'Данные недоступны.'}
      <button type="button" className="link" onClick={retry}>
        Повторить загрузку
      </button>
    </div>
  )
}

const resultFilters = [
  { key: 'all', name: 'Все работы' },
  { key: 'check', name: 'На проверке' },
  { key: 'revise', name: 'На доработке' },
  { key: 'overdue', name: 'Срок прошёл' },
  { key: 'review', name: 'К разбору' },
] as const

export function StudentSummary({
  studentId,
  onFilter,
  initial = 'all',
}: {
  studentId: string
  onFilter?: (filter: ResultFilter) => void
  initial?: ResultFilter
}) {
  const [days, setDays] = useState('30')
  const period = lastDays(useToday(), Number(days))
  const { data, isError, refetch } = useSummary(studentId, period)
  const target = '/tutor/progress?student=' + studentId + (days === '30' ? '' : '&days=' + days)
  const overview = !!onFilter
  const groups = data && overview ? workGroups(data) : null
  const reportLink = (
    <Link to={target} className="link pg-report-link">
      Прогресс и отчёты <ArrowUpRight size={18} />
    </Link>
  )
  return (
    <section className="pg-mini" data-ui="student-summary" data-compact={overview}>
      <div className="pg-mini-head">
        {overview ? (
          <h3>
            <button type="button" className="sc-jump" onClick={() => onFilter('all')}>
              Работы за 30 дней <ChevronRight size={18} />
            </button>
          </h3>
        ) : (
          <div>
            <h3>Последние {days} дней</h3>
            <small>{dates(period)}</small>
          </div>
        )}
        {overview ? (
          data && (
            <span className="pg-issued-count">
              Выдано <b>{data.assignments}</b>
            </span>
          )
        ) : (
          <Segments
            label="Период успеваемости"
            value={days}
            options={['7', '30', '90'].map((id) => ({ id, label: id + ' дней' }))}
            choose={setDays}
          />
        )}
      </div>
      {isError ? (
        <Retry retry={() => void refetch()} />
      ) : !data ? (
        <p role="status">Загружаем результаты…</p>
      ) : onFilter && groups ? (
        data.assignments ? (
          <div className="pg-quick">
            {resultFilters.slice(1).map(({ key, name }) => {
              const list = groups[key]
              if (key === 'review' && !list.length) return null
              return (
                <button
                  type="button"
                  key={key}
                  disabled={!list.length}
                  onClick={() => onFilter(key)}
                >
                  <span>{name}</span>
                  <b>{list.length}</b>
                  <ChevronRight size={17} aria-hidden />
                </button>
              )
            })}
          </div>
        ) : (
          <p className="pg-quiet">За этот период работ не выдавали.</p>
        )
      ) : (
        <SummaryCounts data={data} />
      )}
      {overview || isError || !data ? (
        reportLink
      ) : (
        <>
          <div className="pg-mini-head">
            <h3>Результаты работ</h3>
            {reportLink}
          </div>
          <Results key={days} data={data} initial={initial} compact />
        </>
      )}
    </section>
  )
}

function Attempt({ row, summary }: { row: Result; summary: Summary }) {
  const best = summary.best.includes(row.id)
  const late = summary.overdue.includes(row.id)
  const pass = row.grading === 'auto' || row.grading === 'pass'
  const status =
    pass && row.status === 'graded' && row.grade !== null
      ? row.grade
        ? 'passed'
        : 'failed'
      : row.status
  return (
    <div className="pg-attempt">
      <div className="pg-outcome">
        {row.attempt !== null && <span>Попытка {row.attempt}</span>}
        {best && <span className="pg-best">Лучшая</span>}
        {late && <StudyStatus state="overdue">Срок прошёл</StudyStatus>}
        <StudyStatus state={status}>{resultLabel(row)}</StudyStatus>
      </div>
      {!!row.review_positions.length && (
        <small>Разобрать № {row.review_positions.join(', ')}</small>
      )}
      {!!row.skipped_positions.length && (
        <small>Пропущены № {row.skipped_positions.join(', ')}</small>
      )}
    </div>
  )
}

function Results({
  data,
  compact = false,
  initial = 'all',
}: {
  data: Summary
  compact?: boolean
  initial?: ResultFilter
}) {
  const { open, profile, zone } = useWorkspace()
  const [filter, choose] = useState<ResultFilter>(initial)
  const [all, expand] = useState(false)
  const listId = useId()
  const section = useRef<HTMLElement>(null)
  const groups = workGroups(data)
  const filters = resultFilters.filter(
    ({ key }) => key !== 'review' || groups.review.length || filter === key,
  )
  function show(key: ResultFilter) {
    choose(key)
    expand(false)
  }
  const visible = groups[filter]
  const tests = profile.role === 'tutor' ? '/tutor/bank' : '/student/tests'
  const limit = compact ? 5 : 7
  return (
    <section
      className={compact ? 'pg-results pg-in-card' : 'card pg-results'}
      data-ui="progress-results"
      ref={section}
    >
      {!compact && <h2>Работы и попытки</h2>}
      {!groups.all.length ? (
        <p>За этот период работ не выдавали.</p>
      ) : (
        <>
          {compact && (
            <ChoiceMenu<ResultFilter>
              name="pg-status-picker"
              label="Статус работы"
              options={filters.map(({ key, name }) => ({
                id: key,
                label: name + ' (' + groups[key].length + ')',
              }))}
              value={filter}
              onChange={show}
            />
          )}
          <div className="pg-filters" role="group" aria-label="Статус работы">
            {filters.map(({ key, name }) => (
              <button
                type="button"
                key={key}
                aria-pressed={key === filter}
                onClick={() => show(key)}
              >
                <span>{name}</span> <b>{groups[key].length}</b>
              </button>
            ))}
          </div>
          {filter === 'review' && !!visible.length && (
            <p className="pg-explain">
              Попытки с потерей баллов или пропущенными вопросами. Откройте тест, чтобы посмотреть
              ответы.
            </p>
          )}
          {!visible.length && <p role="status">Работ для этого фильтра нет.</p>}
          <div className="pg-work-list" id={listId}>
            {visible.slice(0, all ? undefined : limit).map(([id, rows]) => {
              const first = rows[0]!
              const due = first.due_at
              return (
                <article key={id} className="pg-result" data-entity={id}>
                  <div className="pg-work">
                    {first.issue_id ? (
                      <Link to={tests + '?issue=' + first.issue_id}>{first.title}</Link>
                    ) : (
                      <button type="button" onClick={() => open('homework', { id })}>
                        {first.title}
                      </button>
                    )}
                    <small>
                      {first.issue_id
                        ? 'Тест'
                        : first.grading === 'auto'
                          ? 'Отметка о выполнении'
                          : 'Домашняя работа'}
                      {due
                        ? ', до ' +
                          pretty(dateOf(due, zone), {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          }).replace(' г.', '') +
                          ' в ' +
                          clock(due, zone)
                        : ', без срока'}
                    </small>
                  </div>
                  <div>
                    {rows.map((row) => (
                      <Attempt key={row.id} row={row} summary={data} />
                    ))}
                  </div>
                  <ChevronRight size={19} className="pg-arrow" aria-hidden="true" />
                </article>
              )
            })}
          </div>
          {visible.length > limit && (
            <div className="pg-expand">
              <span>
                {all ? visible.length : limit} из {visible.length}
              </span>
              <button
                type="button"
                className="link"
                aria-expanded={all}
                aria-controls={listId}
                onClick={() => {
                  if (all) section.current?.scrollIntoView({ block: 'start' })
                  expand(!all)
                }}
              >
                {all ? 'Свернуть' : 'Показать все работы'}
                <ChevronDown size={18} aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

function PeriodPicker({ value, onChange }: { value: Period; onChange: (value: Period) => void }) {
  const today = useToday()
  const presets = [7, 30, 90].map((days) => ({
    id: lastDays(today, days).start,
    label: days + ' дней',
  }))
  return (
    <>
      <div className="pg-dates">
        <DateField
          label="С"
          value={value.start}
          today={today}
          onChange={(start) => onChange({ ...value, start })}
        />
        <DateField
          label="По"
          value={value.end}
          today={today}
          onChange={(end) => onChange({ ...value, end })}
        />
      </div>
      <div className="pg-presets">
        <span aria-hidden="true">За последние</span>
        <Segments
          label="За последние"
          options={presets}
          value={value.end === today ? value.start : ''}
          choose={(start) => onChange({ start, end: today })}
        />
      </div>
    </>
  )
}

function Overview({ subject, period }: { subject: string; period: Period }) {
  const { profile } = useWorkspace()
  const { data, error, refetch } = useSummary(subject, period)
  const issue = periodError(period)
  const [all, expand] = useState(false)
  const stepsId = useId()
  if (issue)
    return (
      <p role="alert" className="notice">
        {issue}
      </p>
    )
  const retry = () => void refetch()
  const unavailable = error instanceof Failure && [403, 404].includes(error.status)
  if (error && (!data || unavailable)) return <Retry retry={retry} />
  if (!data) return <p role="status">Загружаем результаты…</p>
  // При фоновом сбое оставляем редактор с комментарием на месте.
  const warning = error ? <Retry stale retry={retry} /> : null
  return (
    <>
      {warning}
      <div className="card pg-overview">
        <div className="pg-period-line">
          <h2>{dates(period)}</h2>
          <span title="Часовой пояс">
            <Clock3 size={17} aria-hidden />
            {zoneName(profile.timezone || 'UTC')}
          </span>
        </div>
        <SummaryCounts data={data} />
        <small>Занятия учитываются по дате проведения, работы — по дате выдачи.</small>
        {!!data.next_steps.length && (
          <section className="pg-next" data-ui="progress-next">
            <h2>Что разобрать</h2>
            <ol id={stepsId} role="list">
              {data.next_steps.slice(0, all ? undefined : 3).map((text, i) => (
                <li key={i}>
                  <span aria-hidden="true">{i + 1}</span>
                  {text}
                </li>
              ))}
            </ol>
            {data.next_steps.length > 3 && (
              <button
                type="button"
                className="link"
                aria-expanded={all}
                aria-controls={stepsId}
                onClick={() => expand(!all)}
              >
                {all ? 'Свернуть' : 'Показать все рекомендации'}
                <ChevronDown size={18} aria-hidden="true" />
              </button>
            )}
          </section>
        )}
      </div>
      <Results key={period.start + period.end} data={data} />
      {profile.role === 'tutor' && (
        <Reports studentId={subject} period={period} data={data} warning={warning} />
      )}
    </>
  )
}

export function Progress() {
  const { profile, api, open, students } = useWorkspace()
  const today = useToday()
  const [params, change] = useSearchParams()
  const period = periodFromSearch(params, today)
  function selectPeriod(value: Period) {
    const next = new URLSearchParams(params)
    next.delete('days')
    next.set('from', value.start)
    next.set('to', value.end)
    change(next, { replace: true, preventScrollReset: true })
  }
  const tutor = profile.role === 'tutor'
  const key = tutor ? 'student' : 'connection'
  const choices = useQuery({
    queryKey: ['workspace', 'progress', profile.id, 'choices', today],
    queryFn: async ({ signal }) => {
      if (tutor)
        return (await api.students(signal, true)).map(({ id, name }) => ({
          id,
          name: name + ' (архив)',
        }))
      const { tutors } = await api.studentCalendar(
        calendarPeriod(today, 1, profile.timezone || 'UTC'),
        signal,
      )
      return tutors.flatMap((person) =>
        person.archived || !person.connection_id
          ? []
          : [{ id: person.connection_id, name: person.name }],
      )
    },
    ...studentReadOptions,
  })
  const options = tutor ? [...students, ...(choices.data ?? [])] : (choices.data ?? [])
  const requested = params.get(key)
  const subject = requested ?? options[0]?.id ?? ''
  const select = (id: string) => {
    const next = new URLSearchParams(params)
    next.set(key, id)
    change(next, { replace: true, preventScrollReset: true })
  }
  const selected = options.find(({ id }) => id === subject)
  return (
    <>
      <Heading
        title="Прогресс"
        action={
          tutor &&
          selected && (
            <button
              type="button"
              className="link"
              onClick={() => open('student', { id: selected.id })}
            >
              Карточка ученика <ChevronRight size={18} aria-hidden />
            </button>
          )
        }
      />
      <div className="pg-page" data-ui="progress">
        {choices.isError && !options.length ? (
          <Retry retry={() => void choices.refetch()} />
        ) : !choices.data && !options.length ? (
          <p role="status">Загружаем список…</p>
        ) : !options.length ? (
          <Empty
            title={
              tutor ? 'Сначала добавьте ученика' : 'Пока нет активных подключений к репетиторам'
            }
            action={
              tutor && (
                <button className="btn" onClick={() => open('new-student')}>
                  Добавить ученика
                </button>
              )
            }
          />
        ) : (
          <>
            {choices.isError && <Retry retry={() => void choices.refetch()} />}
            <section
              className="card pg-controls"
              data-ui="progress-filters"
              aria-label="Фильтры прогресса"
            >
              {tutor ? (
                <StudentPicker options={options} value={subject} onChange={select} required />
              ) : (
                <ChoiceMenu
                  label="Репетитор"
                  options={options.map(({ id, name }) => ({ id, label: name }))}
                  value={selected?.id ?? ''}
                  onChange={select}
                />
              )}
              <PeriodPicker value={period} onChange={selectPeriod} />
            </section>
            {selected ? (
              <Overview key={profile.id + subject} subject={subject} period={period} />
            ) : (
              <p role="status">{tutor ? 'Выберите ученика.' : 'Выберите доступного репетитора.'}</p>
            )}
          </>
        )}
      </div>
    </>
  )
}
