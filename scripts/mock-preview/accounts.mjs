import { randomUUID as id } from 'node:crypto'

const ago = (days) => new Date(Date.now() - days * 86400000).toISOString()
const makeProfile = (role, name, key = id()) => ({
  id: key,
  role,
  name,
  display_name: name,
  timezone: 'Europe/Moscow',
  has_photo: false,
})

export function setup() {
  const tutor = makeProfile('tutor', 'Мария Власова')
  const students = [
    'Анна Орлова',
    'Даниил Лебедев',
    'Ксения Воронова',
    'Михаил Сергеев',
    'Ева Соколова',
    'Софья Миронова',
    'Кирилл Фомин',
    'Артём Мельников',
    'Таисия Громова',
    'Вера Петрова',
  ].map((name, i) => ({
    id: id(),
    account_id: id(),
    name,
    price: [1800, 1900, 2100, 1800, 2200, 2000, 1800, 2100, 2200, 1800][i],
    duration: 60,
    version: id(),
    archived: i === 9,
    connection_id: i < 8 ? id() : null,
  }))
  const db = {
    tutor,
    students,
    profiles: new Map([[tutor.id, tutor]]),
    emails: new Map([[tutor.id, 'tutor@example.test']]),
    files: new Map(),
    photos: new Map(),
    invites: new Map(),
    codes: new Map(),
    settings: new Map(),
    history: new Map(),
    actions: [],
    tickets: [],
    blocked: new Set(),
    notices: new Map(),
    reports: [],
    receipts: new Map(),
  }
  for (const [i, s] of students.entries()) {
    db.emails.set(
      s.account_id,
      i === 0 ? 'student@example.test' : 'student' + (i + 1) + '@example.test',
    )
    studentProfile(db, s)
  }
  const anna = students[0].account_id
  for (const owner of [tutor.id, anna]) {
    db.history.set(owner, [
      {
        id: id(),
        student_id: owner === tutor.id ? students[8].id : null,
        closed_at: ago(18),
        lessons: [ago(27), ago(20)],
        files: [],
        results: [{ submitted_at: ago(21), grade: '8', grading: 'points', maximum: '10' }],
      },
    ])
    const student = owner === anna
    db.tickets.push({
      id: id(),
      owner,
      subject: student ? 'Повторная попытка теста' : 'Напоминание перед уроком',
      status: student ? 'open' : 'answered',
      updated_at: ago(1),
      request_id: null,
      messages: [
        {
          staff: false,
          created_at: ago(2),
          text: student
            ? 'Как начать тест заново, если я уже отправила ответы?'
            : 'Где включить напоминание за час до начала занятия?',
        },
        ...(student
          ? []
          : [
              {
                staff: true,
                created_at: ago(1),
                text: 'Откройте настройки профиля и включите напоминание за час в разделе уведомлений.',
              },
            ]),
      ],
    })
  }
  return db
}

export function studentProfile(db, s) {
  if (!db.profiles.has(s.account_id))
    db.profiles.set(s.account_id, makeProfile('student', s.name, s.account_id))
  return db.profiles.get(s.account_id)
}

export function notifier(db) {
  return (role, kind, fields = {}, studentId = db.students[0]?.id) => {
    const owner =
      role === 'student' ? db.students.find((s) => s.id === studentId)?.account_id : db.tutor.id
    if (!owner) return
    if (!db.notices.has(owner)) db.notices.set(owner, [])
    db.notices.get(owner).unshift({
      id: id(),
      kind,
      created_at: ago(0),
      lesson_id: null,
      starts_at: null,
      original_start: null,
      count: null,
      days: [],
      read: false,
      homework_id: null,
      assessment_id: null,
      due_at: null,
      ...fields,
    })
  }
}

export function fillInbox(db) {
  const notice = notifier(db)
  const first = db.students[0]
  const lesson = db.lessons.find(
    (l) =>
      l.student_id === first.id && l.status === 'planned' && Date.parse(l.starts_at) > Date.now(),
  )
  const work = db.homework.find((w) => w.student_id === first.id && w.status === 'assigned')
  const submitted = db.homework.find((w) => w.status === 'submitted')
  const test = db.issues.find((i) => i.student_id === first.id && !i.cancelled_at)
  if (lesson)
    for (const role of ['student', 'tutor'])
      notice(role, 'scheduled', {
        lesson_id: lesson.id,
        starts_at: lesson.starts_at,
        created_at: ago(2),
        read: true,
      })
  if (test)
    notice('student', 'assessment_assigned', {
      assessment_id: test.id,
      due_at: test.due_at,
      created_at: ago(1),
    })
  if (work)
    notice('student', 'homework_assigned', {
      homework_id: work.id,
      due_at: work.due_at,
      created_at: ago(0.2),
    })
  if (submitted)
    notice('tutor', 'homework_submitted', { homework_id: submitted.id, created_at: ago(0.1) })
}

export function accounts({
  db,
  profile,
  role,
  path,
  method,
  query,
  headers,
  body,
  now,
  fail,
  sendFile,
}) {
  const key = profile?.id
  const page = (rows) => {
    const start = Number(query.get('offset'))
    return rows.slice(start, start + Number(query.get('limit') || 100))
  }
  const login = (account_id) => ({ account_id, remember: false })
  const code = { message: 'Код для демо — 123456', expires_in: 900, retry_after: 10 }
  if (path === '/api/sessions/current') return null
  if (path === '/api/sessions') {
    const found = [...db.emails].find(([, e]) => e === body.email.toLowerCase())
    const account =
      found?.[0] ?? (body.email.startsWith('student') ? db.students[0].account_id : db.tutor.id)
    if (db.blocked.has(account)) fail(403, 'Вход заблокирован в деморежиме.')
    return login(account)
  }
  if (path === '/api/registrations') {
    const registration_id = id()
    db.codes.set(registration_id, { email: body.email.toLowerCase(), token: body.invitation_token })
    return { ...code, registration_id }
  }
  if (path === '/api/registrations/resend')
    return { ...code, registration_id: body.registration_id }
  if (path.endsWith('/confirm') && body.code !== '123456') fail(422, 'Введите код для демо 123456.')
  if (path === '/api/registrations/confirm') {
    const registration = db.codes.get(body.registration_id)
    if (!registration) fail(404, 'Начните регистрацию ещё раз.')
    const pupil = db.students.find((s) => s.id === db.invites.get(registration.token))
    if (registration.token && !pupil) fail(404, 'Приглашение недоступно.')
    const account = pupil ? studentProfile(db, pupil) : db.tutor
    db.emails.set(account.id, registration.email)
    db.codes.delete(body.registration_id)
    return login(account.id)
  }
  if (path === '/api/password-resets') return code
  if (path === '/api/password-resets/confirm' || path === '/api/me/password')
    return { message: 'Пароль изменён в деморежиме.' }
  if (path === '/api/me/profile') {
    if (!profile) fail(401, 'Откройте один из демоаккаунтов.', 'session_required')
    if (method === 'PATCH') {
      if ('name' in body) {
        profile.name = body.name
        profile.display_name = body.name || (role === 'tutor' ? 'Репетитор' : 'Ученик')
      }
      if ('timezone' in body) profile.timezone = body.timezone
    }
    return profile
  }
  if (path === '/api/me/photo') {
    if (method === 'GET') {
      const photo = db.photos.get(key)
      if (!photo) fail(404, 'Фото ещё не выбрано.')
      return sendFile(photo.bytes, photo.type, 'photo')
    }
    profile.has_photo = method === 'PUT'
    if (profile.has_photo) db.photos.set(key, { bytes: body, type: headers['content-type'] })
    else db.photos.delete(key)
    return null
  }
  if (path === '/api/me/reminders') {
    if (method === 'PUT') db.settings.set(key, body)
    return db.settings.get(key) ?? { day: true, hour: true, assignment_day: role === 'student' }
  }
  if (path.startsWith('/api/me/email-changes')) {
    if (path.endsWith('/cancel')) return { message: 'Изменение почты отменено.' }
    if (path.endsWith('/confirm')) {
      db.emails.set(key, body.email.toLowerCase())
      return { message: 'Почта обновлена в деморежиме.' }
    }
    return code
  }
  if (path === '/api/me/close') {
    db.photos.delete(key)
    profile.has_photo = false
    db.settings.delete(key)
    return { message: 'Демосеанс завершён.' }
  }
  if (path.startsWith('/api/me/history')) {
    const rows = db.history.get(key) ?? []
    if (method === 'DELETE') {
      db.history.set(
        key,
        rows.filter((r) => r.id !== path.split('/').at(-1)),
      )
      return null
    }
    return page(rows)
  }
  if (path.startsWith('/api/notifications')) {
    const rows = db.notices.get(key) ?? []
    if (method === 'POST') {
      for (const row of rows)
        if (path.endsWith('/' + row.id + '/read') || path === '/api/notifications/read')
          row.read = true
      return null
    }
    const unseen = rows.filter((r) => !r.read)
    return { unread: unseen.length, items: page(query.get('unread') === 'true' ? unseen : rows) }
  }
  function log(kind, target) {
    db.actions.unshift({ actor: key, target, kind, occurred_at: now() })
  }
  if (path === '/api/support/tickets') {
    if (method === 'POST') {
      const ticket = {
        id: id(),
        subject: body.subject,
        owner: key,
        status: 'open',
        updated_at: now(),
        request_id: body.request_id ?? null,
        messages: [{ staff: false, text: body.text, created_at: now() }],
      }
      db.tickets.unshift(ticket)
      return { id: ticket.id }
    }
    return page(
      db.tickets
        .filter((t) => t.owner === key || query.get('staff') === 'true')
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    )
  }
  if (path.startsWith('/api/support/tickets/')) {
    const t = db.tickets.find((t) => t.id === path.split('/')[4])
    if (!t) fail(404, 'Обращение не найдено.')
    const staff = t.owner !== key
    if (method === 'GET') {
      if (staff) log('read_ticket', t.id)
      return t
    }
    if (t.status === 'closed') fail(409, 'Обращение закрыто.', 'closed')
    t.status = body.close ? 'closed' : staff ? 'answered' : 'open'
    t.updated_at = now()
    t.messages.push({ staff, text: body.text, created_at: now() })
    if (staff) log(body.close ? 'close_ticket' : 'reply_ticket', t.id)
    return { id: t.id }
  }
  if (path === '/api/admin/actions') return page(db.actions)
  if (path === '/api/admin/accounts/lookup') {
    const pair = [...db.emails].find(
      ([k, e]) => k === body.account || e === body.account.toLowerCase(),
    )
    if (!pair) fail(404, 'Попробуйте student@example.test или tutor@example.test.')
    const [target, email] = pair
    log('lookup', target)
    return {
      id: target,
      email,
      role: db.profiles.get(target).role,
      blocked: db.blocked.has(target),
      bytes_used: db.photos.get(target)?.bytes.length ?? 0,
    }
  }
  if (path.startsWith('/api/admin/accounts/') && path.endsWith('/access')) {
    const target = path.split('/')[4]
    if (body.action === 'block') db.blocked.add(target)
    if (body.action === 'unblock') db.blocked.delete(target)
    log(body.action, target)
    return { id: target }
  }
}
