import { dateOf, monthStep } from '../../shared/time'
import { ledger } from './lessons'
import { isOutstanding, ownerCards, byTime, type Store } from './store'

export function financeReport(
  db: Store,
  owner: string,
  zone: string,
  today: string,
  now: number,
  selected: string,
) {
  const month = today.slice(0, 7) + '-01'
  const ids = new Set(ownerCards(db, owner).map((c) => c.id))
  const rows = db.rows.filter((row) => ids.has(row.student_id))
  const total = (date: string) =>
    ledger(db, owner, true, new URLSearchParams({ month: date.slice(0, 7) })).total
  const through = selected < monthStep(month, -5) || selected > month ? selected : month
  const months = Array.from({ length: 6 }, (_, i) => {
    const start = monthStep(through, i - 5)
    return { start, value: total(start) }
  })
  const previous = monthStep(selected, -1)
  const lastDay = monthStep(today, -1)
  const compare =
    selected === month
      ? rows.reduce(
          (sum, row) =>
            row.paid_on && row.paid_on >= previous && row.paid_on <= lastDay
              ? sum + row.price
              : sum,
          0,
        )
      : total(previous)
  const amount = total(selected)
  const received = total(month)
  const local = rows
    .filter(
      (r) =>
        !r.paid_on &&
        !r.hidden &&
        r.price > 0 &&
        dateOf(r.starts_at, zone).slice(0, 7) === month.slice(0, 7),
    )
    .sort(byTime)
  const unpaid = local.filter(isOutstanding)
  const upcoming = local.filter(
    (r) => !r.student_archived && r.status === 'planned' && Date.parse(r.ends_at) > now,
  )
  const waiting = unpaid.reduce((sum, row) => sum + row.price, 0)
  const planned = upcoming.reduce((sum, row) => sum + row.price, 0)
  return {
    months,
    month,
    amount,
    compare,
    previous,
    lastDay,
    received,
    waiting,
    planned,
    unpaid,
    upcoming,
    expected: waiting + planned,
    forecast: received + waiting + planned,
  }
}
