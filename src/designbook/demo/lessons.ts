import { Failure, type Conflict, type Models } from '../../api/client'
import { clock, dateOf, day, localStart, minutes, shift } from '../../shared/time'
import {
  byTime,
  endAt,
  fail,
  isOutstanding,
  makeRow,
  need,
  overlaps,
  ownerCards,
  rowsFor,
  todayIn,
  uid,
  type Card,
  type Entry,
  type Store,
} from './store'

export function within(row: Pick<Entry, 'starts_at' | 'ends_at'>, q: URLSearchParams) {
  const start = q.get('start'),
    end = q.get('end')
  return (
    (!start || Date.parse(start) < Date.parse(row.ends_at)) &&
    (!end || Date.parse(end) > Date.parse(row.starts_at))
  )
}
export function page<T>(items: T[], q: URLSearchParams) {
  const offset = Number(q.get('offset'))
  return items.slice(offset, offset + Number(q.get('limit') || 100))
}
const pending = (r: Entry) => r.status === 'planned' && Date.parse(r.starts_at) >= Date.now()
function check(rows: Entry[], next: Entry[], confirmed: Conflict[] = [], checkedUntil?: string) {
  const clashes = rows.filter(
    (r) => r.status !== 'cancelled' && next.some((n) => n.status !== 'cancelled' && overlaps(r, n)),
  )
  if (
    clashes.some(
      (c) =>
        !confirmed.some(
          (x) => x.id === c.id && x.starts_at === c.starts_at && x.ends_at === c.ends_at,
        ),
    )
  ) {
    throw new Failure(
      409,
      'overlap',
      'В это время есть другие занятия.',
      clashes.map(({ id, starts_at, ends_at, series_id, student_name }) => ({
        id,
        starts_at,
        ends_at,
        series_id,
        student_name,
        checked_until: checkedUntil,
      })),
    )
  }
}
function following(rows: Entry[], r: Entry) {
  return rows
    .filter((x) => x.series_id === r.series_id && x.series_date! >= r.series_date!)
    .sort((a, b) => a.series_date!.localeCompare(b.series_date!))
}
function removeRows(db: Store, removed: Entry[], keepPaid: boolean) {
  const gone = new Set(removed)
  db.rows = db.rows.filter((r) => {
    if (!gone.has(r)) return true
    if (!keepPaid || !r.paid_on) return false
    r.status = 'cancelled'
    r.version = uid()
    return true
  })
}
function shorten(db: Store, r: Entry) {
  for (const x of db.rows)
    if (r.series_id && r.series_id === x.series_id && x.series_date! < r.series_date!)
      x.series_until = shift(r.series_date!, -1)
}
// Keep each lesson, payment and manual exception tied to its original series date.
function generate(
  db: Store,
  card: Card,
  starts: string,
  duration: number,
  price: number,
  weekly: Models['WeeklyInput'],
  old: Entry[],
  patch: Models['LessonInput'] | Models['LessonUpdate'],
  r?: Entry,
) {
  const z = weekly.timezone,
    first = dateOf(starts, z),
    time = clock(starts, z),
    days = weekly.days ?? [day(first).dayOfWeek],
    id = r?.series_id || uid()
  if (r && z !== r.series_timezone) fail('Нельзя изменить часовой пояс серии.')
  const delta = r ? day(r.series_date!).until(day(first)).days : 0
  const exclusions = (db.excluded?.[id] ?? []).map((d) =>
    r && d >= r.series_date! ? shift(d, delta) : d,
  )
  const byDate = new Map(old.map((row) => [shift(row.series_date!, delta), row]))
  const horizon = db.seriesThrough?.[id]
  const projected = horizon ? shift(horizon, delta) : ''
  const until = weekly.until || [projected, shift(first, 182)].sort().at(-1)!
  if (
    !days.length ||
    until < first ||
    day(first).until(day(until)).days > (weekly.until ? 1820 : 3660)
  )
    fail('Проверьте дни и срок серии. Для ограниченной серии доступно до 260 занятий.')
  const fresh: Entry[] = []
  let index = old.reduce((max, row) => Math.max(max, row.series_index ?? -1), -1) + 1
  let count = 0
  for (let d = first; d <= until; d = shift(d, 1)) {
    if (!days.includes(day(d).dayOfWeek)) continue
    if (++count > 260 && weekly.until) fail('В серии с датой окончания доступно до 260 занятий.')
    if (exclusions.includes(d)) continue
    const previous = byDate.get(d)
    if (previous && !pending(previous)) continue
    if (r && !patch.weekly && !previous) continue
    const fixed = previous?.is_exception
    let start: string
    try {
      start = previous && (fixed || !patch.starts_at) ? previous.starts_at : localStart(d, time, z)
    } catch {
      fail('Из-за перехода часов выберите другое время для серии.')
    }
    if (Date.parse(start) < Date.now()) fail('Повторяющиеся занятия должны начинаться в будущем.')
    const base = makeRow(
      card,
      start,
      previous && (fixed || patch.duration === undefined) ? minutes(previous) : duration,
      previous && (previous.paid_on || patch.price === undefined) ? previous.price : price,
    )
    fresh.push({
      ...base,
      topic: previous?.topic ?? r?.seriesTopic,
      seriesTopic: r?.seriesTopic,
      ...(previous
        ? {
            id: previous.id,
            paid_on: previous.paid_on,
            payment_version: previous.payment_version,
            is_exception: previous.is_exception,
            excludedFromCalendar: previous.excludedFromCalendar,
          }
        : {}),
      series_id: id,
      series_index: previous?.series_index ?? index++,
      series_date: d,
      series_timezone: z,
      series_days: days,
      series_until: weekly.until ?? null,
      series_start_time: time,
      series_duration: duration,
      series_price: price,
    })
  }
  if (!fresh.length) fail('В этом периоде нет доступных повторов.')
  return { fresh, id, until, exclusions }
}
// Grow undated series in the calendar window as the user moves forward.
// The watermark is kept separately from lessons, so deleting the last occurrence
// does not bring it back when a later range is requested.
export function expandCalendar(db: Store, through: string) {
  const grouped = new Map<string, Entry>()
  for (const row of db.rows) {
    const id = row.series_id
    if (!id || row.series_until || row.hidden || row.student_archived) continue
    const last = grouped.get(id)
    if (!last || last.series_date! < row.series_date!) grouped.set(id, row)
  }
  let changed = false
  for (const [id, last] of grouped) {
    const z = last.series_timezone!,
      limit = dateOf(through, z)
    const cursor = db.seriesThrough?.[id] ?? last.series_date!
    if (limit <= cursor) continue
    if (day(cursor).until(day(limit)).days > 3660)
      fail('Выберите ближайший период для просмотра серии.')
    const card = need(db.cards.find((c) => c.id === last.student_id))
    let index = last.series_index!
    for (let d = shift(cursor, 1); d <= limit; d = shift(d, 1)) {
      if (!last.series_days!.includes(day(d).dayOfWeek) || db.excluded?.[id]?.includes(d)) continue
      let time: string
      try {
        time = localStart(d, last.series_start_time!, z)
      } catch {
        continue
      }
      const base = makeRow(card, time, last.series_duration!, last.series_price!)
      db.rows.push({
        ...base,
        topic: last.seriesTopic,
        series_id: id,
        series_index: ++index,
        series_timezone: z,
        series_date: d,
        series_days: last.series_days,
        series_start_time: last.series_start_time,
        series_price: last.series_price,
        series_duration: last.series_duration,
      })
    }
    db.seriesThrough ??= {}
    db.seriesThrough[id] = limit
    changed = true
  }
  return changed
}
function editSeries(
  db: Store,
  all: Entry[],
  card: Card,
  patch: Models['LessonInput'] | Models['LessonUpdate'],
  r?: Entry,
) {
  const series = patch.weekly ?? {
    timezone: r!.series_timezone!,
    days: r!.series_days,
    until: r!.series_until,
  }
  const old = r ? following(all, r) : []
  if (r && (!pending(r) || !r.series_id || r.student_archived))
    fail('Изменять можно только будущие повторы.')
  const start =
    patch.starts_at ?? localStart(r!.series_date!, r!.series_start_time!, r!.series_timezone!)
  const {
    fresh: next,
    id,
    until,
    exclusions,
  } = generate(
    db,
    card,
    start,
    patch.duration ?? r!.series_duration!,
    patch.price ?? r!.series_price!,
    series,
    old,
    patch,
    r,
  )
  const updated = new Set(next.map((x) => x.id))
  const editable = old.filter(pending)
  const changed = next.filter(
    (n) =>
      !old.some((o) => o.id === n.id && o.starts_at === n.starts_at && o.ends_at === n.ends_at),
  )
  check(
    all.filter((x) => !editable.includes(x)),
    changed,
    patch.confirmed_overlaps,
    series.until ? undefined : until,
  )
  removeRows(
    db,
    editable.filter((x) => updated.has(x.id)),
    false,
  )
  removeRows(
    db,
    editable.filter((x) => !updated.has(x.id)),
    true,
  )
  const first = next[0]!
  for (const x of db.rows)
    if (x.series_id === id) {
      x.series_days = first.series_days
      x.series_price = first.series_price
      x.series_duration = first.series_duration
      x.series_start_time = first.series_start_time
      x.series_until = first.series_until
    }
  db.rows.push(...next)
  db.seriesThrough ??= {}
  db.seriesThrough[id] = until
  db.excluded ??= {}
  db.excluded[id] = exclusions
  return first
}
function removal(
  db: Store,
  all: Entry[],
  r: Entry,
  query: Pick<Models['RemovalInput'], 'scope' | 'action'>,
) {
  const series = query.scope === 'following',
    finish = query.action === 'finish'
  if ((series && !r.series_id) || r.student_archived) fail('Удаление недоступно.')
  const affected = (series ? following(all, r) : [r]).filter((x) => !finish || pending(x))
  const paid = affected.filter((x) => x.paid_on)
  const preview: Models['LessonRemovalPreview'] = {
    student_name: r.student_name,
    series_date: r.series_date,
    days: r.series_days,
    token: db.revision,
    count: affected.length,
    open_ended: series && !r.series_until,
    paid_count: paid.length,
    paid_amount: paid.reduce((s, x) => s + x.price, 0),
    expected_amount: affected.reduce(
      (s, x) => s + (!x.paid_on && x.status === 'completed' ? x.price : 0),
      0,
    ),
    completed_count: affected.filter((x) => x.status === 'completed').length,
    cancelled_count: affected.filter((x) => x.status === 'cancelled').length,
    starts_at: r.starts_at,
    ends_at: series && !r.series_until ? null : (affected.at(-1)?.ends_at ?? null),
    items: affected.filter((x) => x.paid_on || x.is_exception),
  }
  return {
    preview,
    apply() {
      if (series) shorten(db, r)
      else if (r.series_id && r.series_date) {
        db.excluded ??= {}
        ;(db.excluded[r.series_id] ??= []).push(r.series_date)
      }
      removeRows(db, affected, finish)
    },
  }
}

export function lessons(
  db: Store,
  owner: string,
  method: string,
  id: string | undefined,
  action: string | undefined,
  q: URLSearchParams,
  body: unknown,
  zone: string,
) {
  const all = rowsFor(db, owner)
  for (const x of all)
    x.requires_mark =
      !x.student_archived && x.status === 'planned' && Date.parse(x.ends_at) <= Date.now()
  if (!id) {
    if (method === 'GET')
      return page(
        all.filter(
          (x) => (!q.get('student_id') || q.get('student_id') === x.student_id) && within(x, q),
        ),
        q,
      )
    const input = body as Models['LessonInput']
    const card = need(
      ownerCards(db, owner).find((x) => x.id === input.student_id && !x.archived_at),
    )
    if (input.weekly) return editSeries(db, all, card, input)
    const row = makeRow(card, input.starts_at, input.duration, input.price)
    check(all, [row], input.confirmed_overlaps)
    db.rows.push(row)
    return row
  }
  const r = need(all.find((x) => x.id === id))
  if (action === 'removal')
    return removal(db, all, r, {
      action: q.get('action') === 'finish' ? 'finish' : 'delete',
      scope: q.get('scope') === 'following' ? 'following' : 'one',
    }).preview
  if (method === 'GET') return r
  const others = all.filter((x) => x !== r)
  if (method === 'PATCH' && !action) {
    const patch = body as Models['LessonUpdate']
    const card = need(db.cards.find((c) => c.id === r.student_id))
    if (patch.scope === 'following') return editSeries(db, all, card, patch, r)
    const start = patch.starts_at ?? r.starts_at,
      end = endAt(start, patch.duration ?? minutes(r))
    const changed = start !== r.starts_at || Date.parse(end) !== Date.parse(r.ends_at)
    if (card.archived_at && Date.parse(end) > Date.parse(card.archived_at))
      fail('Сначала верните ученика из архива.')
    Object.assign(r, {
      starts_at: start,
      ends_at: end,
      price: patch.price ?? r.price,
      is_exception: r.is_exception || (!!r.series_id && changed),
    })
    if (changed) check(others, [r], patch.confirmed_overlaps)
    if (!r.price) {
      r.paid_on = null
      r.payment_version = null
    }
  } else if (action === 'remove') {
    const input = body as Models['RemovalInput']
    if (input.token !== db.revision)
      fail('Данные изменились. Проверьте последствия ещё раз.', 'stale_removal', 409)
    removal(db, all, r, input).apply()
    return { id }
  } else if (action === 'restore') {
    const input = body as Models['RestoreInput']
    if (input.status !== r.status || r.version !== input.version)
      fail('Занятие уже изменено.', 'lesson_changed', 409)
    r.status = 'planned'
    if (input.status === 'cancelled') check(others, [r], input.confirmed_overlaps)
  } else if (action === 'complete' || action === 'cancel') {
    if (r.status !== 'planned') fail('Статус занятия уже изменён.')
    r.status = action === 'complete' ? 'completed' : 'cancelled'
  } else if (action === 'payment' || action === 'clear-payment' || action === 'mark-paid') {
    const input = body as Models['PaymentDate']
    if (action !== 'mark-paid' && (input.version !== r.payment_version || input.price !== r.price))
      fail('Данные оплаты изменились.', 'payment_changed', 409)
    if (action === 'payment' && input.paid_on > todayIn(zone))
      fail('Выберите дату не позднее сегодняшней.')
    r.paid_on = action === 'mark-paid' ? todayIn(zone) : action === 'payment' ? input.paid_on : null
    r.payment_version = r.paid_on ? uid() : null
  } else fail('Действие недоступно.')
  r.version = uid()
  return r
}
export function ledger(
  db: Store,
  owner: string,
  paid: boolean,
  q: URLSearchParams,
): Models['LedgerView'] {
  const ids = new Set(ownerCards(db, owner).map((x) => x.id))
  const rows = db.rows.filter(
    (r) =>
      ids.has(r.student_id) &&
      (paid ? r.paid_on?.slice(0, 7) === q.get('month') : isOutstanding(r)),
  )
  rows.sort(
    (a, b) =>
      (paid ? b.paid_on!.localeCompare(a.paid_on!) : byTime(a, b)) || a.id.localeCompare(b.id),
  )
  return {
    count: rows.length,
    total: rows.reduce((s, x) => s + x.price, 0),
    items: page(rows, q).map((r) => ({
      lesson_id: r.id,
      student_id: r.student_id,
      student_name: r.student_name,
      price: r.price,
      starts_at: r.starts_at,
      paid_on: r.paid_on,
      read_only:
        !!r.hidden ||
        ownerCards(db, owner).some(
          (c) =>
            c.id === r.student_id &&
            c.archived_at &&
            Date.parse(r.ends_at) > Date.parse(c.archived_at),
        ),
    })),
  }
}
