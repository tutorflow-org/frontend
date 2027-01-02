import { randomUUID } from 'node:crypto'

// Одна запись хранит состояние, историю и личный черновик. Проекции для ролей ниже.
function record(work, kind, actor_id, occurred_at, fields = {}) {
  const event = {
    id: randomUUID(),
    kind,
    actor_id,
    occurred_at,
    title: null,
    instruction: null,
    answer: null,
    files: [],
    grade: null,
    comment: null,
    due_at: null,
    ...fields,
  }
  work.events.push(event)
  work.version = event.id
  work.changed_at = occurred_at
  switch (kind) {
    case 'assigned':
    case 'edited':
      Object.assign(work, fields)
      break
    case 'deadline':
      work.due_at = event.due_at
      break
    case 'cancelled':
      work.status = 'cancelled'
      break
    case 'submitted':
      work.status = 'submitted'
      work.first_submitted_at ??= occurred_at
      work.submitted_at = occurred_at
      work.draft = null
      if (work.grading === 'auto') record(work, 'graded', null, occurred_at, { grade: '1' })
      break
    case 'graded':
      work.status = 'graded'
      work.grade = event.grade
      work.graded_at = occurred_at
      break
    case 'returned':
      work.status = 'revision'
      work.due_at = event.due_at
      work.grade = work.graded_at = null
      break
  }
}

function issue(db, student, input, at, batch_id = randomUUID()) {
  const completion = input.completion ?? 'solution'
  const work = {
    id: randomUUID(),
    batch_id,
    tutor_id: db.tutor.id,
    student_id: student.id,
    connection_id: student.connection_id ?? null,
    lesson_id: input.lesson_id ?? null,
    completion,
    grading: input.grading ?? (completion === 'check' ? 'auto' : 'pass'),
    maximum: input.maximum == null ? null : String(Number(input.maximum)),
    status: 'assigned',
    assigned_at: at,
    first_submitted_at: null,
    submitted_at: null,
    grade: null,
    graded_at: null,
    archived: false,
    disconnected: false,
    draft: null,
    events: [],
  }
  record(work, 'assigned', work.tutor_id, at, {
    title: input.title.trim(),
    instruction: input.instruction ?? '',
    files: input.files ?? [],
    due_at: input.due_at ?? null,
  })
  db.homework.unshift(work)
  return work
}

function material(db, name, type, data, library = false) {
  const id = randomUUID()
  db.files.set(id, { name, type, data })
  const item = {
    id,
    title: name,
    kind: type === 'text/plain' ? 'link' : type,
    size: data.length,
    library,
    deleted: false,
    uses: [],
    staged: !library,
  }
  db.materials.unshift(item)
  return item
}

function deliver(item, person, lesson, batch_id, at) {
  item.staged = false
  item.uses.unshift({
    id: randomUUID(),
    batch_id,
    student_id: person.id,
    connection_id: person.connection_id ?? null,
    lesson_id: lesson?.id ?? null,
    sent_at: person.connection_id ? at : null,
    closed: false,
    title: item.title,
    homework_id: null,
  })
}

export function seedHomework(db) {
  db.homework = []
  db.materials = []
  db.files ??= new Map()
  db.answerOwners = new Map()
  const date = (hours) => new Date(Date.now() + hours * 3600000).toISOString()
  const link = (title, url) => material(db, title, 'text/plain', Buffer.from(url), true)
  const graph = link('Построение графиков функций', 'https://www.desmos.com/calculator?lang=ru')
  const dictionary = link('Орфографический словарь', 'https://gramota.ru/')
  const geometry = link('Геометрия на координатной плоскости', 'https://www.geogebra.org/geometry')
  link('Подготовка к экзамену. Материалы ФИПИ', 'https://fipi.ru/')
  const [first, ...others] = db.students.filter((s) => s.connection_id && !s.archived_at)
  if (!first) return
  const lesson = db.lessons.find((l) => l.student_id === first.id && l.status === 'planned')
  deliver(geometry, first, lesson, randomUUID(), date(-14))
  deliver(dictionary, first, null, randomUUID(), date(-27))

  const cancelled = issue(
    db,
    first,
    {
      title: 'Площадь трапеции',
      instruction: 'Найди площадь трапеции с основаниями 6 и 12 см и высотой 4 см.',
      due_at: date(60),
    },
    date(-72),
  )
  record(cancelled, 'cancelled', db.tutor.id, date(-47))

  const late = issue(
    db,
    first,
    {
      title: 'Системы линейных уравнений',
      instruction: 'Реши систему x + y = 10, x − y = 4 методом сложения.',
      due_at: date(-6),
    },
    date(-80),
  )
  late.draft = { text: 'Сложим оба уравнения. Получим 2x = 14.', files: [] }

  const past = issue(
    db,
    first,
    {
      title: 'Проценты и скидки',
      grading: 'mark',
      instruction: 'После скидки 20 % рюкзак стоит 2 400 рублей. Сколько он стоил до скидки?',
      due_at: date(-36),
    },
    date(-96),
  )
  record(past, 'submitted', first.account_id, date(-51), { answer: '2400 : 0,8 = 3000 рублей.' })
  record(past, 'graded', db.tutor.id, date(-48), {
    grade: '5',
    comment: 'Верно. Исходная цена — это 100 %.',
  })

  const essay = issue(
    db,
    first,
    {
      title: 'Вводные слова и знаки препинания',
      instruction:
        'Расставь запятые и объясни свой выбор. «К счастью дождь закончился и мы продолжили путь».',
      due_at: date(27),
    },
    date(-40),
  )
  record(essay, 'submitted', first.account_id, date(-19), {
    answer: 'К счастью, дождь закончился и мы продолжили путь.',
  })
  record(essay, 'returned', db.tutor.id, date(-16), {
    due_at: essay.due_at,
    comment: 'Пунктуация верная. Добавь объяснение, почему перед «и» нет запятой.',
  })

  const solution = issue(
    db,
    first,
    {
      title: 'Корни квадратного уравнения',
      grading: 'points',
      maximum: '4',
      instruction: 'Реши уравнение x² − 7x + 12 = 0. Проверь корни подстановкой.',
      due_at: date(12),
    },
    date(-24),
  )
  record(solution, 'submitted', first.account_id, date(-2), {
    answer:
      'Разложим на множители. (x − 3)(x − 4) = 0.\nКорни 3 и 4.\n9 − 21 + 12 = 0 и 16 − 28 + 12 = 0.',
  })
  issue(
    db,
    first,
    {
      title: 'График линейной функции',
      instruction:
        'Построй график y = 2x − 4. Найди точки пересечения с осями и приложи рисунок или запиши координаты.',
      lesson_id: lesson?.id,
      files: [graph.id],
      grading: 'points',
      maximum: '3',
      due_at: date(19),
    },
    date(-5),
  )
  issue(
    db,
    first,
    {
      title: 'Повторить формулы площадей',
      completion: 'check',
      instruction:
        'Повтори формулы площади треугольника, параллелограмма и трапеции. Отметь, когда будешь готов к устному разбору.',
    },
    date(-3),
  )
  for (const [i, person] of others.entries()) {
    const russian = i % 2 === 0
    const work = issue(
      db,
      person,
      {
        title: russian ? 'Чередование гласных в корне' : 'Арифметическая прогрессия',
        instruction: russian
          ? 'Вставь пропущенные буквы и объясни правило. Р..стение, зар..сли, выр..щенный.'
          : 'Первый член прогрессии равен 7, разность равна 3. Найди десятый член.',
        due_at: date(30 + i * 5),
        grading: 'mark',
      },
      date(-22),
    )
    if (i < 2)
      record(work, 'submitted', person.account_id, date(-4), {
        answer: russian
          ? 'Растение, заросли, выращенный. Перед ст и щ пишем а, перед с пишем о.'
          : '7 + 9 × 3 = 34.',
      })
    deliver(russian ? dictionary : graph, person, null, randomUUID(), date(-22))
  }
}

function page(rows, query) {
  const offset = Number(query.get('offset')) || 0
  return rows.slice(offset, offset + (Number(query.get('limit')) || 50))
}

function checkRecipient({ db, fail }, target, lessonId, direct = false) {
  const person = db.students.find((s) => s.id === target.student_id)
  const lesson =
    lessonId &&
    db.lessons.find(
      (l) => l.id === lessonId && l.student_id === person?.id && !l.hidden_at && !l.hidden,
    )
  if (!person || (lessonId && !lesson)) fail(404, 'Получатель или занятие недоступны.', 'not_found')
  if (person.archived_at) fail(409, 'Занятия приостановлены.', 'student_archived')
  if (
    (person.connection_id ?? null) !== target.connection_id ||
    (direct && !lessonId && !person.connection_id)
  )
    fail(409, 'Проверьте подключение ученика.', 'recipient_changed')
  return { person, lesson }
}

function fileResponse({ db, sendFile, fail }, id) {
  const file = db.files.get(id)
  if (!file) fail(404, 'Вложение недоступно.', 'file_unavailable')
  return sendFile(file.data, file.type, file.name)
}

function upload({ db, student, role, headers, body, fail, id }) {
  const answer = role === 'student'
  const max = answer ? 5 : 25
  const prefix = answer ? 'answer' : 'material'
  let name
  try {
    name = decodeURIComponent(headers['x-filename'] ?? '')
  } catch {
    fail(422, 'Проверьте имя файла.', 'material_filename')
  }
  if (!name || name.length > 240 || /[\p{Cc}\\/]/u.test(name))
    fail(422, 'Проверьте имя файла.', 'material_filename')
  if (body.length > max * 1_000_000)
    fail(422, 'Выберите файл до ' + max + ' МБ.', prefix + '_too_large')
  const match = [
    [/\.png$/i, 'image/png', '89504e470d0a1a0a'],
    [/\.jpe?g$/i, 'image/jpeg', 'ffd8ff'],
    [/\.pdf$/i, 'application/pdf', '255044462d'],
  ].find(
    ([extension, , magic]) =>
      extension.test(name) &&
      Buffer.isBuffer(body) &&
      body.subarray(0, magic.length / 2).toString('hex') === magic,
  )
  if (!match) fail(422, 'Выберите исправный PDF, JPEG или PNG.', prefix + '_format')
  const type = match[1]
  if (!answer) return { id: material(db, name, type, body).id }
  const key = id()
  db.files.set(key, { name, type, data: body })
  db.answerOwners.set(key, student.id)
  return { id: key }
}

// Условие работы — самостоятельное основание доступа, даже после отзыва прямой передачи.
function usesFor({ db, role, student }, item) {
  const received = role === 'student'
  const uses = [...item.uses]
  for (const w of db.homework) {
    if (w.status === 'cancelled' || !w.files.includes(item.id)) continue
    uses.push({
      id: w.id,
      batch_id: w.id,
      student_id: w.student_id,
      connection_id: w.connection_id,
      lesson_id: null,
      sent_at: w.connection_id ? w.assigned_at : null,
      closed: false,
      title: item.title,
      homework_id: w.id,
    })
  }
  return uses
    .flatMap(({ connection_id, ...use }) => {
      const person = db.students.find((s) => s.id === use.student_id)
      if (!person) return []
      const lesson = use.lesson_id && db.lessons.find((l) => l.id === use.lesson_id)
      if (
        received &&
        (use.closed ||
          !use.sent_at ||
          student.id !== person.id ||
          !connection_id ||
          student.connection_id !== connection_id ||
          (use.lesson_id && (!lesson || lesson.hidden_at || lesson.student_excluded_at)))
      )
        return []
      return [
        {
          ...use,
          student_id: received ? null : person.id,
          student_name: received ? null : person.name,
          starts_at: lesson?.starts_at ?? null,
        },
      ]
    })
    .sort((a, b) => (b.sent_at ?? '').localeCompare(a.sent_at ?? ''))
}

function listMaterials(ctx) {
  const { db, role, query } = ctx
  const received = role === 'student'
  const scope = query.get('scope')
  const search = query.get('search')?.trim().toLowerCase()
  const filters = ['lesson_id', 'student_id', 'batch_id'].filter((key) => query.has(key))
  const rows = []
  for (const item of db.materials) {
    if (
      item.staged ||
      (scope === 'library' && !item.library) ||
      (query.has('material_id') && query.get('material_id') !== item.id)
    )
      continue
    const uses = usesFor(ctx, item).filter(
      (use) =>
        (scope !== 'sent' || use.sent_at) && filters.every((key) => use[key] === query.get(key)),
    )
    if (!uses.length && (received || filters.length || scope === 'sent')) continue
    if (
      search &&
      !item.title.toLowerCase().includes(search) &&
      !(
        scope === 'sent' &&
        uses.some((u) => (u.title + ' ' + u.student_name).toLowerCase().includes(search))
      )
    )
      continue
    rows.push({
      id: item.id,
      title: received ? uses[0].title : item.title,
      kind: item.kind,
      size: item.size,
      library: !received && item.library,
      deleted: item.deleted,
      tutor_name: received ? db.tutor.name : null,
      uses,
    })
  }
  if (received || scope === 'sent')
    rows.sort((a, b) => b.uses[0].sent_at.localeCompare(a.uses[0].sent_at))
  return page(rows, query)
}

function materials(ctx, itemId, operation, usageId) {
  const { role, student, db, body, method, fail, notice, id, now } = ctx
  const received = role === 'student'
  if (!itemId && method === 'GET') return listMaterials(ctx)
  if (itemId === 'uploads') {
    if (!operation && method === 'POST') return upload(ctx)
    if (received && method === 'GET' && db.answerOwners.get(operation) === student.id)
      return fileResponse(ctx, operation)
    fail(404, 'Вложение недоступно.', 'file_unavailable')
  }
  if (!received && itemId === 'links' && method === 'POST') {
    const url = URL.canParse(body.url) ? new URL(body.url) : null
    if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password)
      fail(422, 'Введите ссылку HTTP или HTTPS без данных для входа.', 'invalid_link')
    return {
      id: material(db, body.title?.trim() || url.href, 'text/plain', Buffer.from(url.href)).id,
    }
  }
  if (!received && itemId === 'send' && method === 'POST') {
    const { person, lesson } = checkRecipient(ctx, body, body.lesson_id, true)
    const { items = [] } = body
    if (!items.length || items.length > 5 || items.length !== new Set(items).size)
      fail(422, 'Выберите от одного до пяти разных материалов.', 'material_batch')
    const files = items.map((key) => db.materials.find((m) => m.id === key && !m.deleted))
    if (files.some((m) => !m)) fail(404, 'Материал недоступен.', 'not_found')
    const batch = id(),
      sent = now()
    for (const file of files) deliver(file, person, lesson, batch, sent)
    if (person.connection_id)
      notice(
        'student',
        'materials',
        {
          id: batch,
          count: items.length,
          lesson_id: lesson?.id ?? null,
          starts_at: lesson?.starts_at ?? null,
        },
        person.id,
      )
    return { id: batch }
  }
  const item = db.materials.find((m) => m.id === itemId && !m.deleted)
  if (!item) fail(404, 'Материал недоступен.', 'not_found')
  if (
    method === 'GET' &&
    operation === 'content' &&
    (!received || usesFor(ctx, item).some((u) => u.id === usageId))
  )
    return fileResponse(ctx, itemId)
  if (received) fail(404, 'Материал недоступен.', 'not_found')
  if (operation === 'library' && method === 'PATCH') {
    item.library = body.library
    if (item.library) {
      item.staged = false
      if (body.title?.trim()) item.title = body.title.trim()
    }
    return { id: itemId }
  }
  if (operation === 'remove' && method === 'POST') {
    const selected = new Set(body.uses)
    const active = item.uses.filter(
      (use) => !use.closed && (body.scope !== 'student' || use.student_id === body.student_id),
    )
    if (
      !['one', 'student', 'everywhere'].includes(body.scope) ||
      (body.scope === 'one' ? selected.size !== 1 : selected.size !== active.length) ||
      [...selected].some((key) => !active.some((u) => u.id === key))
    )
      fail(409, 'Список передач изменился. Проверьте его заново.', 'material_changed')
    if (body.scope === 'everywhere') {
      if (usesFor(ctx, item).some((u) => u.homework_id))
        fail(409, 'Файл используется в выданной работе.', 'attachment_required')
      Object.assign(item, { deleted: true, size: 0, library: false, title: 'Материал удалён' })
      for (const use of item.uses) use.title = item.title
      db.files.delete(item.id)
    }
    for (const use of active) if (selected.has(use.id)) use.closed = true
    return { id: itemId }
  }
}

function homeworkView({ role }, work) {
  const { draft, events, student_id, connection_id, batch_id, disconnected, ...view } = work
  return role === 'student' ? view : { ...view, student_id, connection_id, batch_id, disconnected }
}

function visibleWork({ db, student, role, now }) {
  return db.homework.filter((work) => {
    const person = db.students.find((s) => s.id === work.student_id)
    if (!person) return false
    work.archived = !!person.archived_at
    if (!work.connection_id && person.connection_id && !work.disconnected) {
      if (
        work.status === 'assigned' &&
        (!work.due_at || Date.parse(work.due_at) > Date.parse(now()))
      ) {
        work.connection_id = person.connection_id
        record(work, 'connected', work.tutor_id, now())
      } else work.disconnected = true
    }
    if (work.connection_id) work.disconnected = work.connection_id !== person.connection_id
    return (
      role === 'tutor' ||
      (!!work.connection_id && !work.disconnected && work.student_id === student.id)
    )
  })
}

function listWork(ctx, rows) {
  const { query } = ctx
  const active = query.get('active_only') === 'true'
  const filtered = rows.filter(
    (w) =>
      ['student_id', 'lesson_id', 'batch_id', 'status'].every(
        (key) => !query.has(key) || w[key] === query.get(key),
      ) &&
      (!active ||
        (!w.archived &&
          !w.disconnected &&
          ['assigned', 'submitted', 'revision'].includes(w.status))),
  )
  const due = (w) => (w.due_at ? Date.parse(w.due_at) : Infinity)
  return page(
    filtered.sort((a, b) => due(a) - due(b)),
    query,
  ).map((w) => homeworkView(ctx, w))
}

function checkDue(ctx, due) {
  if (due != null && !(Date.parse(due) > Date.parse(ctx.now())))
    ctx.fail(422, 'Укажите будущий срок или снимите ограничение.', 'invalid_deadline')
}

function filesFor(ctx) {
  const { db, role, student, fail, body } = ctx
  const files = body.files ?? []
  if (!Array.isArray(files) || files.length > 5 || new Set(files).size !== files.length)
    fail(422, 'Допускается до пяти разных вложений.', 'invalid_files')
  if (role === 'student') {
    if (files.some((key) => db.answerOwners.get(key) !== student.id))
      fail(404, 'Вложение недоступно.', 'file_unavailable')
  } else {
    if (!body.title?.trim() || (!body.instruction?.trim() && !files.length))
      fail(422, 'Добавьте название и условие или вложение.', 'missing_instruction')
    const items = files.map((key) => db.materials.find((m) => m.id === key && !m.deleted))
    if (items.some((item) => !item)) fail(404, 'Вложение недоступно.', 'file_unavailable')
    for (const item of items) item.staged = false
  }
  return files
}

function notifyWork({ notice }, work, previous = 0) {
  if (!work.connection_id || work.disconnected) return
  const fields = { homework_id: work.id, due_at: work.due_at }
  for (const e of work.events.slice(previous)) {
    notice(
      e.kind === 'submitted' ? 'tutor' : 'student',
      'homework_' + e.kind,
      fields,
      work.student_id,
    )
  }
}

function assign(ctx) {
  const { db, body, id, now, fail } = ctx
  const { recipients = [], lesson_id, completion = 'solution', maximum } = body
  const grading = body.grading ?? (completion === 'check' ? 'auto' : 'pass')
  if (
    !recipients.length ||
    recipients.length > 100 ||
    (lesson_id && recipients.length !== 1) ||
    new Set(recipients.map((r) => r.student_id)).size !== recipients.length
  )
    fail(422, 'Проверьте список получателей.', 'invalid_recipients')
  if (
    !['check', 'solution'].includes(completion) ||
    !['pass', 'auto', 'points', 'mark'].includes(grading) ||
    (completion === 'check' && grading !== 'auto') ||
    (grading === 'points'
      ? !(Number(maximum) > 0) || !Number.isInteger(maximum * 2)
      : maximum != null)
  )
    fail(422, 'Проверьте способ и шкалу оценки.', 'invalid_scale')
  const targets = recipients.map((r) => checkRecipient(ctx, r, lesson_id).person)
  checkDue(ctx, body.due_at)
  filesFor(ctx)
  const batch_id = id(),
    at = now()
  for (const person of targets) notifyWork(ctx, issue(db, person, body, at, batch_id))
  return { batch_id }
}

function changeWork(ctx, work, operation) {
  const { body, fail, now, profile } = ctx
  const previous = work.events.length
  if (work.archived) fail(409, 'Занятия приостановлены.', 'student_archived')
  if (work.disconnected) fail(409, 'Подключение завершено.', 'connection_closed')
  if (body.version !== work.version)
    fail(409, 'Задание изменилось. Проверьте актуальную версию.', 'homework_changed')
  const review = operation === 'grade' || operation === 'return'
  if (work.status === 'cancelled' || (work.status === 'graded' && !review))
    fail(409, 'Задание уже закрыто.', 'homework_closed')
  if (
    review &&
    ((operation === 'return' && !work.connection_id) ||
      (work.connection_id && !['submitted', 'graded'].includes(work.status)))
  )
    fail(409, 'Нет решения для проверки.', 'missing_submission')
  const at = now()
  const actor = profile.id
  const comment = body.comment?.trim() || null
  const due_at = body.due_at ?? null
  switch (operation) {
    case 'draft':
    case 'submit': {
      if (work.due_at && Date.parse(at) >= Date.parse(work.due_at))
        fail(409, 'Срок сдачи истёк.', 'deadline_passed')
      const text = body.text ?? ''
      const files = filesFor(ctx)
      if (work.completion === 'check') {
        if (operation === 'draft' || text || files.length)
          fail(422, 'Достаточно отметки о выполнении.', 'check_only')
      } else if (operation === 'submit' && !text.trim() && !files.length)
        fail(422, 'Добавьте решение или вложение.', 'missing_solution')
      if (operation === 'draft') {
        work.draft = { text, files }
        return { version: work.version }
      }
      record(work, 'submitted', actor, at, { answer: text, files })
      break
    }
    case 'content':
      if (work.status !== 'assigned')
        fail(409, 'Условие задания уже нельзя изменить.', 'homework_started')
      record(work, 'edited', actor, at, {
        files: filesFor(ctx),
        title: body.title.trim(),
        instruction: body.instruction ?? '',
      })
      break
    case 'deadline':
      checkDue(ctx, due_at)
      record(work, 'deadline', actor, at, { due_at })
      break
    case 'cancel':
      record(work, 'cancelled', actor, at)
      break
    case 'return':
      checkDue(ctx, due_at)
      record(work, 'returned', actor, at, { comment, due_at })
      break
    case 'grade': {
      const n = Number(body.grade)
      const valid =
        work.grading === 'points'
          ? n >= 0 && n <= Number(work.maximum) && Number.isInteger(n * 2)
          : work.grading === 'mark'
            ? [1, 2, 3, 4, 5].includes(n)
            : [0, 1].includes(n)
      if (!valid || body.grade == null || body.grade === '')
        fail(422, 'Оценка не соответствует шкале.', 'invalid_grade')
      record(work, 'graded', actor, at, { comment, grade: String(n) })
      break
    }
  }
  notifyWork(ctx, work, previous)
  return { version: work.version }
}

export async function homework(ctx) {
  const { path, role, method, fail } = ctx
  const match =
    /^\/api\/(student\/)?(materials|homework)(?:\/([^/]+))?(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(path)
  if (!match) return
  const [, prefix, section, key, operation, file] = match
  const learner = role === 'student'
  if (learner !== !!prefix) fail(403, 'Этот раздел доступен другой роли.', 'denied')
  if (section === 'materials') {
    visibleWork(ctx)
    return materials(ctx, key, operation, file)
  }
  if (!key && method === 'POST' && !learner) return assign(ctx)
  const rows = visibleWork(ctx)
  if (!key && method === 'GET') return listWork(ctx, rows)
  const row = rows.find((w) => w.id === key)
  if (!row) fail(404, 'Задание недоступно.', 'homework_unavailable')
  if (!operation && method === 'GET') {
    const work = homeworkView(ctx, row)
    const { events, draft } = row
    if (!learner) return { work, events }
    const start = events.findIndex((e) => e.kind === 'connected')
    return { work, events: events.slice(Math.max(start, 0)), draft }
  }
  if (operation === 'files' && method === 'GET' && file) {
    if (
      (row.files.includes(file) && (!learner || row.status !== 'cancelled')) ||
      row.events.some((e) => e.kind === 'submitted' && e.files.includes(file)) ||
      (learner && row.draft?.files.includes(file))
    )
      return fileResponse(ctx, file)
    fail(404, 'Вложение недоступно.', 'file_unavailable')
  }
  const methods = learner
    ? { submit: 'POST', draft: 'PUT' }
    : { content: 'PUT', deadline: 'PUT', grade: 'POST', cancel: 'POST', return: 'POST' }
  if (!file && methods[operation] === method) return changeWork(ctx, row, operation)
}
