import { describe, it, expect } from 'vitest'
import type { Lesson, Models } from '../src/api/client'
import { uuid } from '../src/designbook/model'
import { portraits } from '../src/designbook/demo/portraits'
import { snappedMinute } from '../src/designbook/demo/drag'
import {
  lessonSummary,
  practiceHistory,
  studentWork,
  summarize,
} from '../src/designbook/demo/studentReport'
import { makeSheet } from '../src/designbook/study'
import { shift, localStart } from '../src/shared/time'
import { seed, student, tutor, second, todayIn } from '../src/designbook/demo/store'
import { expandCalendar, ledger, lessons } from '../src/designbook/demo/lessons'
import { calendar, invitation, studentsApi, connection } from '../src/designbook/demo/people'

const tz = 'Europe/Moscow'
const q = new URLSearchParams()
const tomorrow = shift(todayIn(tz), 1)
const at = (n: number, time: string) => localStart(shift(tomorrow, n), time, tz)
describe('Автономные кабинеты', () => {
  it('Показывает оценки только владельцу и карточке получателя, включая правки репетитора', () => {
    const sheet = makeSheet(1000, 'Контрольная', [1, 2, 3], [0], '')
    sheet.assignment = {
      owner: tutor,
      card: 'card-a',
      recipient: student,
      name: 'Анна',
      teacher: 'Мария',
    }
    sheet.saved = { 1: ['1'], 2: ['5'] }
    const work = (owner: string, id: string) => studentWork(owner, id, [sheet])
    expect(work(second, 'card-a')).toEqual([])
    expect(work(tutor, 'card-b')).toEqual([])
    expect(work(tutor, 'card-a')[0]?.topics).toEqual([])
    sheet.done = true
    const report = () => summarize(work(tutor, 'card-a').flatMap((w) => w.topics))
    expect(report().sum).toEqual({ right: 1, wrong: 1, skipped: 1 })
    expect(work(tutor, 'card-a')[0]?.mistakes).toMatchObject([
      { number: 2, answer: ['5'], question: { correct: ['3'], topic: 'Уравнения' } },
    ])
    sheet.reviews[2] = [{ points: 1, comment: 'Зачтено' }]
    expect(report().sum).toEqual({ right: 2, wrong: 0, skipped: 1 })
    expect(work(tutor, 'card-a')[0]?.mistakes).toEqual([])
    expect(practiceHistory(tutor, 'card-a')).toEqual([])
  })

  it('Разбирает только неверные ответы, включая повторные вопросы', () => {
    const history = practiceHistory(tutor, uuid(100))
    expect(history.flatMap((w) => w.mistakes)).toHaveLength(11)
    for (const work of history)
      for (const topic of work.topics)
        expect(work.mistakes.filter((m) => m.question.topic === topic.name)).toHaveLength(
          topic.wrong,
        )
    const sheet = makeSheet(2, 'Два вопроса', [1, 1], [0], '')
    sheet.done = true
    sheet.saved = { 1: ['1'], [-2]: ['2'] }
    sheet.reviews[-2] = [{ points: 0, comment: 'Проверь сумму' }]
    const rows = studentWork(tutor, uuid(100), [sheet], '1/4')
    expect(rows.flatMap((w) => w.mistakes)).toMatchObject([
      { number: 2, answer: ['2'], comment: 'Проверь сумму' },
      { number: 1, answer: ['1/4'] },
    ])
  })

  it('Объединяет темы и не считает единственную ошибку устойчивым затруднением', () => {
    const miss = { name: 'Дроби', right: 2, wrong: 1, skipped: 0 }
    expect(summarize([miss]).practice).toEqual([])
    expect(summarize([miss, { ...miss, wrong: 0, skipped: 1 }]).practice).toEqual([
      { name: 'Дроби', right: 4, wrong: 1, skipped: 1 },
    ])
    expect(summarize([{ ...miss, right: 8, wrong: 2 }]).practice).toEqual([])
  })

  it('Считает в карточке только проведённые платные уроки без оплаты', () => {
    const row = seed().rows[0]!
    const conducted = { ...row, status: 'completed' as const, price: 2400, paid_on: null }
    const summary = lessonSummary(
      [
        conducted,
        { ...conducted, price: 0 },
        { ...conducted, paid_on: tomorrow },
        { ...conducted, status: 'cancelled' },
        { ...conducted, status: 'planned' },
      ],
      Date.now(),
    )
    expect(summary.conducted).toHaveLength(3)
    expect(summary.unmarked).toHaveLength(1)
    expect(summary.due).toHaveLength(1)
    expect(summary.debt).toBe(2400)
  })

  it('Различает тёзок и показывает один выбранный аватар у обоих репетиторов', () => {
    const db = seed()
    const user = db.accounts.find((a) => a.profile.id === student)!
    const linked = db.cards.filter((card) => card.link === student)
    const other = db.cards.find((card) => !card.link)!
    other.name = linked[0]!.name
    const ownPicture = portraits(db).get(other.id)
    user.portrait = 3
    expect(linked.map((card) => portraits(db).get(card.id))).toEqual([3, 3])
    user.portrait = null
    expect(linked.map((card) => portraits(db).get(card.id))).toEqual([undefined, undefined])
    expect(portraits(db).get(other.id)).toBe(ownPicture)
  })
  it('Ограничивает перенос видимым днём, сохраняет минуты по горизонтали и округляет до четверти часа по вертикали', () => {
    expect(snappedMinute(610, 3)).toBe(610)
    expect(snappedMinute(600, 58)).toBe(660)
    expect(snappedMinute(600, -17)).toBe(585)
    expect(snappedMinute(5, -58)).toBe(0)
    expect(snappedMinute(1420, 58)).toBe(1425)
  })
  it('Считает неоплаченные занятия одного ученика отдельно, исключает бесплатные, отменённые, запланированные и оплаченные', () => {
    const db = seed()
    const first = db.rows[0]!
    db.rows = [
      { ...first, id: '1', status: 'completed', price: 1200, paid_on: null },
      { ...first, id: '2', status: 'completed', price: 1500, paid_on: null },
      { ...first, id: '3', status: 'completed', price: 0, paid_on: null },
      { ...first, id: '4', status: 'completed', price: 1600, paid_on: todayIn(tz) },
      { ...first, id: '5', status: 'planned', price: 1300, paid_on: null },
      { ...first, id: '6', status: 'cancelled', price: 1200, paid_on: null },
    ]
    expect(ledger(db, tutor, false, q)).toMatchObject({ count: 2, total: 2700 })
  })
  it('При переносе одного повтора сохраняет цену, оплату и даты остальных занятий', () => {
    const db = seed()
    const [one, next] = db.rows.filter((row) => row.series_id)
    const later = next!.starts_at
    const price = one!.price
    lessons(db, tutor, 'POST', one!.id, 'mark-paid', q, {}, tz)
    const paid = one!.paid_on
    lessons(
      db,
      tutor,
      'PATCH',
      one!.id,
      undefined,
      q,
      { scope: 'one', starts_at: at(2, '07:00'), confirmed_overlaps: [] },
      tz,
    )
    expect(one).toMatchObject({
      is_exception: true,
      starts_at: at(2, '07:00'),
      price,
      paid_on: paid,
    })
    expect(next!.starts_at).toBe(later)
  })

  it('Фильтрует доступ и пересечения в календаре ученика, в том числе после отключения', () => {
    const db = seed(),
      c = db.cards.find((c) => c.owner === tutor && c.link === student)!
    const plan = calendar(db, student, q)
    expect(plan.tutors).toHaveLength(2)
    expect(plan.lessons.filter((r) => r.overlaps)).toHaveLength(2)
    for (const x of plan.lessons) {
      expect(x).not.toHaveProperty('price')
      expect(x).not.toHaveProperty('student_name')
    }
    connection(db, c, { action: 'disconnect', expected_id: c.connectionId! })
    const next = calendar(db, student, q)
    expect(next.tutors.map((t) => t.id)).toEqual([second])
    expect(next.lessons.some((r) => r.overlaps || r.tutor_id === tutor)).toBe(false)
  })
  it('Заменяет приглашение, проверяет срок, повторное принятие и отзыв', () => {
    const db = seed(),
      c = db.cards.find((c) => c.owner === tutor && !c.link)!
    const first = connection(db, c, { action: 'issue', expected_id: null })
    const next = connection(db, c, { action: 'issue', expected_id: first.id })
    expect(() => invitation(db, first.token!)).toThrow()
    expect(() => invitation(db, next.token!, student, true)).toThrow()
    c.expires = new Date(0).toISOString()
    expect(() => invitation(db, next.token!)).toThrow()
    connection(db, c, { action: 'revoke', expected_id: next.id })
    expect(connection(db, c).state).toBe('none')
  })
  it('Требует подтверждения конфликта и запрещает доступ к карточке другого репетитора', () => {
    const db = seed(),
      c = db.cards[0]!
    const input = { student_id: c.id, starts_at: at(0, '10:10'), duration: 45, price: 2000 }
    const add = (confirmed_overlaps: Models['Confirmation'][]) =>
      lessons(
        db,
        tutor,
        'POST',
        undefined,
        undefined,
        q,
        { ...input, confirmed_overlaps },
        tz,
      ) as Lesson
    expect(() => add([])).toThrow()
    const r = add(db.rows)
    expect(() => lessons(db, second, 'GET', r.id, undefined, q, null, tz)).toThrow()
    expect(() => studentsApi(db, second, 'GET', c.id, undefined, q, null)).toThrow()
  })
  it('Продолжает серию без конца при просмотре дальних дат, не возвращая удалённые занятия', () => {
    const db = seed(),
      c = db.cards[0]!
    const r = lessons(
      db,
      tutor,
      'POST',
      undefined,
      undefined,
      q,
      {
        student_id: c.id,
        starts_at: at(0, '07:00'),
        duration: 45,
        price: 1500,
        weekly: { timezone: tz },
      },
      tz,
    ) as Lesson
    expect(expandCalendar(db, at(365, '06:00'))).toBe(true)
    const last = db.rows.filter((row) => row.series_id === r.series_id).at(-1)!
    expect(Date.parse(last.starts_at)).toBeGreaterThan(Date.parse(at(350, '03:00')))
    lessons(
      db,
      tutor,
      'POST',
      last.id,
      'remove',
      q,
      { scope: 'one', action: 'delete', token: db.revision },
      tz,
    )
    expandCalendar(db, at(387, '06:00'))
    expect(db.rows.some((x) => x.starts_at === last.starts_at && x.series_id === r.series_id)).toBe(
      false,
    )
  })
  it('При завершении повторов сохраняет оплаченный урок в истории, исключает его из задолженности', () => {
    const db = seed(),
      r = db.rows.find((x) => x.series_id)!
    lessons(db, tutor, 'POST', r.id, 'mark-paid', q, {}, tz)
    const report = () =>
      ledger(db, tutor, true, new URLSearchParams({ month: todayIn(tz).slice(0, 7) }))
    const before = report()
    lessons(
      db,
      tutor,
      'POST',
      r.id,
      'remove',
      q,
      { scope: 'following', action: 'finish', token: db.revision },
      tz,
    )
    expect(report().total).toBe(before.total)
    expect(r.status).toBe('cancelled')
    expect(ledger(db, tutor, false, q).items.some((x) => x.lesson_id === r.id)).toBe(false)
  })
})
