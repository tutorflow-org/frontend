import { variants, variantTasks } from '../src/designbook/demo/variants'
import { awaitingReview, decimalAnswer } from '../src/designbook/study'
import { describe, expect, it } from 'vitest'
import { makeSheet, autoPoints, score, sheetQuestion, closeExpired } from '../src/designbook/study'
import { samples, starterWorks } from '../src/designbook/demo/exam'
import { printText } from '../src/designbook/demo/worksheet'
import { studentWork } from '../src/designbook/demo/studentReport'
import { financeReport } from '../src/designbook/demo/financeReport'
import { seed, tutor, student, second, type Entry } from '../src/designbook/demo/store'

describe('Выдача и проверка', () => {
  const assignment = { owner: tutor, card: 'sample', name: 'А', teacher: 'Б', recipient: student }
  it('В вариантах есть все номера, а у развёрнутых решений нет автоматической оценки', () => {
    expect(variants.map((v) => v.tasks.length)).toEqual([19, 21, 27, 25, 13])
    expect(new Set([...variantTasks, ...samples].map((q) => q.id)).size).toBe(samples.length + 105)
    for (const q of variantTasks) {
      const test = { ...makeSheet(7, '', [q.id], [0], ''), done: true, assignment }
      test.saved[q.id] = q.correct
      expect(autoPoints(test, q.id)).toBe(q.written ? 0 : 1)
      if (q.written) {
        expect(awaitingReview(test)).toEqual([q.id])
        expect(studentWork(tutor, 'sample', [test])[0]?.mistakes).toEqual([])
        test.reviews[q.id] = [{ points: 0, comment: 'Не хватает пояснений' }]
        expect(awaitingReview(test)).toEqual([])
        expect(studentWork(tutor, 'sample', [test])[0]?.mistakes).toHaveLength(1)
      }
    }
  })
  it('В выборе важен набор цифр, а в соответствии важен ещё и порядок', () => {
    const test = makeSheet(7, '', [5404, 5408], [0], '')
    test.saved = { 5404: ['531'], 5408: ['31524'] }
    expect(autoPoints(test, 5404)).toBe(1)
    expect(autoPoints(test, 5408)).toBe(0)
    test.saved[5408] = ['0' + sheetQuestion(test, 5408).correct[0]]
    expect(autoPoints(test, 5408)).toBe(0)
  })
  it('Дроби и отрицательные ответы сравниваются без округления и с разными знаками минуса', () => {
    const test = makeSheet(7, '', [5112, 5104], [0], '')
    for (const sign of ['-', '−', '–', '—', '‑', '﹣', '－']) {
      test.saved[5112] = [sign + '008.00']
      expect(autoPoints(test, 5112)).toBe(1)
    }
    for (const value of ['0,25', '.25', ',250', '+000.2500']) {
      test.saved[5104] = [value]
      expect(autoPoints(test, 5104)).toBe(1)
    }
    test.saved[5104] = ['0.250000000000000001']
    expect(autoPoints(test, 5104)).toBe(0)
    expect(decimalAnswer('−0,00')).toBe('0')
    for (const invalid of ['', '-', '0,', '--3', '2−1', '1,2.3', '1e6'])
      expect(decimalAnswer(invalid)).toBeNull()
  })
  it('У каждого примера есть проверяемый ответ и представление для печати', () => {
    expect(new Set(samples.map((q) => q.id)).size).toBe(samples.length)
    for (const q of samples) {
      expect(printText(q.stem)).not.toMatch(/[\\$}{]/)
      if (q.options) expect(q.options).toContain(q.correct[0])
      const test = makeSheet(1, '', [q.id], [0], '')
      test.saved[q.id] = q.correct
      expect(autoPoints(test, q.id)).toBe(1)
    }
    for (const work of starterWorks)
      expect(work.items.every((id) => samples.some((q) => q.id === id))).toBe(true)
  })
  it('Снимок не меняется вместе с черновиком. Повторы и разные выдачи независимы', () => {
    const items = [2101, 2101]
    const first = makeSheet(1, '', items, [0], '')
    const second = makeSheet(2, '', items, [0], '')
    items.splice(1)
    const copy = first.items[1]!
    expect(copy).not.toBe(2101)
    expect(sheetQuestion(first, copy).id).toBe(2101)
    first.saved[2101] = ['0.40']
    first.saved[copy] = ['0,5']
    expect(score(first)).toBe(1)
    expect(score(second)).toBe(0)
    first.reviews[copy] = [{ points: 1, comment: 'Зачтено' }]
    expect(score(first)).toBe(2)
  })
  it('В срок закрывается только начатая попытка с сохранёнными ответами', () => {
    const test = {
      ...makeSheet(10, '', [1061, 1062], [0], '2026-02-28'),
      assignment,
      started: true,
      saved: { 1061: ['7'] },
    }
    const list = [test, { ...test, id: 11, started: false }, { ...test, id: 12, due: '' }]
    expect(closeExpired(list, '2026-02-28')).toBe(list)
    const closed = closeExpired(list, '2026-03-01')
    expect(closed.map((s) => s.done)).toEqual([true, false, false])
    expect(score(closed[0]!)).toBe(1)
    expect(closeExpired(closed, '2026-03-01')).toBe(closed)
  })
  it('Лист PDF и тренажёр не добавляют ошибки к тестам', () => {
    const test = { ...makeSheet(1, '', [1061, 1062], [0], ''), assignment, done: true }
    const work = studentWork(tutor, assignment.card, [
      { ...test, format: 'paper' },
      { ...test, format: 'practice', id: 2 },
    ])
    expect(work.map((w) => w.status)).toEqual(['pending', 'done'])
    expect(work.flatMap((w) => w.topics)).toEqual([])
  })
})

describe('Финансовая сводка', () => {
  const today = '2026-03-10'
  const now = Date.parse(today + 'T12:00Z')
  const db = seed()
  const base = db.rows[0]!
  const row = (id: number, values: Partial<Entry> = {}): Entry => ({
    ...base,
    id: String(id),
    price: 1000,
    paid_on: null,
    status: 'completed',
    starts_at: '2026-03-07T10:00Z',
    ends_at: '2026-03-07T11:00Z',
    ...values,
  })
  const scheduled = {
    status: 'planned' as const,
    starts_at: '2026-03-15T10:00Z',
    ends_at: '2026-03-15T11:00Z',
  }
  const report = (rows: Entry[], selected = '2026-03-01') =>
    financeReport({ ...db, rows }, tutor, 'Europe/Moscow', today, now, selected)
  it('Предоплата учитывается один раз, старые долги, отмены и чужие уроки не добавляются к прогнозу', () => {
    const later = row(1, scheduled)
    const rows = [
      later,
      row(2),
      row(3, { ...scheduled, paid_on: today }),
      row(4, { ...scheduled, paid_on: '2026-02-10' }),
      row(5, { status: 'cancelled' }),
      row(6, { hidden: true }),
      row(7, { price: 0 }),
      row(8, { status: 'planned' }),
      row(9, { starts_at: '2026-02-28T15:00Z' }),
      row(10, { ...scheduled, student_archived: true }),
      row(11, { student_id: db.cards.find((c) => c.owner === second)!.id, paid_on: today }),
      row(12, { ...scheduled, starts_at: '2026-03-31T21:00Z', ends_at: '2026-03-31T22:00Z' }),
    ]
    expect(report(rows)).toMatchObject({
      received: 1000,
      waiting: 1000,
      planned: 1000,
      expected: 2000,
      forecast: 3000,
    })
    later.paid_on = today
    expect(report(rows)).toMatchObject({
      received: 2000,
      waiting: 1000,
      planned: 0,
      expected: 1000,
      forecast: 3000,
    })
  })
  it('При смене месяца график следует дате получения денег, прогноз остаётся текущим', () => {
    const rows = [
      row(1, { paid_on: '2026-02-05', hidden: true }),
      row(2, { paid_on: '2026-02-12' }),
      row(3, { status: 'cancelled', paid_on: today }),
      row(4, { paid_on: '2026-01-21' }),
    ]
    const current = report(rows)
    expect(current.months).toHaveLength(6)
    expect(current).toMatchObject({ amount: 1000, compare: 1000, forecast: 1000 })
    expect(report(rows, '2026-02-01')).toMatchObject({
      amount: 2000,
      compare: 1000,
      forecast: 1000,
    })
    expect(report([])).toMatchObject({ amount: 0, compare: 0, forecast: 0 })
  })
})
