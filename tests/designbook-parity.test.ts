import { describe, expect, it } from 'vitest'
import { accountsApi } from '../src/designbook/demo/accounts'
import { lessons, ledger } from '../src/designbook/demo/lessons'
import { calendar, connection, invitation, studentsApi } from '../src/designbook/demo/people'
import { student, seed, tutor, todayIn, newProfile, code } from '../src/designbook/demo/store'
import { day, localStart, shift } from '../src/shared/time'
import { answerPages } from '../src/designbook/demo/worksheet'
import type { Models } from '../src/api/client'

const tz = 'UTC',
  today = todayIn(tz),
  date = (n: number) => shift(today, n)
const weekday = day(date(4)).dayOfWeek
const weekly = { days: [weekday], timezone: tz, until: date(25) }
const twice = { ...weekly, days: [weekday, (weekday % 7) + 1].sort() }
function workspace() {
  const db = seed(),
    c = db.cards.find((c) => c.owner === tutor && !c.link)!
  db.cards = [c]
  db.rows = []
  const q = new URLSearchParams()
  const plan = (n: number, weekly?: Models['WeeklyInput']) =>
    lessons(
      db,
      tutor,
      'POST',
      undefined,
      undefined,
      q,
      {
        student_id: c.id,
        starts_at: localStart(date(n), '11:00', tz),
        price: 1200,
        duration: 60,
        weekly,
      },
      tz,
    )
  const act = (id: string, action: string, body = {}) =>
    lessons(db, tutor, 'POST', id, action, q, body, tz)
  const revise = (body: object) =>
    lessons(db, tutor, 'PATCH', db.rows[0]!.id, undefined, q, { scope: 'following', ...body }, tz)
  const status = (action: string, with_schedule = false) =>
    studentsApi(db, tutor, 'POST', c.id, 'status', q, { action, token: db.revision, with_schedule })
  const preview = () =>
    studentsApi(db, tutor, 'GET', c.id, 'preview', q, {}) as Models['StudentChangePreview']
  function connect() {
    const issue = connection(db, c, { action: 'issue', expected_id: null })
    invitation(db, issue.token!, student, true)
  }
  return { db, c, q, plan, act, revise, preview, status, connect }
}
describe('Правила кабинета в автономной сборке', () => {
  it('Убирая день серии, сохраняет предоплату за исходный урок', () => {
    const { plan, act, revise, db } = workspace()
    plan(4, twice)
    const paid = db.rows[1]!
    act(paid.id, 'mark-paid')
    revise({ weekly })
    expect(db.rows.filter((x) => x.paid_on)).toMatchObject([
      { id: paid.id, series_date: date(5), status: 'cancelled', price: 1200 },
    ])
  })
  it('Не возвращает удалённый повтор при добавлении дня недели', () => {
    const { plan, act, revise, db } = workspace()
    plan(4, weekly)
    act(db.rows[1]!.id, 'remove', { action: 'delete', scope: 'one', token: db.revision })
    revise({ weekly: twice })
    expect(db.rows.map((r) => r.series_date)).toEqual([4, 5, 12, 18, 19, 25].map(date))
  })
  it('Смена цены не создаёт замену отменённому занятию', () => {
    const { plan, act, revise, db } = workspace()
    plan(4, weekly)
    act(db.rows[1]!.id, 'cancel')
    revise({ price: 2000 })
    expect(db.rows.filter((r) => r.series_date === date(11))).toMatchObject([
      { status: 'cancelled', price: 1200 },
    ])
    expect(db.rows.filter((r) => r.status === 'planned').map((r) => r.price)).toEqual([
      2000, 2000, 2000,
    ])
  })
  it('После возврата без расписания предоплата остаётся в истории только для чтения', () => {
    const { plan, act, status, db, preview } = workspace()
    plan(2)
    act(db.rows[0]!.id, 'mark-paid')
    status('archive')
    status('restore')
    expect(preview().upcoming).toHaveLength(0)
    status('archive')
    status('restore', true)
    expect(db.rows[0]!.hidden).toBe(true)
    expect(
      ledger(db, tutor, true, new URLSearchParams({ month: today.slice(0, 7) })).items,
    ).toMatchObject([{ read_only: true }])
  })
  it('Сохраняет историю подключения при отключении даже без занятий', () => {
    const { c, db, connect, preview, status } = workspace()
    connect()
    connection(db, c, { action: 'disconnect', expected_id: c.connectionId! })
    expect(preview().can_delete).toBe(false)
    expect(() => status('delete')).toThrow()
  })
  it('Показывает ученику только отмены после подключения', () => {
    const { plan, act, db, connect, q } = workspace()
    plan(1)
    plan(2)
    act(db.rows[0]!.id, 'cancel')
    connect()
    act(db.rows[1]!.id, 'cancel')
    expect(calendar(db, student, q).lessons).toMatchObject([
      { id: db.rows[1]!.id, status: 'cancelled' },
    ])
  })
  it('В предпросмотр архива попадают три ближайших занятия, включая серию', () => {
    const { plan, preview } = workspace()
    plan(4, weekly)
    expect(preview().upcoming.map((r) => r.starts_at.slice(0, 10))).toEqual([4, 11, 18].map(date))
  })
  it('Предупреждает о границе проверки открытой серии', () => {
    const { plan } = workspace()
    plan(4)
    expect(() => plan(4, { ...weekly, until: null })).toThrow(
      expect.objectContaining({
        status: 409,
        conflicts: [expect.objectContaining({ checked_until: date(186) })],
      }),
    )
  })
  it('У нового аккаунта пояс автоматический, у примеров задан явно', () => {
    expect(newProfile('tutor', '').timezone).toBeNull()
    expect(newProfile('student', '').timezone).toBeNull()
    expect(seed().accounts[0]!.profile.timezone).toBe('Europe/Moscow')
  })
  it('Занятая почта проходит до шага подтверждения без второго аккаунта', async () => {
    const db = seed()
    const email = db.accounts[0]!.email,
      password = 'StudyExample-2026!'
    const reg = (await accountsApi(db, '/registrations', 'POST', '', {
      email,
      password,
      password_confirmation: password,
    })) as Models['RegistrationView']
    expect(reg.registration_id).toBeTruthy()
    await expect(
      accountsApi(db, '/registrations/confirm', 'POST', '', {
        registration_id: reg.registration_id,
        code,
      }),
    ).rejects.toMatchObject({ status: 409, code: 'registration_ended' })
    expect(db.accounts.filter((a) => a.email === email)).toHaveLength(1)
  })
  it('Выделяет два листа для сочинения и по одному для других развёрнутых ответов', () => {
    expect(answerPages({})).toBe(0)
    expect(answerPages({ written: 'Решение' })).toBe(1)
    expect(answerPages({ written: 'Изложение' })).toBe(1)
    expect(answerPages({ written: 'Сочинение' })).toBe(2)
  })
})
