import { expandCalendar } from './lessons'
import { useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useLive } from '../../learning/context'
import { ArrowDownRight, ArrowUpRight, ChevronRight, ChevronDown } from 'lucide-react'
import { FinanceView, useOutstanding, type FinanceReportProps } from '../../features/Finance'
import { useWorkspace } from '../../shared/workspace'
import { cap, dateOf, day, money, pretty, monthStep } from '../../shared/time'
import { lessonCount } from '../homeModel'
import { read, save } from './store'
import { calendarPeriod } from '../../features/connections/studentCalendar'
import {
  chartMonths,
  financeReport,
  monthForecast,
  additionalPayments,
  ledgerTail,
  paidAfter,
} from './financeReport'

const label = (s: string) => cap(pretty(s, { month: 'long', year: 'numeric' })).replace(' г.', '')
const short = (s: string) => cap(pretty(s, { month: 'short' })).replace('.', '')
const compact = (v: number) => Number((v / 1000).toFixed(1)).toLocaleString('ru-RU')

type PlotProps = Pick<FinanceReportProps, 'month' | 'select'>
type ChartProps = PlotProps & { months: { start: string; value?: number }[] }
function Plot({ months, month, select }: ChartProps) {
  const peak = Math.max(1, ...months.map((m) => m.value ?? 0))
  return (
    <>
      <small className="fn-unit">Суммы на графике в тыс. ₽</small>
      <div className="fn-plot" role="group" aria-label="Поступления за шесть месяцев">
        {months.map((m) => (
          <button
            key={m.start}
            aria-label={label(m.start) + ', ' + (m.value == null ? 'нет данных' : money(m.value))}
            aria-pressed={month === m.start}
            onClick={() => select(m.start)}
          >
            <span className="fn-track">
              <b>{m.value == null ? '—' : money(m.value).replace(' ₽', '')}</b>
              <em>
                {m.value == null ? '—' : m.value > 0 && m.value < 50 ? '<0,1' : compact(m.value)}
              </em>
              <i
                style={{
                  height: !m.value ? 0 : Math.max(3, Math.round((m.value / peak) * 77)) + '%',
                }}
              />
            </span>
            <span>{short(m.start)}</span>
          </button>
        ))}
      </div>
    </>
  )
}

function LiveReport({ month, select }: PlotProps) {
  const { api, profile, zone, today, now } = useWorkspace()
  const current = today.slice(0, 7) + '-01'
  const previous = monthStep(month, -1)
  const through = monthStep(today, -1)
  const starts = chartMonths(current, month)
  // Общие ключи с FinanceView. При просмотре истории прогноз остаётся текущим.
  const dates = [...new Set([...starts, current, ...(month <= current ? [previous] : [])])]
  const ledgers = useQueries({
    queries: dates.map((start) => ({
      queryKey: ['workspace', 'paid', profile.id, start, zone, 0],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.ledger(true, start.slice(0, 7), zone, 0, signal),
      staleTime: 60_000,
    })),
  })
  const at = (date: string) => ledgers[dates.indexOf(date)]
  const selected = at(month)?.data
  const received = at(current)
  const prior = at(previous)
  const partial = month === current && day(through).day < day(through).daysInMonth
  const prev = prior?.data
  const morePayments = partial && !!prev && additionalPayments(prev, through)
  const comparison = useQuery({
    queryKey: [
      'workspace',
      'paid',
      profile.id,
      previous,
      zone,
      'after',
      through,
      prev?.count,
      prev?.total,
    ],
    enabled: morePayments,
    queryFn: ({ signal }) =>
      ledgerTail(prev!, true, through, (offset) =>
        api.ledger(true, previous.slice(0, 7), zone, offset, signal),
      ),
  })
  const compare =
    !prev || (morePayments && !comparison.data)
      ? undefined
      : partial
        ? prev.total -
          paidAfter(prev.items, through) -
          (morePayments ? paidAfter(comparison.data!, through) : 0)
        : prev.total
  const due = useOutstanding()
  const first = due.data
  const start = day(current).toZonedDateTime(zone).toInstant().toString()
  const moreDebts = !!first && first.count > first.items.length
  const debts = useQuery({
    queryKey: ['workspace', 'due', profile.id, 'month', start, first?.count, first?.total],
    enabled: moreDebts,
    queryFn: ({ signal }) =>
      ledgerTail(first!, false, start, (offset) => api.ledger(false, '', zone, offset, signal)),
  })
  const date = day(today)
  const range = calendarPeriod(today, date.daysInMonth - date.day + 1, zone)
  const schedule = useQuery({
    queryKey: ['workspace', 'lessons', profile.id, range],
    queryFn: ({ signal }) => api.lessons(signal, range),
  })
  const errors = [...ledgers, comparison, due, debts, schedule].filter(
    (q) => q.isError && q.isEnabled,
  )
  const forecast =
    received?.data && first && (!moreDebts || debts.data) && schedule.data
      ? monthForecast(
          received.data.total,
          [...first.items, ...(debts.data ?? [])]
            .filter((item) => !item.read_only && Date.parse(item.starts_at) >= Date.parse(start))
            .map((item) => ({ ...item, id: item.lesson_id })),
          schedule.data,
          current,
          zone,
          now,
        )
      : undefined
  function retry() {
    const failed = new Set(errors)
    if (comparison.isError && prior) failed.add(prior)
    if (debts.isError) failed.add(due)
    failed.forEach((q) => void q.refetch())
  }
  return (
    <div className="fn-summary">
      <Trend
        month={month}
        select={select}
        months={starts.map((start) => ({ start, value: at(start)?.data?.total }))}
        amount={selected?.total}
        count={selected?.count}
        compare={compare}
      />
      <Forecast data={forecast} failed={[received, debts, due, schedule].some((q) => q?.isError)} />
      {errors.length > 0 && (
        <div className="fn-error" role="alert">
          Часть данных не удалось обновить.{' '}
          <button className="link" onClick={retry}>
            Повторить
          </button>
        </div>
      )}
    </div>
  )
}

function Report({ month, paid, select, income, outstanding }: FinanceReportProps) {
  const live = useLive()
  return (
    <>
      {live ? (
        <LiveReport month={month} select={select} />
      ) : (
        <DemoReport month={month} select={select} />
      )}
      <div className="totals fn-totals">
        <button className="card" aria-pressed={paid} onClick={() => select(month)}>
          <span>Оплачено</span>
          <strong>{income == null ? '—' : money(income)}</strong>
          <small>{label(month)}</small>
        </button>
        <button className="card" aria-pressed={!paid} onClick={() => select(null)}>
          <span>Ожидает оплаты</span>
          <strong>{outstanding == null ? '—' : money(outstanding)}</strong>
          <small>За всё время</small>
        </button>
      </div>
    </>
  )
}

function DemoReport({ month, select }: PlotProps) {
  const { profile, zone, today, now } = useWorkspace()
  const { data, isError, refetch } = useQuery({
    queryKey: [
      'workspace',
      'paid',
      profile.id,
      'summary',
      zone,
      today,
      month,
      Math.floor(now / 60000),
    ],
    queryFn: () => {
      const db = read()
      const end = monthStep(today.slice(0, 7) + '-01', 1)
      if (expandCalendar(db, day(end).toZonedDateTime(zone).toInstant().toString())) save(db)
      return financeReport(db, profile.id, zone, today, now, month)
    },
  })
  if (isError)
    return (
      <button className="btn" onClick={() => void refetch()}>
        Повторить загрузку отчёта
      </button>
    )
  if (!data) return <p role="status">Загружаем отчёт…</p>
  return (
    <div className="fn-summary">
      <Trend
        month={month}
        select={select}
        amount={data.amount}
        compare={data.compare}
        months={data.months}
      />
      <Forecast data={data} />
    </div>
  )
}

function Trend({
  month,
  select,
  amount,
  compare,
  months,
  count,
}: ChartProps & {
  amount?: number
  compare?: number
  count?: number
}) {
  const { today } = useWorkspace()
  const current = today.slice(0, 7) + '-01'
  const diff = amount != null && compare != null ? amount - compare : 0
  const delta =
    amount != null && compare && month <= current
      ? Math.round((Math.abs(diff) * 100) / compare)
      : null
  const period = (end: string) => (day(end).day === 1 ? '' : '1–') + pretty(end)
  return (
    <section className="card fn-trend">
      <div className="fn-heading">
        <h2>Поступления</h2>
        {current === month ? (
          <span>{label(month)}</span>
        ) : (
          <button className="link" onClick={() => select(current)}>
            Текущий месяц
          </button>
        )}
      </div>
      <div className="fn-figure">
        <strong>{amount == null ? '—' : money(amount)}</strong>
        {delta != null && (
          <span className="fn-delta" data-change={Math.sign(diff)}>
            <span className="sr-only">
              {diff > 0 ? 'Рост на ' : diff < 0 ? 'Снижение на ' : 'Изменение '}
            </span>
            {diff !== 0 && (diff > 0 ? <ArrowUpRight size={17} /> : <ArrowDownRight size={17} />)}
            {delta}%
          </span>
        )}
      </div>
      <small>
        {month === current ? period(today) : label(month)}
        {month <= current &&
          (compare === 0
            ? ' — нет оплат для сравнения'
            : compare != null &&
              (month === current
                ? ' по сравнению с ' + period(monthStep(today, -1))
                : ' / ' + label(monthStep(month, -1)) + ' — ' + money(compare)))}
      </small>
      {count != null && <small>Оплат за месяц — {count}</small>}
      {amount == null && <small role="status">Нет данных о поступлениях</small>}
      <Plot month={month} select={select} months={months} />
    </section>
  )
}

function Forecast({ data, failed }: { data?: ReturnType<typeof monthForecast>; failed?: boolean }) {
  const { today, zone, open } = useWorkspace()
  const [expanded, toggle] = useState(false)
  if (!data)
    return (
      <section className="card fn-forecast">
        <h2>Прогноз на {pretty(today, { month: 'long' })}</h2>
        <p role="status">{failed ? 'Прогноз пока недоступен.' : 'Загружаем прогноз…'}</p>
      </section>
    )
  return (
    <>
      <section className="card fn-forecast">
        <div className="fn-heading">
          <h2>Прогноз на {pretty(today, { month: 'long' })}</h2>
        </div>
        <div className="fn-figure">
          <strong>{money(data.forecast)}</strong>
        </div>
        <small>
          До конца месяца ожидается ещё <b>{money(data.expected)}</b>
        </small>
        <div className="fn-stack" aria-hidden="true">
          {[data.received, data.waiting, data.planned].map((total, i) => (
            <i key={i} hidden={!total} style={{ flex: total }} />
          ))}
        </div>
        <dl>
          {['Уже получено', 'За проведённые', 'По расписанию'].map((name, i) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{money([data.received, data.waiting, data.planned][i]!)}</dd>
            </div>
          ))}
        </dl>
        <button className="fn-open" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
          {expanded ? 'Скрыть расчёт' : 'Как рассчитан прогноз'}
          <ChevronDown size={18} />
        </button>
      </section>
      {expanded && (
        <section className="card fn-explain">
          <h3>Ожидается до конца месяца</h3>
          <p>
            К поступлениям прибавляем стоимость проведённых и предстоящих занятий этого месяца без
            оплаты. Предполагаем, что уроки состоятся и будут оплачены до конца месяца. Старые
            долги, отмены и прошедшие уроки без отметки в прогноз не входят. Предоплату учитываем
            один раз.
          </p>
          {[data.unpaid, data.upcoming].map((rows, index) => (
            <div key={index}>
              <b>
                {index ? 'По расписанию' : 'Уже проведено'} — {lessonCount(rows.length)}
              </b>
              {rows.map((r) => (
                <button key={r.id} onClick={() => open('lesson', { id: r.id })}>
                  <span>
                    {r.student_name}
                    <small>{pretty(dateOf(r.starts_at, zone))}</small>
                  </span>
                  <b>{money(r.price)}</b>
                  <ChevronRight size={17} />
                </button>
              ))}
            </div>
          ))}
        </section>
      )}
    </>
  )
}
export function FinanceDashboard() {
  return <FinanceView Report={Report} />
}
