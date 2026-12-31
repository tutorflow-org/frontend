import { useState, useRef, type ComponentType } from 'react'
import { useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import type { Models } from '../api/client'
import { ChevronRight, ChevronLeft, ChevronUp, ChevronDown } from 'lucide-react'
import { Avatar, Empty, Heading } from '../ui/primitives'
import { useWorkspace } from '../shared/workspace'
import { cap, dateOf, money, monthStep, pretty } from '../shared/time'
import { shortDate } from './schedule/weekly'

export function useOutstanding(offset = 0) {
  const { api, profile, zone } = useWorkspace()
  return useQuery({
    queryKey: ['workspace', 'due', profile.id, offset],
    queryFn: ({ signal }) => api.ledger(false, '', zone, offset, signal),
  })
}

export type FinanceReportProps = {
  month: string
  paid: boolean
  income?: number
  outstanding?: number
  select: (month: string | null) => void
}
export function Finance() {
  return <FinanceView />
}
export function FinanceView({ Report }: { Report?: ComponentType<FinanceReportProps> }) {
  const { api, profile, zone, today } = useWorkspace()
  const [month, selectMonth] = useState(today.slice(0, 7) + '-01')
  const [params, change] = useSearchParams()
  const paid = params.get('tab') !== 'due'
  const [offset, setOffset] = useState(0)
  const income = useQuery({
    queryKey: ['workspace', 'paid', profile.id, month, zone, 0],
    queryFn: ({ signal }) => api.ledger(true, month.slice(0, 7), zone, 0, signal),
  })
  const due = useOutstanding(paid ? 0 : offset)
  const active = paid ? income : due
  const data = active.data
  if (!paid && data && offset > 0 && offset >= data.count) {
    setOffset(Math.max(0, Math.floor((data.count - 1) / 50) * 50))
  }
  function changeMonth(n: number) {
    selectMonth(monthStep(month, n))
    setOffset(0)
  }
  function choose(date: string | null) {
    if (date) selectMonth(date)
    change(date ? {} : { tab: 'due' }, { replace: true, preventScrollReset: true })
    setOffset(0)
  }
  return (
    <>
      <Heading title="Финансы" />
      {Report ? (
        <Report
          month={month}
          paid={paid}
          select={choose}
          income={income.data?.total}
          outstanding={due.data?.total}
        />
      ) : (
        <div className="totals">
          {[income, due].map((x, i) => (
            <button
              key={i}
              className="card"
              aria-pressed={paid === (i === 0)}
              onClick={() => choose(i === 0 ? month : null)}
            >
              <span>{i === 0 ? 'Оплачено' : 'Ожидает оплаты'}</span>
              <strong>{x.data ? money(x.data.total) : '—'}</strong>
              <small>
                {i === 0 ? cap(pretty(month, { month: 'long', year: 'numeric' })) : 'За всё время'}
              </small>
            </button>
          ))}
        </div>
      )}
      <section className="card ledger" data-ui="finance-list">
        <div className="section-title">
          <h2>{paid ? 'Оплачено' : 'Ожидает оплаты'}</h2>
          {paid && (
            <div className="pager">
              <button
                className="icon-btn"
                aria-label="Предыдущий месяц"
                onClick={() => changeMonth(-1)}
              >
                <ChevronLeft />
              </button>
              <strong>
                {cap(pretty(month, { month: 'long', year: 'numeric' })).replace(' г.', '')}
              </strong>
              <button
                className="icon-btn"
                aria-label="Следующий месяц"
                onClick={() => changeMonth(1)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </div>
        {active.isError ? (
          <Empty
            title="Не удалось загрузить список"
            action={
              <button className="btn" onClick={() => void active.refetch()}>
                Повторить
              </button>
            }
          />
        ) : !data ? (
          <p>Загружаем…</p>
        ) : data.count ? (
          <>
            {paid ? (
              <PaidList key={profile.id + month} data={data} month={month} />
            ) : (
              <LedgerRows items={data.items} />
            )}
            {!paid && data.count > 50 && (
              <div className="actions">
                <button className="btn" disabled={!offset} onClick={() => setOffset(offset - 50)}>
                  Назад
                </button>
                <button
                  className="btn"
                  disabled={offset + 50 >= data.count}
                  onClick={() => setOffset(offset + 50)}
                >
                  Далее
                </button>
              </div>
            )}
          </>
        ) : (
          <Empty title={paid ? 'В этом месяце оплат нет' : 'Все проведённые занятия оплачены'} />
        )}
      </section>
    </>
  )
}

function LedgerRows({ items }: { items: Models['LedgerItem'][] }) {
  const { zone, open } = useWorkspace()
  return items.map((item) => (
    <button
      key={item.lesson_id}
      className="row ledger-row"
      data-entity={item.lesson_id}
      disabled={item.read_only}
      onClick={() => open('lesson', { id: item.lesson_id })}
    >
      <Avatar personId={item.student_id} name={item.student_name} />
      <span className="row-label">
        <strong>{item.student_name}</strong>
        <small>
          {item.paid_on ? 'Оплата ' + shortDate(item.paid_on) + ', занятие ' : 'Занятие '}
          {shortDate(dateOf(item.starts_at, zone))}
          {item.read_only && ', скрыто при архивировании'}
        </small>
      </span>
      <strong>{money(item.price)}</strong>
      {!item.read_only && <ChevronRight size={17} className="arrow" />}
    </button>
  ))
}

const previewSize = 7
function PaidList({ data, month }: { data: Models['LedgerView']; month: string }) {
  const { api, profile, zone } = useWorkspace()
  const [expanded, setExpanded] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const first = data.items.length
  const more = useQuery({
    queryKey: ['workspace', 'paid', profile.id, month, zone, 'remaining', first, data.count],
    enabled: expanded && first < data.count,
    queryFn: async ({ signal }) => {
      const items: Models['LedgerItem'][] = []
      while (first + items.length < data.count) {
        const page = await api.ledger(true, month.slice(0, 7), zone, first + items.length, signal)
        if (!page.items.length) break
        items.push(...page.items)
      }
      return items
    },
  })
  const items = expanded ? [...data.items, ...(more.data ?? [])] : data.items.slice(0, previewSize)
  return (
    <>
      <div ref={list} id="paid-rows">
        <LedgerRows items={items} />
      </div>
      {expanded && more.isLoading && <p role="status">Загружаем остальные оплаты…</p>}
      {expanded && more.isError && (
        <Empty
          title="Не удалось загрузить остальные оплаты"
          action={
            <button className="btn" onClick={() => void more.refetch()}>
              Повторить
            </button>
          }
        />
      )}
      {data.count > previewSize && (
        <div className="ledger-expand">
          <span>
            {items.length} из {data.count}
          </span>
          <button
            type="button"
            className="link"
            aria-expanded={expanded}
            aria-controls="paid-rows"
            data-ui="paid-toggle"
            onClick={() => {
              if (expanded) list.current?.closest('section')?.scrollIntoView({ block: 'start' })
              setExpanded(!expanded)
            }}
          >
            {expanded ? (
              <>
                Свернуть <ChevronUp size={18} />
              </>
            ) : (
              <>
                Показать всё <ChevronDown size={18} />
              </>
            )}
          </button>
        </div>
      )}
    </>
  )
}
