// Only for the local preview. The authoring bank and issued snapshots have separate lifetimes.
import { createHash, randomUUID as id } from 'node:crypto'
import { runnerImport } from 'vite'
import { variantQuestions, variantTemplates as templates } from './exam-variants.mjs'

const {
  module: { answerValid },
} = await runnerImport('./src/features/assessments/model.ts', { configFile: false })

function question(text, keys = [], options = [], kind = 'short', max_points = 1) {
  return {
    title: null,
    kind,
    keys,
    options,
    manual: ['free', 'file'].includes(kind),
    max_points,
    blocks: [{ kind: 'text', value: text }],
  }
}
function external({ id, content, source, keys = [], ...origin }) {
  const spec = templates.find((t) => t.revision === origin.template)
  const written = spec.written.includes(origin.position)
  return {
    ...question(content, keys, [], written ? 'free' : 'short', spec.maxima[origin.position - 1]),
    title: 'Задание ' + origin.position,
    manual: written || !keys.length,
    external_id: id,
    origin: {
      ...origin,
      source: 'Демоверсия',
      url: source,
    },
  }
}
function unique(items) {
  return new Set(items).size === items.length
}
function complete({ kind, blocks, keys, options }) {
  if (!blocks.some((b) => b.value.trim()) || !unique(keys) || keys.some((k) => !k.trim()))
    return false
  if (kind === 'single' || kind === 'multiple')
    return (
      options.length >= 2 &&
      unique(options) &&
      options.every((v) => v.trim()) &&
      keys.every((k) => options.includes(k)) &&
      (kind !== 'single' || keys.length <= 1)
    )
  return !options.length && (kind === 'short' || !keys.length)
}
function publish(db, doc, entryId = id()) {
  const incomplete = [],
    duplicates = [],
    seen = new Set()
  doc.cards.forEach((card, i) => {
    if (!complete(card)) incomplete.push(i + 1)
    const source = card.bank_version_id || card.external_id
    if (source && seen.has(source)) duplicates.push(i + 1)
    seen.add(source)
  })
  const entry = {
    title: '',
    tags: [],
    instruction: '',
    subject: null,
    kind: 'test',
    duration: null,
    exam_revision: null,
    ...doc,
    id: entryId,
    version_id: id(),
    count: doc.cards.length,
    ready: !!doc.cards.length && !incomplete.length,
    incomplete,
    duplicates,
  }
  db.versions.set(entry.version_id, entry)
  db.bank = [entry, ...db.bank.filter((e) => e.id !== entryId)]
  return entry
}
function issueFor(db, entry, student_id, issued_at, settings = {}, batch_id = id()) {
  const { version_id, title, instruction, count, exam_revision } = entry
  const issue = {
    id: id(),
    student_id,
    connection_id: db.students.find((s) => s.id === student_id)?.connection_id,
    batch_id,
    version_id,
    title,
    instruction,
    count,
    exam_revision,
    issued_at,
    limit: settings.limit ?? 1,
    duration: settings.duration ?? entry.duration,
    lesson_id: settings.lesson_id ?? null,
    due_at: settings.due_at ?? null,
    cancelled_at: null,
    corrected_at: null,
    archived: false,
    revision: 1,
    attempt_count: 0,
    needs_review: false,
    active_attempt: null,
    best: null,
    cards: structuredClone(db.corrected.get(version_id) ?? entry.cards),
    attempts: [],
  }
  db.issues.unshift(issue)
  return issue
}
function start(issue, at) {
  const run = {
    id: id(),
    number: ++issue.attempt_count,
    started_at: at,
    deadline: null,
    submitted_at: null,
    stopped_at: null,
    comment: null,
    answers: {},
    grades: {},
    score: null,
    pending: 0,
    earned: 0,
    max_points: issue.cards.reduce((s, c) => s + c.max_points, 0),
    percent: null,
    graded_at: null,
    revision: 1,
  }
  issue.attempts.push(run)
  issue.active_attempt = run.id
  adjustDeadline(
    issue,
    run,
    issue.duration ? new Date(Date.parse(at) + issue.duration * 60000).toISOString() : null,
  )
  return run
}
// Changes to duration apply to future attempts only.
const timers = new WeakMap()
function adjustDeadline(issue, run, timer) {
  if (timer !== undefined) timers.set(run, timer)
  const due = [issue.due_at, timers.get(run)].filter(Boolean)
  run.deadline = due.length ? new Date(Math.min(...due.map(Date.parse))).toISOString() : null
}
// Mirror assessments/domain/grading.py, without floating-point rounding.
function comparable(value, mode) {
  const text = value.trim().toLowerCase()
  if ((mode === 'multi' || mode === 'digits') && /^\d+$/.test(text))
    return [...text].sort().join('')
  if ((mode != null && mode !== 'number') || !/^[+−-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text))
    return text
  const numeric = text.replace('−', '-').replace(',', '.')
  if (!mode) return numeric
  const [whole, fraction = ''] = numeric.replace(/^[+-]/, '').split('.')
  const integer = whole.replace(/^0+/, '') || '0'
  const decimal = fraction.replace(/0+$/, '')
  const sign = numeric.startsWith('-') && (integer !== '0' || decimal) ? '-' : ''
  return sign + integer + (decimal ? '.' + decimal : '')
}
function automatic(card, answer) {
  if (!answer) return 0
  if (card.manual || !card.keys.length || ['free', 'file'].includes(card.kind)) return null
  const normalize = (s) => comparable(s, card.origin?.mode)
  const correct =
    card.kind === 'short'
      ? card.keys.some((k) => normalize(k) === normalize(answer.text))
      : answer.selected.length === card.keys.length &&
        answer.selected.every((v) => card.keys.includes(v))
  return correct ? card.max_points : 0
}
function record(run, pos, points, at, manual = false, comment = null) {
  const history = run.grades[pos]?.history ?? []
  history.push({ at, points, manual, comment })
  run.grades[pos] = { points, manual, comment, history }
}
function totals(issue, run, at) {
  const grades = Object.values(run.grades)
  run.pending = grades.filter((g) => g.points === null).length
  run.earned = grades.reduce((sum, g) => sum + (g.points ?? 0), 0)
  run.score = run.pending ? null : run.earned
  run.percent = run.pending ? null : Number(((100 * run.score) / run.max_points).toFixed(2))
  run.graded_at = run.pending ? null : at
  run.revision++
  const scores = issue.attempts.map((a) => a.score).filter((s) => s !== null)
  issue.best = scores.length ? Math.max(...scores) : null
  issue.needs_review = issue.attempts.some((a) => a.pending > 0)
}
function finish(issue, run, at) {
  run.submitted_at = at
  issue.active_attempt = null
  issue.cards.forEach((card, i) => record(run, i + 1, automatic(card, run.answers[i + 1]), at))
  totals(issue, run, at)
}
export function seedAssessments(db) {
  db.issues = []
  db.bank = []
  db.versions = new Map()
  db.corrected = new Map()
  db.examQuestions = variantQuestions()
  const math = 'Математика',
    lang = 'Русский язык'
  const card = publish(db, {
    kind: 'card',
    title: 'Вычитание дробей',
    subject: math,
    tags: ['Дроби'],
    cards: [
      question(
        'Найдите значение выражения $\\dfrac{5}{6} - \\dfrac{1}{3}$ и запишите ответ десятичной дробью.',
        ['0,5'],
      ),
    ],
  })
  const mathTest = publish(db, {
    title: 'Действия с дробями',
    instruction:
      'Решите задания без калькулятора. Ответы можно сохранить и проверить перед сдачей.',
    subject: math,
    tags: ['Дроби', 'ОГЭ'],
    cards: [
      { ...card.cards[0], bank_version_id: card.version_id },
      question('Вычислите $\\dfrac{5}{8}+\\dfrac{1}{8}$.', ['0,75', '0.75']),
      question('Найдите $\\dfrac{1}{3}$ от 120.', ['40'], ['30', '40', '60', '90'], 'single'),
      question(
        'Какие дроби равны $\\dfrac{1}{2}$?',
        ['2/4', '4/8'],
        ['1/3', '2/4', '4/8', '3/5'],
        'multiple',
      ),
      question('Вычислите $\\dfrac{5}{7}\\cdot 14$.', ['10']),
      question('Вычислите $\\dfrac{1}{2}+\\dfrac{3}{2}$.', ['2']),
    ],
  })
  const russian = publish(db, {
    title: 'Средства выразительности',
    subject: lang,
    tags: ['ЕГЭ', 'Анализ текста'],
    instruction: 'Для последнего задания достаточно двух предложений.',
    cards: [
      question(
        'Какое средство выразительности использовано в строке «Туман укрыл город одеялом»?',
        ['Метафора'],
        ['Эпитет', 'Гипербола', 'Метафора'],
        'single',
      ),
      question(
        'Объясните, как образ одеяла помогает представить утренний город.',
        [],
        [],
        'free',
        2,
      ),
    ],
  })
  publish(db, {
    title: 'График линейной функции',
    subject: math,
    tags: ['Алгебра'],
    cards: [
      question(
        'Постройте график $y=2x-3$. Отметьте точки пересечения с осями и приложите фотографию решения.',
        [],
        [],
        'file',
        3,
      ),
    ],
  })
  publish(db, {
    kind: 'card',
    title: 'Правописание приставок',
    subject: lang,
    tags: ['Орфография'],
    cards: [
      question('Вставьте пропущенную букву и запишите слово целиком. «Подняться на пр..горок».', [
        'пригорок',
      ]),
    ],
  })
  const student = db.students[0]
  if (!student) return
  const when = (minutes) => new Date(Date.now() + minutes * 60000).toISOString()
  const prior = issueFor(db, mathTest, student.id, when(-4500))
  const checked = start(prior, when(-4200))
  const text = (text) => ({ text, files: [], selected: [] })
  const choice = (...selected) => ({ text: null, files: [], selected })
  checked.answers = {
    1: text('0.4'),
    2: text('0,75'),
    3: choice('40'),
    4: choice('4/8', '2/4'),
    5: text('10'),
    6: text('2'),
  }
  finish(prior, checked, when(-4185))
  const pending = issueFor(db, russian, student.id, when(-1450))
  const review = start(pending, when(-63))
  review.answers = {
    1: choice('Метафора'),
    2: text('Туман кажется плотным и мягким. Город словно спит, укрывшись от утреннего холода.'),
  }
  finish(pending, review, when(-50))
  issueFor(db, mathTest, student.id, when(-15), { duration: 20, limit: 2, due_at: when(4300) })
}

function notify(ctx, issue, event) {
  const role = event === 'submitted' ? 'tutor' : 'student'
  ctx.notice(
    role,
    'assessment_' + event,
    { assessment_id: issue.id, due_at: issue.due_at },
    issue.student_id,
  )
}
function changed({ fail }) {
  fail(409, 'Данные изменились. Проверьте текущую версию.', 'assessment_changed')
}
function missing({ fail }) {
  fail(404, 'Тест или материал недоступен.', 'assessment_not_found')
}
function page(items, q) {
  const start = Number(q.get('offset') || 0)
  return items.slice(start, start + Number(q.get('limit') || 50))
}
function exams(ctx, revision, action) {
  const { db, query, method, body, fail } = ctx
  if (!action && method === 'GET') {
    if (revision === 'templates') return templates
    if (revision === 'ru-2027') return templates.find((item) => item.revision === revision)
    return
  }
  const spec = templates.find((t) => t.revision === revision)
  if (!spec) fail(409, 'Проверьте шаблон варианта.', 'invalid_exam')
  const candidates = db.examQuestions.filter((q) => q.template === revision)
  if (action === 'questions' && method === 'GET') {
    const pos = Number(query.get('position'))
    const limit = Number(query.get('limit') ?? 50)
    const offset = Number(query.get('offset') ?? 0)
    if (
      !Number.isInteger(offset) ||
      offset < 0 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      fail(422, 'Проверьте параметры страницы.', 'invalid_exam')
    if (query.has('position') && (!Number.isInteger(pos) || pos < 1 || pos > 27))
      fail(422, 'Проверьте номер задания.', 'invalid_exam')
    if (pos > spec.maxima.length) fail(409, 'Проверьте номер задания.', 'invalid_exam')
    return page(
      candidates.filter((q) => !pos || pos === q.position),
      query,
    ).map(({ keys, ...item }) => item)
  }
  if (action !== 'assemble' || method !== 'POST') return
  if (
    !Array.isArray(body.questions) ||
    !body.questions.length ||
    body.questions.length > 27 ||
    (body.full !== undefined && typeof body.full !== 'boolean')
  )
    fail(422, 'Проверьте выбранные задания.', 'invalid_exam')
  const rows = body.questions.map((key) => candidates.find((q) => q.id === key))
  const full = body.full ?? true
  if (
    rows.includes(undefined) ||
    !unique(rows.map((q) => q.position)) ||
    (full && rows.length !== spec.maxima.length)
  )
    fail(409, 'Выберите по одному заданию для каждого номера.', 'invalid_exam')
  for (const group of spec.groups) {
    const members = rows.filter((q) => group.includes(q.position))
    if (members.some((q) => !q.passage || q.passage !== members[0].passage))
      fail(409, 'Проверьте общий текст заданий.', 'invalid_exam')
  }
  const doc = publish(db, {
    subject: spec.subject,
    title: [
      !full && revision === 'ru-2027' ? null : spec.exam,
      spec.subject,
      full ? spec.year : 'Тренировка',
    ]
      .filter(Boolean)
      .join(' · '),
    tags: [spec.exam],
    instruction: 'Демонстрационная подборка авторских заданий.',
    exam_revision: revision,
    duration: full ? spec.minutes : null,
    cards: rows.sort((a, b) => a.position - b.position).map(external),
  })
  return { id: doc.id }
}
function validPoints(points, max = 100000) {
  return Number.isFinite(points) && Number.isInteger(2 * points) && points >= 0 && points <= max
}
function resolveCard(ctx, raw) {
  const { db, fail } = ctx
  if (raw.bank_version_id) {
    const entry = db.versions.get(raw.bank_version_id)
    if (entry?.kind !== 'card' || !entry.ready || !db.bank.some((e) => e.id === entry.id))
      missing(ctx)
    return { ...entry.cards[0], bank_version_id: entry.version_id }
  }
  if (raw.external_id) {
    const q = db.examQuestions.find((q) => q.id === raw.external_id)
    if (!q) missing(ctx)
    return external(q)
  }
  const card = { ...question('', [], [], 'free'), ...raw }
  if (!validPoints(card.max_points) || !card.max_points)
    fail(422, 'Проверьте шаг и максимум баллов.', 'invalid_points')
  for (const { kind, value } of card.blocks) {
    if (['image', 'file'].includes(kind) && (!db.files.has(value) || db.answerOwners?.has(value)))
      fail(409, 'Проверьте доступность файлов.', 'assessment_file')
    if (
      kind === 'link' &&
      value &&
      (!URL.canParse(value) ||
        !['https:', 'http:'].includes(new URL(value).protocol) ||
        new URL(value).username)
    )
      fail(422, 'Проверьте ссылку или вложение.', 'invalid_block')
  }
  return card
}
function assign(ctx, entry) {
  const { db, body, fail, now } = ctx
  const at = now()
  if (body.version_id !== entry.version_id) changed(ctx)
  if (entry.kind !== 'test' || !entry.ready)
    fail(422, 'Заполните тест и все незавершённые карточки.', 'assessment_incomplete')
  if (body.due_at && Date.parse(body.due_at) <= Date.parse(at))
    fail(409, 'Время на выполнение закончилось.', 'assessment_expired')
  const valid = ({ student_id, connection_id }) => {
    const pupil = db.students.find((s) => s.id === student_id)
    if (!connection_id || pupil?.connection_id !== connection_id || pupil.archived_at) return false
    if (!body.lesson_id) return true
    const lesson = db.lessons.find((l) => l.id === body.lesson_id && l.student_id === student_id)
    return (
      lesson &&
      !lesson.hidden &&
      !lesson.hidden_at &&
      !lesson.student_excluded_at &&
      (lesson.assignment_connection_id === undefined ||
        lesson.assignment_connection_id === connection_id) &&
      (!pupil.connected_at || Date.parse(lesson.ends_at) > Date.parse(pupil.connected_at))
    )
  }
  if (
    !body.recipients.length ||
    body.recipients.length > 100 ||
    !unique(body.recipients.map((r) => r.student_id)) ||
    !body.recipients.every(valid)
  )
    fail(409, 'Проверьте получателей и связь с занятием.', 'assessment_recipient')
  const batch = id()
  for (const r of body.recipients)
    notify(ctx, issueFor(db, entry, r.student_id, at, body, batch), 'assigned')
  return { id: batch }
}
function bank(ctx, key, action) {
  const { db, query, method, body, fail } = ctx
  const entry = db.bank.find((item) => item.id === key)
  if (key && !entry) missing(ctx)
  if (action === 'assign' && method === 'POST') return assign(ctx, entry)
  if (action) return
  if (method === 'GET') {
    if (entry) return entry
    const search = (query.get('search') ?? '').toLowerCase()
    const matches = (e) =>
      ['kind', 'subject'].every((k) => !query.get(k) || query.get(k) === e[k]) &&
      (!query.get('tag') || e.tags.includes(query.get('tag'))) &&
      e.title.toLowerCase().includes(search)
    return page(db.bank.filter(matches), query).map(({ cards, instruction, ...summary }) => summary)
  }
  if (method === 'DELETE' && entry) {
    if (query.get('version_id') !== entry.version_id) changed(ctx)
    db.bank = db.bank.filter((e) => e !== entry)
    return { id: key }
  }
  if ((method === 'POST' && !entry) || (method === 'PUT' && entry)) {
    if (
      entry &&
      (entry.version_id !== body.version_id || entry.kind !== body.kind || entry.exam_revision)
    )
      changed(ctx)
    if (body.kind === 'card' && body.cards.length !== 1)
      fail(422, 'В записи банка нужна одна карточка.', 'invalid_card_count')
    const doc = publish(db, { ...body, cards: body.cards.map((c) => resolveCard(ctx, c)) }, key)
    return { id: doc.id }
  }
}
function corrections(ctx) {
  const { db, method, query, body, now } = ctx
  const source = method === 'GET' ? query.get('source') : body.source
  const candidates = db.issues.filter(
    (issue) =>
      !issue.cancelled_at &&
      !issue.archived &&
      issue.cards.some((c) => c.bank_version_id === source),
  )
  if (method === 'GET')
    return candidates.map((issue) => ({
      issue_id: issue.id,
      version_id: issue.version_id,
      started: !!issue.attempt_count,
      positions: issue.cards.flatMap((c, i) => (c.bank_version_id === source ? [i + 1] : [])),
    }))
  if (method !== 'POST') return
  const old = db.versions.get(source),
    fixed = db.versions.get(body.replacement)
  if (
    old?.kind !== 'card' ||
    !fixed?.ready ||
    old.id !== fixed.id ||
    old === fixed ||
    old.cards[0].origin ||
    fixed.cards[0].origin
  )
    changed(ctx)
  const versions = new Map(),
    results = {}
  for (const { issue_id, version_id, position } of body.targets) {
    const issue = candidates.find((i) => i.id === issue_id)
    if (!issue) results[issue_id] = 'unavailable'
    else if (issue.attempt_count) results[issue_id] = 'started'
    else if (
      issue.version_id !== version_id ||
      issue.exam_revision ||
      issue.cards[position - 1]?.bank_version_id !== source
    )
      results[issue_id] = 'changed'
    else {
      const key = version_id + ':' + position
      if (!versions.has(key)) {
        const version = structuredClone(db.versions.get(version_id))
        version.version_id = id()
        version.cards[position - 1] = { ...fixed.cards[0], bank_version_id: fixed.version_id }
        versions.set(key, version)
        db.versions.set(version.version_id, version)
      }
      const version = versions.get(key)
      issue.version_id = version.version_id
      issue.cards = structuredClone(version.cards)
      issue.corrected_at = now()
      issue.revision++
      results[issue_id] = 'updated'
      notify(ctx, issue, 'corrected')
    }
  }
  return { id: id(), results }
}
function recheck(ctx) {
  const { db, path, body, fail, now } = ctx
  const { version_id, position, keys } = body
  const current = db.corrected.get(version_id) ?? db.versions.get(version_id)?.cards
  if (!current) missing(ctx)
  const card = { ...current[position - 1], keys }
  if (!card.kind || card.manual || card.origin || !keys.length || !complete(card))
    fail(422, 'Ключ не соответствует карточке.', 'invalid_key')
  const items = [],
    changes = []
  const affected = db.issues.filter((i) => i.version_id === version_id && !i.cancelled_at)
  for (const issue of affected) {
    for (const run of issue.attempts.filter((a) => a.submitted_at)) {
      const { manual, points: before } = run.grades[position]
      const after = manual ? before : automatic(card, run.answers[position])
      items.push({
        issue_id: issue.id,
        attempt_id: run.id,
        revision: run.revision,
        before,
        after,
        manual,
      })
      if (before !== after) changes.push({ issue, run, after })
    }
  }
  const token = createHash('sha256')
    .update(JSON.stringify([version_id, position, keys, current, items]))
    .digest('hex')
  if (path.endsWith('/preview')) return { items, token }
  if (token !== body.token) changed(ctx)
  db.corrected.set(version_id, current.with(position - 1, card))
  for (const issue of db.issues)
    if (issue.version_id === version_id) issue.cards[position - 1] = structuredClone(card)
  const at = now()
  for (const { issue, run, after } of changes) {
    record(run, position, after, at)
    totals(issue, run, at)
    if (!run.pending) notify(ctx, issue, 'graded')
  }
  return { id: version_id }
}

function submitted(ctx, issue, run, at) {
  finish(issue, run, at)
  notify(ctx, issue, 'submitted')
  if (!run.pending) notify(ctx, issue, 'graded')
}
function refresh(ctx, issue, at) {
  const pupil = ctx.db.students.find((s) => s.id === issue.student_id)
  issue.archived =
    !pupil?.connection_id || pupil.connection_id !== issue.connection_id || !!pupil.archived_at
  const active = issue.attempts.find((a) => a.id === issue.active_attempt)
  if (active?.deadline && Date.parse(active.deadline) <= Date.parse(at) && !issue.cancelled_at)
    submitted(ctx, issue, active, active.deadline)
}
function describe(issue, student, detail) {
  const { cards, attempts, connection_id, ...view } = issue
  if (student) {
    view.student_id = null
    view.batch_id = null
  }
  if (detail) {
    view.cards = student
      ? attempts.length && !issue.cancelled_at
        ? cards.map(({ title, kind, blocks, options, max_points, origin }) => ({
            title,
            kind,
            blocks,
            options,
            max_points,
            origin,
          }))
        : []
      : cards
    view.attempts = student
      ? attempts
      : attempts.map((a) => (a.submitted_at ? a : { ...a, answers: {} }))
  }
  return structuredClone(view)
}
function file(ctx, issue, key, student) {
  const block =
    (!student || (issue.attempt_count && !issue.cancelled_at)) &&
    issue.cards.some((c) =>
      c.blocks.some((b) => ['file', 'image'].includes(b.kind) && b.value === key),
    )
  const answer = issue.attempts.some(
    (a) =>
      (student || a.submitted_at) && Object.values(a.answers).some((x) => x.files?.includes(key)),
  )
  const data = ctx.db.files.get(key)
  if (!data || (!block && !answer)) missing(ctx)
  return ctx.sendFile(data.data, data.type, data.name)
}
function validPaths(card, paths) {
  if (!Array.isArray(paths) || paths.length > 2000) return false
  if (!paths.length) return true
  if (card.kind !== 'free' || card.origin?.template !== 'oge-math' || card.origin.position !== 22)
    return false
  let count = 0
  return paths.every((stroke) => {
    if (!Array.isArray(stroke) || !stroke.length || stroke.length > 10000) return false
    count += stroke.length
    return (
      count <= 40000 &&
      stroke.every(
        (point) =>
          Array.isArray(point) &&
          point.length === 2 &&
          point.every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
      )
    )
  })
}
function validAnswer(card, { text = '', selected = [], files = [], paths = [], theme }) {
  if (text != null && (typeof text !== 'string' || text.length > 50000)) return false
  if (
    !Array.isArray(selected) ||
    !Array.isArray(files) ||
    !unique(selected) ||
    !unique(files) ||
    selected.length > 50 ||
    files.length > 5
  )
    return false
  if (!validPaths(card, paths)) return false
  const count = card.origin?.themes?.length
  if (count ? !Number.isInteger(theme) || theme < 0 || theme > 2 || theme >= count : theme != null)
    return false
  return (
    selected.every((s) => card.options.includes(s)) &&
    answerValid(card.kind, { text, selected, files, paths, theme }, card.origin)
  )
}
function grade(ctx, issue, run, at) {
  const { body, fail } = ctx
  const { revision, position, comment, points } = body
  if (!run?.submitted_at || issue.cancelled_at)
    fail(409, 'Действие недоступно для этой попытки.', 'attempt_closed')
  if (run.revision !== revision) changed(ctx)
  if (position == null) {
    run.comment = comment ?? null
    run.revision++
  } else {
    const card = issue.cards[position - 1]
    if (
      !card ||
      !validPoints(points, card.max_points) ||
      (card.origin && !Number.isInteger(points))
    )
      fail(422, 'Проверьте шаг и максимум баллов.', 'invalid_points')
    record(run, position, points, at, true, comment)
    totals(issue, run, at)
    if (!run.pending) notify(ctx, issue, 'graded')
  }
  return { id: run.id }
}
function issues(ctx, [key, action, runId, operation, index], student) {
  const { db, query, method, body, now, fail } = ctx
  const at = now()
  const rows = db.issues.filter(
    (i) =>
      !student ||
      (i.student_id === ctx.student.id && i.connection_id === ctx.student.connection_id),
  )
  for (const item of rows) refresh(ctx, item, at)
  const expired = (due) => due && Date.parse(due) <= Date.parse(at)
  if (!key && method === 'GET') {
    const filtered = rows.filter((i) => {
      if (!student && ['student_id', 'batch_id'].some((k) => query.get(k) && query.get(k) !== i[k]))
        return false
      if (query.get('attention_only') !== 'true') return true
      if (i.archived || i.cancelled_at) return false
      return student ? i.active_attempt || (!i.attempt_count && !expired(i.due_at)) : i.needs_review
    })
    return page(filtered, query).map((i) => describe(i, student, false))
  }
  const issue = rows.find((i) => i.id === key)
  if (!issue) missing(ctx)
  if (!action && method === 'GET') return describe(issue, student, true)
  if (action === 'files' && method === 'GET') return file(ctx, issue, runId, student)
  const active = issue.attempts.find((a) => a.id === issue.active_attempt)
  if (!student && method === 'POST' && action === 'cancel') {
    if (!issue.cancelled_at) {
      if (active) {
        active.stopped_at = at
        active.revision++
        issue.active_attempt = null
      }
      issue.cancelled_at = at
      issue.revision++
      notify(ctx, issue, 'cancelled')
    }
    return { id: key }
  }
  if (!student && method === 'POST' && action === 'attempts' && operation === 'grade')
    return grade(
      ctx,
      issue,
      issue.attempts.find((a) => a.id === runId),
      at,
    )
  if (issue.archived || issue.cancelled_at)
    fail(409, 'Работа приостановлена или отменена.', 'assessment_closed')
  if (!student && action === 'limits' && method === 'PUT') {
    if (body.revision !== issue.revision) changed(ctx)
    if (body.limit < issue.limit || body.limit > 100)
      fail(422, 'Лимит можно увеличить до ста попыток.', 'invalid_attempt_limit')
    if (expired(body.due_at)) fail(409, 'Время на выполнение закончилось.', 'assessment_expired')
    issue.limit = body.limit
    issue.duration = body.duration
    issue.due_at = body.due_at
    issue.revision++
    for (const run of issue.attempts) adjustDeadline(issue, run)
    return { id: key }
  }
  if (!student) return
  if (action === 'start' && method === 'POST') {
    if (active) return { id: active.id }
    if (expired(issue.due_at)) fail(409, 'Время на выполнение закончилось.', 'assessment_expired')
    if (issue.attempt_count >= issue.limit)
      fail(409, 'Все попытки использованы.', 'attempts_exhausted')
    return { id: start(issue, at).id }
  }
  if (action !== 'attempts') return
  if (!active || active.id !== runId)
    fail(409, 'Действие недоступно для этой попытки.', 'attempt_closed')
  if (operation === 'answers' && method === 'PUT') {
    if (active.revision !== body.revision) changed(ctx)
    const card = issue.cards[Number(index) - 1]
    if (!card || String(Number(index)) !== index)
      fail(422, 'Такого номера в тесте нет.', 'invalid_position')
    const answer = body.answer
    if (answer) {
      if (!validAnswer(card, answer))
        fail(422, 'Ответ не соответствует типу вопроса.', 'invalid_answer')
      if (
        answer.files?.some(
          (key) =>
            !db.files.has(key) ||
            (db.answerOwners && db.answerOwners.get(key) !== issue.student_id),
        )
      )
        fail(409, 'Проверьте доступность файлов.', 'assessment_file')
      active.answers[index] = { text: null, selected: [], files: [], ...answer }
    } else delete active.answers[index]
    active.revision++
    return { id: runId }
  }
  if (operation === 'submit' && method === 'POST') {
    if (!body.allow_empty && Object.keys(active.answers).length < issue.count)
      fail(409, 'Остались вопросы без ответа. Подтвердите сдачу с пропусками.', 'missing_answers')
    submitted(ctx, issue, active, at)
    return { id: runId }
  }
}

export async function assessments(ctx) {
  const { path, role, method, fail } = ctx
  if (
    !/^\/api\/(?:assessments|assessment-corrections|assessment-rechecks|exams|(?:student\/)?test-issues)(?:\/|$)/.test(
      path,
    )
  )
    return
  const student = path.startsWith('/api/student/')
  if (role !== (student ? 'student' : 'tutor'))
    fail(403, 'Этот раздел недоступен для текущей роли.')
  const [resource, ...params] = path
    .slice(student ? '/api/student/'.length : '/api/'.length)
    .split('/')
  switch (resource) {
    case 'assessments':
      return bank(ctx, ...params)
    case 'exams':
      return exams(ctx, ...params)
    case 'assessment-corrections':
      return corrections(ctx)
    case 'assessment-rechecks':
      if (method === 'POST') return recheck(ctx)
      return
    case 'test-issues':
      return issues(ctx, params, student)
  }
}
