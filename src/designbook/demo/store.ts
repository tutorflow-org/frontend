import { Failure, type Lesson, type Models, type Profile } from '../../api/client'
import { dateOf, localStart, shift, monthStep } from '../../shared/time'
import { students, tutors, uuid, zone } from '../model'

export const uid = () => crypto.randomUUID()
export const showcase =
  typeof document !== 'undefined' && document.documentElement.hasAttribute('data-showcase')
export const key = 'fenloop:workshop:2'
export function connectionState(card: Card) {
  if (card.link) return 'connected'
  if (!card.token) return 'none'
  return Date.parse(card.expires!) <= Date.now() ? 'expired' : 'pending'
}
export const tutor = uuid(1),
  student = uuid(2),
  second = uuid(3)
export const samplePassword = 'Fenloop2026!'
export const code = '246810'
export const newProfile = (role: Profile['role'], name: string, id: string = uid()): Profile => ({
  role,
  id,
  name: name || null,
  display_name: name || (role === 'student' ? 'Ученик' : 'Репетитор'),
  timezone: null,
  has_photo: false,
})
export type Account = {
  profile: Profile
  email: string
  verifier?: string
  portrait?: number | null
}
export type Card = Models['StudentView'] & {
  owner: string
  guardian?: string
  link?: string
  linkedAt?: string
  wasConnected?: boolean
  token?: string
  expires?: string
  connectionId?: string
}
export type Entry = Lesson & {
  topic?: string
  hidden?: boolean
  hiddenAt?: string
  excludedFromCalendar?: boolean
  seriesTopic?: string
}
export const isOutstanding = (r: Entry) =>
  !r.hidden && r.status === 'completed' && r.price > 0 && !r.paid_on
export type Store = {
  sampleHistory?: boolean
  seriesThrough?: Record<string, string>
  excluded?: Record<string, string[]>
  accounts: Account[]
  cards: Card[]
  rows: Entry[]
  receipts: Record<string, { action: string; result_id: string; result: unknown; owner: string }>
  selected: Record<Profile['role'], string>
  revision: string
}
export function fail(message: string, error = 'invalid', status = 422): never {
  throw new Failure(status, error, message)
}
export function need<T>(x: T | undefined | null): T {
  if (x == null) fail('Запись больше недоступна.', 'not_found', 404)
  return x
}
export const todayIn = (tz: string) => dateOf(new Date().toISOString(), tz)
export const endAt = (start: string, duration: number) =>
  new Date(Date.parse(start) + duration * 60000).toISOString()
export function makeRow(card: Card, starts_at: string, duration: number, price: number): Entry {
  return {
    id: uid(),
    student_id: card.id,
    student_name: card.name,
    starts_at,
    ends_at: endAt(starts_at, duration),
    price,
    status: 'planned',
    paid_on: null,
    payment_version: null,
    requires_mark: false,
    series_id: null,
    series_index: null,
    series_timezone: null,
    series_date: null,
    series_days: null,
    series_until: null,
    series_start_time: null,
    series_duration: null,
    series_price: null,
    is_exception: false,
    student_archived: false,
    version: uid(),
  }
}
export const byTime = (a: { starts_at: string }, b: { starts_at: string }) =>
  Date.parse(a.starts_at) - Date.parse(b.starts_at)
export const overlaps = (
  a: Pick<Lesson, 'starts_at' | 'ends_at'>,
  b: Pick<Lesson, 'starts_at' | 'ends_at'>,
) =>
  Date.parse(a.starts_at) < Date.parse(b.ends_at) && Date.parse(a.ends_at) > Date.parse(b.starts_at)

export function seed(): Store {
  const today = todayIn(zone)
  const accounts: Account[] = [
    { profile: newProfile('tutor', tutors[0]!, tutor), email: 'maria@example.test' },
    { profile: newProfile('student', students[0]!, student), email: 'anna@example.test' },
    { profile: newProfile('tutor', tutors[1]!, second), email: 'ilya@example.test' },
  ]
  // The existing sample timetable was prepared in Moscow time.
  for (const a of accounts) a.profile.timezone = zone
  const cards: Card[] = [...students, students[0]!].map((name, i) => {
    const linked = i === 8 || i === 0
    return {
      id: uuid(100 + i),
      name,
      owner: i === 8 ? second : tutor,
      price: [1500, 1200, 1800, 1800, 1500, 1500, 1200, 1500, 1600][i]!,
      duration: [60, 45, 60, 90, 60, 60, 45, 60, 60][i]!,
      contacts: i === 0 ? 'anna@example.test' : null,
      notes: i === 0 ? 'Оставить в конце урока пять минут на вопросы.' : null,
      archived_at: null,
      ...(linked
        ? {
            link: student,
            connectionId: uid(),
            linkedAt: localStart(shift(today, -30), '10:00', zone),
          }
        : {}),
    }
  })
  const rows: Entry[] = []
  function slot(d: number, i: number, time: string, paid = false, unmarked = false) {
    const c = cards[i]!,
      date = shift(today, d)
    const r = makeRow(c, localStart(date, time, zone), c.duration!, c.price!)
    if (Date.parse(r.ends_at) <= Date.now() && !unmarked) r.status = 'completed'
    if (paid || (r.status === 'completed' && d === 0)) {
      r.paid_on = d > 0 ? today : date
      r.payment_version = uid()
    }
    rows.push(r)
    return r
  }
  for (let d = -7; d < 0; d++) {
    for (let n = 0; n < [2, 4, 3, 5, 3, 2, 1][d + 7]!; n++) {
      slot(
        d,
        (d + 7 + n) % 8,
        ['10:00', '12:00', '14:00', '16:00', '18:00'][n]!,
        !(d === -2 && n === 0),
        d === -1 && n === 0,
      )
    }
  }
  slot(0, 0, '11:00')
  slot(0, 1, '13:30')
  slot(0, 2, '15:00')
  slot(0, 3, '17:30')
  slot(0, 4, '20:00')
  slot(1, 5, '10:00')
  slot(1, 0, '13:00', true)
  slot(1, 6, '16:00')
  slot(0, 8, '16:30')
  slot(1, 8, '13:30')
  slot(3, 8, '15:00')
  for (let n = 0; n < 7; n++)
    slot(2, n, ['09:00', '10:15', '11:30', '13:00', '15:00', '16:30', '18:00'][n]!)
  slot(3, 2, '12:00')
  slot(3, 0, '14:00')
  slot(4, 4, '15:30')
  slot(4, 1, '17:30')
  slot(5, 2, '11:30')
  const series = uid()
  for (let n = 0; n < 6; n++) {
    const d = shift(today, 3 + 7 * n)
    Object.assign(slot(3 + 7 * n, 3, '17:30'), {
      series_id: series,
      series_index: n,
      series_timezone: zone,
      series_date: d,
      series_days: [new Date(d).getUTCDay() || 7],
      series_until: shift(today, 38),
      series_start_time: '17:30',
      series_duration: 90,
      series_price: 1800,
    })
  }
  const db = { accounts, cards, rows, selected: { tutor, student }, revision: uid(), receipts: {} }
  seedPayments(db, today)
  return db
}

// Extend only the original fictional tutor's history, once, including existing demo sessions.
function seedPayments(db: Store, today: string) {
  db.sampleHistory = true
  const cards = db.cards.filter(
    (card) =>
      card.owner === tutor &&
      !card.archived_at &&
      students.some((_, i) => card.id === uuid(100 + i)),
  )
  if (!cards.length) return
  const cutoff = shift(today, -8)
  for (const [index, count] of [16, 21, 15, 19, 12, 17].entries()) {
    const start = monthStep(today.slice(0, 7) + '-01', -1 - index)
    for (let i = 0; i < count; i++) {
      const paid = shift(start, Math.floor((i * 27) / count))
      if (paid >= cutoff) continue
      const card = cards[(index + i) % cards.length]!
      const row = makeRow(card, localStart(paid, '15:30', zone), 60, [1200, 1500, 1800][i % 3]!)
      if (db.rows.some((r) => !r.hidden && overlaps(r, row))) continue
      db.rows.push({ ...row, status: 'completed', paid_on: paid, payment_version: uid() })
    }
  }
}
let memory: Store | undefined
export let temporary = false
export function save(db: Store) {
  db.revision = uid()
  memory = db
  if (!temporary && !showcase)
    try {
      localStorage.setItem(key, JSON.stringify(db))
    } catch {
      temporary = true
      window.dispatchEvent(new Event('demo-storage'))
    }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('demo-saved'))
}
export function read(): Store {
  if (!temporary && !showcase)
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        const db: Store = JSON.parse(raw)
        if (!db.sampleHistory) {
          seedPayments(db, todayIn(zone))
          save(db)
        }
        return db
      }
    } catch {
      temporary = true
    }
  if (!memory) save(seed())
  return structuredClone(memory!)
}
export const account = (db: Store, id: string) => need(db.accounts.find((a) => a.profile.id === id))
export const ownerCards = (db: Store, id: string) => db.cards.filter((c) => c.owner === id)
export function rowsFor(db: Store, id: string) {
  const ids = new Set(ownerCards(db, id).map((c) => c.id))
  return db.rows.filter((r) => ids.has(r.student_id) && !r.hidden).sort(byTime)
}
export function saveTopic(owner: string, id: string, value: string, following: boolean) {
  const db = read()
  const all = rowsFor(db, owner)
  const row = all.find((r) => r.id === id)
  if (!row) return false
  if (following && row.series_id) {
    for (const r of all) {
      if (
        r.series_id === row.series_id &&
        r.series_date! >= row.series_date! &&
        r.status === 'planned'
      ) {
        r.topic = value
        r.seriesTopic = value
      }
    }
  } else row.topic = value
  save(db)
  return true
}
export function chooseAccount(id: string) {
  const db = read()
  db.selected[account(db, id).profile.role] = id
  save(db)
}
