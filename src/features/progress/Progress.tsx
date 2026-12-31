import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChevronRight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { Failure } from '../../api/client'
import type { Period } from '../../api/progress'
import { ChoiceMenu } from '../../designbook/demo/ChoiceMenu'
import { clock, dateOf, pretty } from '../../shared/time'
import { useWorkspace } from '../../shared/workspace'
import { DateField } from '../../ui/DateField'
import { StudentPicker } from '../../ui/fenloop/Picker'
import { Empty, Heading } from '../../ui/primitives'
import { calendarPeriod, studentReadOptions } from '../connections/studentCalendar'
import {
  dates,
  groupResults,
  lastDays,
  metrics,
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

function SummaryCounts({ data }: { data: Summary }) {
  return (
    <dl className="pg-counts" data-ui="progress-counts">
      {metrics(data).map(({ title, count }) => (
        <div key={title}>
          <dt>{title}</dt>
          <dd>{count}</dd>
        </div>
      ))}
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

export function StudentSummary({ studentId }: { studentId: string }) {
  const period = lastDays(useToday(), 30)
  const { data, isError, refetch } = useSummary(studentId, period)
  return (
    <section className="pg-mini" data-ui="student-summary">
      <h3>Последние 30 дней</h3>
      <small>{dates(period)}</small>
      {isError ? (
        <Retry retry={() => void refetch()} />
      ) : !data ? (
        <p role="status">Загружаем результаты…</p>
      ) : (
        <>
          <SummaryCounts data={data} />
          {data.next_steps.length > 0 && <p>{data.next_steps[0]}</p>}
        </>
      )}
      <Link to={'/tutor/progress?student=' + studentId} className="link">
        Прогресс и отчёты <ArrowUpRight size={18} />
      </Link>
    </section>
  )
}

function Attempt({ row, summary }: { row: Result; summary: Summary }) {
  const best = summary.best.includes(row.id)
  return (
    <div className="pg-attempt">
      <div>
        {row.attempt !== null && <span>Попытка {row.attempt}</span>}
        <strong>{resultLabel(row)}</strong>
        {best && <span className="pg-best">Лучшая</span>}
        {summary.overdue.includes(row.id) && <span className="pg-late">Срок прошёл</span>}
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

function Results({ data }: { data: Summary }) {
  const { open, profile, zone } = useWorkspace()
  const [filter, choose] = useState<'all' | 'check' | 'revise' | 'overdue'>('all')
  const [all, expand] = useState(false)
  const groups = groupResults(data.results)
  const filters = [
    { key: 'all', name: 'Все работы' },
    { key: 'check', name: 'На проверке' },
    { key: 'revise', name: 'На доработке' },
    { key: 'overdue', name: 'Срок прошёл' },
  ] as const
  const visible =
    filter === 'all'
      ? groups
      : groups.filter(([, rows]) => rows.some((row) => data[filter].includes(row.id)))
  const tests = profile.role === 'tutor' ? '/tutor/bank' : '/student/tests'
  return (
    <section className="card pg-results" data-ui="progress-results">
      <h2>Работы и попытки</h2>
      {!groups.length ? (
        <p>За этот период работ не выдавали.</p>
      ) : (
        <>
          <div className="pg-filters" role="group" aria-label="Статус работы">
            {filters.map(({ key, name }) => (
              <button
                type="button"
                key={key}
                aria-pressed={key === filter}
                onClick={() => {
                  choose(key)
                  expand(false)
                }}
              >
                {name} <b>{key === 'all' ? data.assignments : data[key].length}</b>
              </button>
            ))}
          </div>
          {!visible.length && <p>Работ с таким статусом нет.</p>}
          {visible.slice(0, all ? undefined : 7).map(([id, rows]) => {
            const first = rows[0]!
            const due = first.due_at
            const title = (
              <>
                {first.title}
                <ChevronRight size={18} />
              </>
            )
            return (
              <article key={id} className="pg-result" data-entity={id}>
                <div>
                  {first.issue_id ? (
                    <Link to={tests + '?issue=' + first.issue_id}>{title}</Link>
                  ) : (
                    <button type="button" onClick={() => open('homework', { id })}>
                      {title}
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
                        }) +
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
              </article>
            )
          })}
          {visible.length > 7 && (
            <button type="button" className="link" aria-expanded={all} onClick={() => expand(!all)}>
              {all ? 'Свернуть' : 'Показать все работы'}
            </button>
          )}
        </>
      )}
    </section>
  )
}

function PeriodPicker({ value, onChange }: { value: Period; onChange: (value: Period) => void }) {
  const today = useToday()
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
      <div className="pg-filters" role="group" aria-label="Период">
        {[7, 30, 90].map((n) => {
          const range = lastDays(today, n)
          return (
            <button
              type="button"
              key={n}
              aria-pressed={range.start === value.start && range.end === value.end}
              onClick={() => onChange(range)}
            >
              {n} дней
            </button>
          )
        })}
      </div>
    </>
  )
}

function Overview({ subject, period }: { subject: string; period: Period }) {
  const { profile } = useWorkspace()
  const { data, error, refetch } = useSummary(subject, period)
  const issue = periodError(period)
  const [all, expand] = useState(false)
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
        <SummaryCounts data={data} />
        <small>
          Учитываем даты занятий и выдачи работ. Часовой пояс {profile.timezone || 'UTC'}.
        </small>
        {!!data.next_steps.length && (
          <section className="pg-next">
            <h2>Что разобрать</h2>
            <ul>
              {data.next_steps.slice(0, all ? undefined : 3).map((text, i) => (
                <li key={i}>{text}</li>
              ))}
            </ul>
            {data.next_steps.length > 3 && (
              <button
                type="button"
                className="link"
                aria-expanded={all}
                onClick={() => expand(!all)}
              >
                {all ? 'Свернуть' : 'Показать все рекомендации'}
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
  const [period, selectPeriod] = useState(() => lastDays(today, 30))
  const [params, change] = useSearchParams()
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
  const select = (id: string) => change({ [key]: id }, { replace: true, preventScrollReset: true })
  const selected = options.find(({ id }) => id === subject)
  return (
    <>
      <Heading title="Прогресс" />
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
            <section className="card pg-controls">
              {tutor ? (
                <StudentPicker
                  options={options}
                  value={subject}
                  onChange={select}
                  required
                  inspect={(id) => open('student', { id })}
                />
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
