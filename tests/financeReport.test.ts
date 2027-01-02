import { describe, expect, it, vi } from 'vitest'
import type { Models } from '../src/api/client'
import {
  additionalPayments,
  ledgerTail,
  monthForecast,
  paidAfter,
} from '../src/designbook/demo/financeReport'

function ledger(dates: string[], paid: boolean) {
  const items = dates.map((date, index) => ({
    student_name: 'Лев Тестов',
    student_id: 'test',
    lesson_id: String(index),
    starts_at: paid ? date + 'T09:00:00Z' : date,
    price: 1000,
    paid_on: paid ? date : null,
    read_only: false,
  }))
  const page = (offset: number): Models['LedgerView'] => ({
    count: items.length,
    total: items.length * 1000,
    items: items.slice(offset, offset + 50),
  })
  return { first: page(0), load: vi.fn(async (offset: number) => page(offset)) }
}

describe('Финансы за часть месяца', () => {
  it('оставляет оплаты в день сравнения и не загружает более ранние страницы', async () => {
    const through = '2026-02-10'
    const { first, load } = ledger(
      [...Array(52).fill('2026-02-26'), ...Array(70).fill(through)],
      true,
    )
    expect(additionalPayments(first, through)).toBe(true)
    const tail = await ledgerTail(first, true, through, load)
    expect(first.total - paidAfter(first.items, through) - paidAfter(tail, through)).toBe(70000)
    expect(load.mock.calls).toEqual([[50]])
    expect(additionalPayments(first, '2026-02-26')).toBe(false)
  })

  it('читает долги с конца и учитывает границу месяца в часовом поясе репетитора', async () => {
    const start = '2026-02-28T21:00:00Z'
    const { first, load } = ledger(
      [...Array(130).fill('2026-02-28T20:59:00Z'), ...Array(30).fill(start)],
      false,
    )
    const tail = await ledgerTail(first, false, start, load)
    expect(load.mock.calls).toEqual([[150], [100]])
    const debts = [...first.items, ...tail].map((item) => ({ ...item, id: item.lesson_id }))
    const report = monthForecast(2000, debts, [], '2026-03-01', 'Europe/Moscow', Date.parse(start))
    expect(report.unpaid).toHaveLength(30)
    expect(report.forecast).toBe(32000)
  })

  it('не смешивает страницы с разными итогами после изменения оплаты', async () => {
    const { first, load } = ledger(Array(60).fill('2026-02-24'), true)
    first.total += 1000
    await expect(ledgerTail(first, true, '2026-02-10', load)).rejects.toThrow('изменился')
  })
})
