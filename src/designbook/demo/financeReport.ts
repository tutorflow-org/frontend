import type { Lesson, Models } from '../../api/client'
import { dateOf, monthStep } from '../../shared/time'
import { ledger } from './lessons'
import { isOutstanding, ownerCards, byTime, type Entry, type Store } from './store'

export function chartMonths(current: string, selected: string) {
  const through = selected < monthStep(current, -5) || selected > current ? selected : current
  return Array.from({ length: 6 }, (_, i) => monthStep(through, i - 5))
}

type Line = Pick<Lesson, 'id' | 'starts_at' | 'student_name' | 'price'>
type Ledger = Models['LedgerView']
type LoadPage = (offset: number) => Promise<Ledger>

// Для сравнения вычитаем из итога только оплаты после выбранного дня.
// Сервер сортирует оплаты по убыванию даты, долги по возрастанию даты занятия.
export function paidAfter(items: Ledger['items'], through: string) {
  return items.reduce(
    (sum, item) => (item.paid_on && item.paid_on > through ? sum + item.price : sum),
    0,
  )
}

export function additionalPayments(page: Ledger, through: string) {
  return page.count > page.items.length && (page.items.at(-1)?.paid_on ?? '') > through
}

// Первую страницу уже получили для списка. Остальные читаем только до границы периода.
export async function ledgerTail(first: Ledger, paid: boolean, boundary: string, load: LoadPage) {
  const size = first.items.length
  if (!size) throw new Error('Пустая первая страница')
  const items: Ledger['items'] = []
  const last = Math.floor((first.count - 1) / size) * size
  for (
    let offset = paid ? size : last;
    offset > 0 && offset <= last;
    offset += paid ? size : -size
  ) {
    const page = await load(offset)
    if (
      page.count !== first.count ||
      page.total !== first.total ||
      page.items.length !== Math.min(size, first.count - offset)
    )
      throw new Error('Список платежей изменился')
    items.push(...page.items)
    if (
      paid
        ? !additionalPayments(page, boundary)
        : Date.parse(page.items[0]!.starts_at) < Date.parse(boundary)
    )
      break
  }
  return items
}

export function monthForecast(
  received: number,
  debts: Line[],
  schedule: Entry[],
  month: string,
  zone: string,
  now: number,
) {
  const inMonth = (r: Line) => dateOf(r.starts_at, zone).slice(0, 7) === month.slice(0, 7)
  const unpaid = debts.filter(inMonth).sort(byTime)
  const upcoming = schedule
    .filter(
      (r) =>
        r.status === 'planned' &&
        !r.student_archived &&
        !r.hidden &&
        !r.paid_on &&
        r.price > 0 &&
        Date.parse(r.ends_at) > now &&
        inMonth(r),
    )
    .sort(byTime)
  const waiting = unpaid.reduce((sum, row) => sum + row.price, 0)
  const planned = upcoming.reduce((sum, row) => sum + row.price, 0)
  return {
    received,
    waiting,
    planned,
    unpaid,
    upcoming,
    expected: waiting + planned,
    forecast: received + waiting + planned,
  }
}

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
  const months = chartMonths(month, selected).map((start) => ({ start, value: total(start) }))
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
  return {
    months,
    month,
    amount,
    compare,
    previous,
    lastDay,
    ...monthForecast(total(month), rows.filter(isOutstanding), rows, month, zone, now),
  }
}
