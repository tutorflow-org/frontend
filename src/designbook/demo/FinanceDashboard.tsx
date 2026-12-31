import { expandCalendar } from './lessons'
import { useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useLive } from '../../learning/context'
import { ArrowDownRight, ArrowUpRight, ChevronRight, ChevronDown } from 'lucide-react'
import { FinanceView, type FinanceReportProps } from '../../features/Finance'
import { useWorkspace } from '../../shared/workspace'
import { cap, dateOf, day, money, pretty, monthStep } from '../../shared/time'
import { lessonCount } from '../homeModel'
import { read, save } from './store'
import { financeReport } from './financeReport'

const label = (s: string) => cap(pretty(s, { month: 'long', year: 'numeric' })).replace(' г.', '')
const short = (s: string) => cap(pretty(s, { month: 'short' })).replace('.', '')
const compact = (v: number) => Number((v / 1000).toFixed(1)).toLocaleString('ru-RU')

type PlotProps = Pick<FinanceReportProps, 'month' | 'select'>
function Plot({
  months,
  month,
  select,
}: PlotProps & { months: { start: string; value?: number }[] }) {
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
  const { api, profile, zone, today } = useWorkspace()
  const current = today.slice(0, 7) + '-01'
  const through = month < monthStep(current, -5) || month > current ? month : current
  const starts = Array.from({ length: 6 }, (_, i) => monthStep(through, i - 5))
  // Общий ключ с первой страницей FinanceView. Сервер возвращает итог за весь месяц.
  const ledgers = useQueries({
    queries: starts.map((start) => ({
      queryKey: ['workspace', 'paid', profile.id, start, zone, 0],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.ledger(true, start.slice(0, 7), zone, 0, signal),
      staleTime: 60_000,
    })),
  })
  const failed = ledgers.filter((ledger) => ledger.isError)
  const months = starts.map((start, index) => ({ start, value: ledgers[index]?.data?.total }))
  const selected = ledgers[starts.indexOf(month)]?.data
  return (
    <div className="fn-summary">
      <section className="card fn-trend" style={{ gridColumn: '1 / -1' }}>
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
          <strong>{selected ? money(selected.total) : '—'}</strong>
        </div>
        <small>
          {current !== month && label(month) + ', '}
          {selected && 'Оплат за месяц — ' + selected.count}
        </small>
        <Plot months={months} month={month} select={select} />
        {ledgers.some((ledger) => ledger.isPending) && (
          <small role="status">Загружаем поступления…</small>
        )}
        {failed.length > 0 && (
          <div role="alert">
            Часть данных не удалось обновить.{' '}
            <button
              className="link"
              onClick={() => failed.forEach((ledger) => void ledger.refetch())}
            >
              Повторить
            </button>
          </div>
        )}
      </section>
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
  const { profile, zone, today, now, open } = useWorkspace()
  const [expanded, toggle] = useState(false)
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
  const diff = data ? data.amount - data.compare : 0
  const current = month === today.slice(0, 7) + '-01'
  const delta =
    data?.compare && month <= data.month ? Math.round((Math.abs(diff) * 100) / data.compare) : null
  return (
    <>
      {isError && (
        <button className="btn" onClick={() => void refetch()}>
          Повторить загрузку отчёта
        </button>
      )}
      {data && (
        <div className="fn-summary">
          <section className="card fn-trend">
            <div className="fn-heading">
              <h2>Поступления</h2>
              {current ? (
                <span>{label(month)}</span>
              ) : (
                <button className="link" onClick={() => select(data.month)}>
                  Текущий месяц
                </button>
              )}
            </div>
            <div className="fn-figure">
              <strong>{money(data.amount)}</strong>
              {delta != null && (
                <span className="fn-delta" data-change={Math.sign(diff)}>
                  <span className="sr-only">
                    {diff > 0 ? 'Рост на ' : diff < 0 ? 'Снижение на ' : 'Изменение '}
                  </span>
                  {diff !== 0 &&
                    (diff > 0 ? <ArrowUpRight size={17} /> : <ArrowDownRight size={17} />)}
                  {delta}%
                </span>
              )}
            </div>
            <small>
              {current
                ? (day(today).day === 1 ? '1' : '1–' + day(today).day) +
                  ' ' +
                  pretty(today).split(' ')[1]
                : label(month)}
              {month > data.month
                ? ''
                : delta == null
                  ? ' — нет оплат для сравнения'
                  : current
                    ? ' по сравнению с ' +
                      (day(data.lastDay).day === 1 ? '' : '1–') +
                      pretty(data.lastDay)
                    : ' / ' + label(data.previous) + ' — ' + money(data.compare)}
            </small>
            <Plot months={data.months} month={month} select={select} />
          </section>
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
                К поступлениям прибавляем стоимость проведённых и предстоящих занятий этого месяца
                без оплаты. Предполагаем, что уроки состоятся и будут оплачены до конца месяца.
                Старые долги, отмены и прошедшие уроки без отметки в прогноз не входят. Предоплату
                учитываем один раз.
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
        </div>
      )}
    </>
  )
}
export function FinanceDashboard() {
  return <FinanceView Report={Report} />
}
