import { randomBytes, randomUUID } from 'node:crypto'
import { fileURLToPath, URL } from 'node:url'
import { Temporal } from '@js-temporal/polyfill'
import { runnerImport } from 'vite'

// Те же правила серий, пересечений и оплаты, что и в автономном дизайн-буке.
// runnerImport читает локальные модули TypeScript без сборки и запуска Vite-сервера.
const demo = async (name) =>
  (
    await runnerImport(
      fileURLToPath(new URL('../../src/designbook/demo/' + name + '.ts', import.meta.url)),
      { configFile: false },
    )
  ).module
const [people, timetable, store] = await Promise.all(['people', 'lessons', 'store'].map(demo))
const revision = () => randomBytes(32).toString('hex')
const zone = (db) => db.tutor.timezone || 'Europe/Moscow'

export function seedSchedule(db) {
  db.invites ??= new Map()
  db.schedule = {
    revision: revision(),
    excluded: {},
    seriesThrough: {},
    invitations: new Map(),
    accepted: new Map(),
  }
  db.lessons = []
  const tz = zone(db)
  const today = Temporal.Now.plainDateISO(tz)
  const clock = (date, time) =>
    date.toZonedDateTime({ timeZone: tz, plainTime: time }).toInstant().toString()
  const notes = [
    'Готовимся к профильной математике. На следующем занятии разберём графики функций.',
    'ОГЭ по русскому языку. Начинать с короткого диктанта.',
    'На геометрии оставлять десять минут на самостоятельное решение.',
    'Подготовка к сочинению. Разобрать аргументы из прочитанных рассказов.',
  ]
  for (const [i, pupil] of db.students.entries()) {
    pupil.account_id ??= randomUUID()
    pupil.archived_at = pupil.archived ? clock(today.subtract({ days: 10 }), '12:00') : null
    pupil.contacts ??= db.emails?.get(pupil.account_id) ?? 'student' + (i + 1) + '@example.test'
    pupil.notes ??= notes[i % notes.length]
    pupil.wasConnected =
      !!pupil.connection_id ||
      !!db.history?.get(db.tutor.id)?.some((row) => row.student_id === pupil.id)
    pupil.connected_at = pupil.connection_id ? clock(today.subtract({ months: 8 }), '12:00') : null
  }
  function slot(index, date, time, state = 'planned') {
    const pupil = db.students[index]
    const row = store.makeRow(pupil, clock(date, time), pupil.duration ?? 60, pupil.price ?? 1800)
    if (state === 'cancelled') row.status = 'cancelled'
    else if (Date.parse(row.ends_at) <= Date.now() && state !== 'unmarked') row.status = 'completed'
    if (row.price && ((row.status === 'completed' && state !== 'due') || state === 'prepaid')) {
      row.paid_on = (Temporal.PlainDate.compare(date, today) > 0 ? today : date).toString()
      row.payment_version = randomUUID()
    }
    row.student_archived = !!pupil.archived
    db.lessons.push(row)
    return row
  }
  slot(0, today, '16:30')
  slot(1, today, '09:30')
  slot(2, today, '11:30')
  slot(3, today, '14:00')
  slot(4, today, '19:00')
  const tomorrow = today.add({ days: 1 })
  slot(5, tomorrow, '11:00')
  slot(6, tomorrow, '17:00')
  const seriesId = randomUUID()
  for (let week = 0; week < 6; week++) {
    const date = tomorrow.add({ weeks: week })
    const row = slot(0, date, '14:00', week === 0 ? 'prepaid' : 'planned')
    Object.assign(row, {
      series_id: seriesId,
      series_date: date.toString(),
      series_index: week,
      series_days: [date.dayOfWeek],
      series_until: tomorrow.add({ weeks: 5 }).toString(),
      series_start_time: '14:00',
      series_price: row.price,
      series_timezone: tz,
      series_duration: db.students[0].duration ?? 60,
    })
  }
  const times = ['10:00', '12:00', '14:30', '17:00', '19:30']
  for (let i = 2; i <= 7; i++) {
    const date = today.add({ days: i })
    for (let j = 0; j < [4, 2, 3, 5, 2, 3][i - 2]; j++) slot((i + j + 5) % 8, date, times[j])
  }
  // Нагрузка меняется по месяцам. Вчерашнее занятие ждёт отметки, два проведённых — оплаты.
  const beginning = today.with({ day: 1 }).subtract({ months: 6 })
  for (let d = 1; ; d++) {
    const date = today.subtract({ days: d })
    if (Temporal.PlainDate.compare(date, beginning) < 0) break
    const count =
      d <= 7
        ? [3, 4, 2, 3, 5, 2, 1][d - 1]
        : date.dayOfWeek === 7
          ? 0
          : 1 + ((d + date.month) % [2, 3, 4, 3, 2, 4][date.month % 6])
    for (let n = 0; n < count; n++) {
      const state =
        d === 1 && n === 0
          ? 'unmarked'
          : (d === 2 || d === 5) && n === 1
            ? 'due'
            : d % 13 === 0 && n === 0
              ? 'cancelled'
              : 'paid'
      slot((d * 3 + n) % 8, date, times[n], state)
    }
  }
  slot(9, today.subtract({ days: 17 }), '08:00')
  linkLessons(db)
}

function linkLessons(db) {
  const cards = new Map(db.students.map((s) => [s.id, s]))
  const now = Date.now()
  for (const row of db.lessons) {
    const s = cards.get(row.student_id)
    row.hidden_at = row.hidden ? row.hiddenAt || s?.archived_at : null
    row.student_excluded_at = row.excludedFromCalendar ? s?.connected_at : null
    row.assignment_connection_id =
      s?.connection_id &&
      !s.archived &&
      !row.hidden &&
      !row.excludedFromCalendar &&
      Date.parse(row.ends_at) > Date.parse(s.connected_at)
        ? s.connection_id
        : null
    row.requires_mark =
      !row.student_archived && row.status === 'planned' && Date.parse(row.ends_at) <= now
  }
}

function snapshot(db, writing) {
  const cards = db.students.map((s) => ({
    ...s,
    owner: db.tutor.id,
    wasConnected: !!s.wasConnected || !!s.connection_id,
    ...(s.connection_id
      ? {
          connectionId: s.connection_id,
          link: s.account_id,
          linkedAt: s.connected_at,
          token: db.schedule.accepted.get(s.id),
        }
      : db.schedule.invitations.get(s.id)),
  }))
  const accounts = [
    db.tutor,
    ...cards.map(
      (s) => db.profiles?.get(s.account_id) ?? { id: s.account_id, name: s.name, role: 'student' },
    ),
  ].map((profile) => ({
    profile: { ...profile, display_name: profile.display_name || profile.name },
  }))
  const data = {
    cards,
    accounts,
    rows: db.lessons,
    revision: db.schedule.revision,
    seriesThrough: db.schedule.seriesThrough,
    excluded: db.schedule.excluded,
  }
  // Обработчик может выявить пересечение уже после вычисления новых дат.
  // До подтверждения ни один кабинет не должен увидеть частичную правку.
  return writing ? globalThis.structuredClone(data) : data
}

function commit(db, data) {
  db.lessons = data.rows
  db.schedule.revision = revision()
  db.schedule.seriesThrough = data.seriesThrough
  db.schedule.excluded = data.excluded
  for (const { token } of db.schedule.invitations.values()) db.invites.delete(token)
  db.schedule.invitations.clear()
  db.schedule.accepted.clear()
  const previous = new Map(db.students.map((s) => [s.id, s]))
  const next = data.cards.map((c) => {
    const s = previous.get(c.id) ?? { id: c.id, account_id: randomUUID(), version: randomUUID() }
    if (c.token && !c.link) {
      db.schedule.invitations.set(c.id, {
        token: c.token,
        expires: c.expires,
        connectionId: c.connectionId,
      })
      db.invites.set(c.token, c.id)
    }
    if (c.token && c.link) db.schedule.accepted.set(c.id, c.token)
    if (s.connection_id && !c.link) db.notices?.delete(s.account_id)
    const fields = {
      name: c.name,
      price: c.price,
      duration: c.duration,
      contacts: c.contacts,
      notes: c.notes,
      archived: !!c.archived_at,
      archived_at: c.archived_at,
      connection_id: c.link ? c.connectionId : null,
      connected_at: c.linkedAt ?? null,
      wasConnected: !!c.wasConnected,
    }
    if (Object.entries(fields).some(([k, v]) => s[k] !== v)) s.version = randomUUID()
    return Object.assign(s, fields)
  })
  db.students.splice(0, db.students.length, ...next)
  linkLessons(db)
}

function list(data, query) {
  const student = query.get('student_id')
  const scope = query.get('scope')
  const archived = data.cards.find((s) => s.id === student)?.archived_at
  const rows = data.rows.filter((row) => {
    if (row.hidden || (student ? row.student_id !== student : row.student_archived)) return false
    if (archived && Date.parse(row.ends_at) > Date.parse(archived)) return false
    if (scope === 'assignable' && !row.assignment_connection_id) return false
    if (scope === 'attention' && !row.requires_mark && !store.isOutstanding(row)) return false
    if (scope === 'overview') {
      if (row.status === 'cancelled') return false
      if (row.status === 'planned')
        return !query.has('end') || Date.parse(row.starts_at) < Date.parse(query.get('end'))
    }
    return timetable.within(row, query)
  })
  return timetable.page(
    rows.sort((a, b) => store.byTime(a, b) || a.id.localeCompare(b.id)),
    query,
  )
}

function lessonCommand(ctx, data, lessonId, action) {
  const { db, query, method, body, fail, notice } = ctx
  const previous = db.lessons.find((row) => row.id === lessonId)
  if (action === 'mark-paid' && previous) {
    if (!previous.price) fail(409, 'Занятие бесплатное.', 'free_lesson')
    if (previous.paid_on) fail(409, 'Оплата уже отмечена.', 'payment_changed')
  }
  const row = timetable.lessons(data, db.tutor.id, method, lessonId, action, query, body, zone(db))
  if (method === 'GET') return row
  if (['payment', 'clear-payment', 'mark-paid'].includes(action))
    return {
      lesson_id: row.id,
      price: row.price,
      paid_on: row.paid_on,
      version: row.payment_version,
    }
  const kind = !lessonId
    ? row.series_id
      ? 'series'
      : 'scheduled'
    : action === 'restore'
      ? 'restored'
      : action === 'cancel'
        ? 'cancelled'
        : !action && (previous?.starts_at !== row.starts_at || previous?.ends_at !== row.ends_at)
          ? 'rescheduled'
          : null
  if (kind && data.cards.some((c) => c.id === row.student_id && c.link)) {
    notice(
      'student',
      kind,
      {
        lesson_id: row.id,
        starts_at: row.starts_at,
        original_start: previous?.starts_at ?? null,
        days: row.series_days,
      },
      row.student_id,
    )
  }
  return row
}

export async function schedule(ctx) {
  const { db, role, student, path, method, query, body, fail, now } = ctx
  const card = path.match(/^\/api\/students(?:\/([^/]+)(?:\/(preview|status|connection))?)?$/)
  const lesson = path.match(
    /^\/api\/lessons(?:\/([^/]+)(?:\/(payment|mark-paid|clear-payment|complete|cancel|restore|remove|removal))?)?$/,
  )
  const finances = path.match(/^\/api\/finances\/(paid|outstanding)$/)
  const invite = path.match(/^\/api\/invitations\/(preview|accept)$/)
  const calendar = path === '/api/student/calendar'
  if (!card && !lesson && !finances && !calendar && !invite) return
  if ((card || lesson || finances) && role !== 'tutor')
    fail(403, 'Нужен кабинет репетитора.', 'forbidden')
  if ((calendar || invite?.[1] === 'accept') && (role !== 'student' || !student))
    fail(403, 'Нужен кабинет ученика.', 'forbidden')
  const writing = method !== 'GET' && invite?.[1] !== 'preview'
  const data = snapshot(db, writing)
  try {
    if (
      (calendar || lesson) &&
      method === 'GET' &&
      query.has('end') &&
      timetable.expandCalendar(data, query.get('end'))
    )
      linkLessons(db)
    if (calendar) return people.calendar(data, student.account_id, query)
    if (finances) return timetable.ledger(data, db.tutor.id, finances[1] === 'paid', query)
    let result
    if (invite) {
      if (!body.token) fail(404, 'Ссылка больше не действует.', 'invitation_unavailable')
      if (writing && db.invites.has(body.token) && db.invites.get(body.token) !== student.id)
        fail(409, 'Используйте аккаунт приглашённого ученика.', 'already_linked')
      result = people.invitation(
        data,
        body.token,
        role === 'student' ? student?.account_id : undefined,
        writing,
      )
    } else if (card) {
      result = people.studentsApi(data, db.tutor.id, method, card[1], card[2], query, body)
      if (writing && !card[2])
        result = people.studentsApi(data, db.tutor.id, 'GET', result.id, undefined, query)
    } else {
      const at = Date.parse(now())
      for (const row of data.rows)
        row.requires_mark =
          !row.student_archived && row.status === 'planned' && Date.parse(row.ends_at) <= at
      if (method === 'GET' && !lesson[1]) return list(data, query)
      result = lessonCommand(ctx, data, lesson[1], lesson[2])
    }
    if (writing) commit(db, data)
    return result
  } catch (error) {
    if (error.status && error.code) fail(error.status, error.message, error.code, error.conflicts)
    throw error
  }
}
