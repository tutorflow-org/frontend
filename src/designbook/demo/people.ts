import type { Models, StudentCalendar, StudentLesson } from '../../api/client'
import {
  account,
  byTime,
  fail,
  need,
  overlaps,
  ownerCards,
  rowsFor,
  uid,
  type Card,
  type Store,
} from './store'
import { page, within } from './lessons'
export function invitation(
  db: Store,
  token: string,
  owner?: string,
  accept = false,
): Models['InvitationView'] {
  const card = db.cards.find((c) => c.token === token && !c.archived_at)
  if (
    !card ||
    (card.link && card.link !== owner) ||
    (!card.link && Date.parse(card.expires!) <= Date.now())
  )
    fail('Ссылка больше не действует.', 'invitation_unavailable', 404)
  const linked = !!owner && card.link === owner
  const duplicate =
    !!owner && db.cards.some((c) => c !== card && c.owner === card.owner && c.link === owner)
  if (owner && accept && !linked) {
    if (account(db, owner).profile.role !== 'student') fail('Нужен аккаунт ученика.')
    if (duplicate) fail('К этому репетитору уже подключена другая карточка.', 'already_linked', 409)
    card.link = owner
    card.linkedAt = new Date().toISOString()
    card.wasConnected = true
    for (const row of db.rows) {
      if (row.student_id === card.id)
        row.excludedFromCalendar =
          !!row.hidden ||
          row.status !== 'planned' ||
          Date.parse(row.ends_at) <= Date.parse(card.linkedAt)
    }
  }
  return { tutor_name: account(db, card.owner).profile.display_name, already_connected: linked }
}
export function connection(
  db: Store,
  card: Card,
  change?: Models['ConnectionChange'],
): Models['ConnectionView'] {
  if (change) {
    if ((card.connectionId ?? null) !== change.expected_id)
      fail('Подключение изменилось. Обновите карточку.', 'connection_changed', 409)
    if (change.action === 'issue' && !card.archived_at && !card.link) {
      card.token = uid()
      card.connectionId = uid()
      card.expires = new Date(Date.now() + 7 * 86400000).toISOString()
    } else if (
      (change.action === 'disconnect' && card.link) ||
      (change.action === 'revoke' && !card.link)
    ) {
      if (card.link) card.wasConnected = true
      delete card.link
      delete card.linkedAt
      delete card.token
      delete card.expires
      delete card.connectionId
    } else fail('Проверьте состояние подключения.')
  }
  const state = card.link
    ? 'connected'
    : !card.token
      ? 'none'
      : Date.parse(card.expires!) <= Date.now()
        ? 'expired'
        : 'pending'
  return {
    state,
    id: card.connectionId ?? null,
    token: state === 'pending' ? card.token! : null,
    expires_at: card.expires ?? null,
    student_name: card.link ? account(db, card.link).profile.display_name : null,
  }
}
export function calendar(db: Store, owner: string, q: URLSearchParams): StudentCalendar {
  const cards = db.cards.filter((c) => c.link === owner)
  const tutors = cards.map((c) => ({
    id: c.owner,
    connection_id: c.connectionId ?? c.id,
    name: account(db, c.owner).profile.display_name,
    archived: !!c.archived_at,
  }))
  const rows: StudentLesson[] = []
  for (const c of cards) {
    const name = account(db, c.owner).profile.display_name
    for (const x of db.rows) {
      if (
        x.student_id !== c.id ||
        x.hidden ||
        x.excludedFromCalendar ||
        Date.parse(x.ends_at) <= Date.parse(c.linkedAt!) ||
        (c.archived_at && Date.parse(x.ends_at) > Date.parse(c.archived_at))
      )
        continue
      rows.push({
        id: x.id,
        tutor_id: c.owner,
        tutor_name: name,
        starts_at: x.starts_at,
        ends_at: x.ends_at,
        status: x.status as StudentLesson['status'],
        overlaps: false,
        ...(x.topic ? { topic: x.topic } : {}),
      })
    }
  }
  rows.sort(byTime)
  const next =
    rows.find((x) => x.status === 'planned' && Date.parse(x.ends_at) > Date.now()) ?? null
  const visible = rows.filter((x) => within(x, q))
  for (const x of next ? [...visible, next] : visible)
    x.overlaps =
      x.status === 'planned' &&
      rows.some((r) => r.status === 'planned' && r.tutor_id !== x.tutor_id && overlaps(r, x))
  return { tutors, lessons: visible, next_lesson: next }
}
function belongsToPause(row: Store['rows'][number], archived: string | null) {
  return archived ? !!row.hidden && (row.hiddenAt === archived || !row.hiddenAt) : !row.hidden
}
function preview(db: Store, c: Card): Models['StudentChangePreview'] {
  const all = db.rows.filter((r) => r.student_id === c.id)
  const future = all
    .filter(
      (r) =>
        belongsToPause(r, c.archived_at) &&
        r.status === 'planned' &&
        Date.parse(r.ends_at) > Date.now(),
    )
    .sort(byTime)
  const others = rowsFor(db, c.owner).filter(
    (r) => r.student_id !== c.id && r.status !== 'cancelled',
  )
  return {
    token: db.revision,
    upcoming: future.slice(0, 3),
    payments: future.filter((r) => r.paid_on).map((r) => r.price),
    weekdays: [...new Set(future.flatMap((r) => r.series_days ?? []))].sort(),
    can_delete: !all.length && !c.link && !c.wasConnected,
    conflicts: c.archived_at ? others.filter((r) => future.some((f) => overlaps(r, f))) : [],
  }
}
function changeStatus(db: Store, c: Card, input: Models['StudentChange']) {
  const facts = preview(db, c)
  if (input.token !== facts.token)
    fail('Карточка изменилась. Проверьте её ещё раз.', 'student_changed', 409)
  if (input.action === 'delete') {
    if (!facts.can_delete)
      fail('У ученика есть история занятий или подключений.', 'student_history', 409)
    db.cards = db.cards.filter((x) => x !== c)
  } else {
    const archive = input.action === 'archive'
    const previous = c.archived_at
    c.archived_at = archive ? new Date().toISOString() : null
    if (archive && !c.link && c.token)
      connection(db, c, { action: 'revoke', expected_id: c.connectionId! })
    for (const r of db.rows) {
      if (r.student_id !== c.id) continue
      r.student_archived = archive
      if (
        r.status !== 'planned' ||
        Date.parse(r.ends_at) <= Date.now() ||
        !belongsToPause(r, previous)
      )
        continue
      if (archive) {
        r.hidden = true
        r.hiddenAt = c.archived_at!
      } else if (input.with_schedule) {
        r.hidden = false
        delete r.hiddenAt
      } else r.hiddenAt = 'skipped'
    }
  }
  return { id: c.id }
}
const cardView = ({
  id,
  name,
  price,
  duration,
  contacts,
  notes,
  archived_at,
}: Card): Models['StudentView'] => ({ id, name, price, duration, contacts, notes, archived_at })
export function studentsApi(
  db: Store,
  owner: string,
  method: string,
  id: string | undefined,
  action: string | undefined,
  q: URLSearchParams,
  body: unknown,
) {
  const mine = ownerCards(db, owner)
  if (!id && method === 'GET')
    return page(
      mine
        .filter((c) => !!c.archived_at === (q.get('archived') === 'true'))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
        .map(({ id, name, price, duration }) => ({ id, name, price, duration })),
      q,
    )
  const c: Card = id
    ? need(mine.find((x) => x.id === id))
    : {
        id: uid(),
        name: '',
        owner,
        duration: null,
        price: null,
        notes: null,
        contacts: null,
        archived_at: null,
      }
  if (action === 'connection')
    return connection(db, c, method === 'POST' ? (body as Models['ConnectionChange']) : undefined)
  if (action === 'preview') return preview(db, c)
  if (action === 'status') return changeStatus(db, c, body as Models['StudentChange'])
  if (method === 'GET') return cardView(c)
  const patch = body as Models['StudentUpdate']
  for (const k of ['duration', 'price', 'contacts', 'notes', 'name'] as const)
    if (k in patch) Object.assign(c, { [k]: patch[k] })
  c.name = c.name.trim()
  if (!c.name) fail('Укажите имя ученика.')
  if (!id) db.cards.push(c)
  for (const x of db.rows) if (x.student_id === id) x.student_name = c.name
  return { id: c.id }
}
