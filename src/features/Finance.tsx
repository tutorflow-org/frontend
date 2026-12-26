import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, ChevronLeft } from 'lucide-react'
import { Avatar, Empty, Heading } from '../ui/primitives'
import { useWorkspace } from '../shared/workspace'
import { cap, dateOf, money, monthStep, pretty } from '../shared/time'

export function Finance() {
  const { api, profile, zone, open, today } = useWorkspace()
  const [month, selectMonth] = useState(today.slice(0, 7) + '-01')
  const [paid, select] = useState(true)
  const [offset, setOffset] = useState(0)
  const income = useQuery({
    queryKey: ['workspace', 'paid', profile.id, month, zone, paid ? offset : 0],
    queryFn: ({ signal }) => api.ledger(true, month.slice(0, 7), zone, paid ? offset : 0, signal),
  })
  const due = useQuery({
    queryKey: ['workspace', 'due', profile.id, paid ? 0 : offset],
    queryFn: ({ signal }) => api.ledger(false, '', zone, paid ? 0 : offset, signal),
  })
  const active = paid ? income : due
  const data = active.data
  if (data && offset > 0 && offset >= data.count) {
    setOffset(Math.max(0, Math.floor((data.count - 1) / 50) * 50))
  }
  function changeMonth(n: number) {
    selectMonth(monthStep(month, n))
    setOffset(0)
  }
  return (
    <>
      <Heading title="Финансы" />
      <div className="totals">
        {[income, due].map((x, i) => (
          <button
            key={i}
            className="card"
            aria-pressed={paid === (i === 0)}
            onClick={() => {
              select(i === 0)
              setOffset(0)
            }}
          >
            <span>{i === 0 ? 'Оплачено' : 'Ожидает оплаты'}</span>
            <strong>{x.data ? money(x.data.total) : '—'}</strong>
            <small>
              {i === 0 ? cap(pretty(month, { month: 'long', year: 'numeric' })) : 'За всё время'}
            </small>
          </button>
        ))}
      </div>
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
            {data.items.map((item) => (
              <button
                key={item.lesson_id}
                className="row ledger-row"
                disabled={item.read_only}
                onClick={() => open('lesson', { id: item.lesson_id })}
              >
                <Avatar name={item.student_name} />
                <span className="row-label">
                  <strong>{item.student_name}</strong>
                  <small>
                    {item.paid_on ? pretty(item.paid_on) + ' · ' : ''}Занятие{' '}
                    {pretty(dateOf(item.starts_at, zone))}
                    {item.read_only && ' · Скрыто при архивировании'}
                  </small>
                </span>
                <strong>{money(item.price)}</strong>
                {!item.read_only && <ChevronRight size={17} className="arrow" />}
              </button>
            ))}
            {data.count > 50 && (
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
