// Standalone localhost preview. No backend URL, credentials or application database.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomUUID as id } from 'node:crypto'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setup, fillInbox, accounts, notifier, studentProfile } from './accounts.mjs'
import { seedAssessments, assessments } from './assessments.mjs'
import { seedHomework, homework } from './homework.mjs'
import { seedSchedule, schedule } from './schedule.mjs'
import { progress } from './progress.mjs'

const root = fileURLToPath(new URL('../../dist/', import.meta.url))
const port = Number(process.env.MOCK_PORT ?? 4187)
const controls = new URL('bar.js', import.meta.url)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
}
const now = () => new Date().toISOString()
const fail = (status, detail, code = 'preview', conflicts = []) => {
  throw Object.assign(new Error(detail), { status, code, conflicts })
}
const file = Symbol('file')
const sendFile = (data, type, name) => ({ [file]: true, data, type, name })

function initial() {
  const db = setup()
  db.primaryStudent = db.students[0]
  seedSchedule(db)
  seedHomework(db)
  seedAssessments(db)
  fillInbox(db)
  return db
}
let db = initial()

async function parse(request) {
  const chunks = []
  let length = 0
  for await (const part of request) {
    length += part.length
    if (length > 26 * 1024 * 1024) fail(413, 'Выберите файл меньше 25 МБ.')
    chunks.push(part)
  }
  if (!length) return {}
  const body = Buffer.concat(chunks)
  const type = request.headers['content-type'] ?? ''
  if (type.includes('application/json')) {
    try {
      return JSON.parse(body)
    } catch {
      fail(400, 'Проверьте данные.')
    }
  }
  return body
}

const operations = {
  'POST students': 'createStudent',
  'PATCH students': 'updateStudent',
  status: 'changeStudentStatus',
  connection: 'changeStudentConnection',
  'POST lessons': 'createLesson',
  'PATCH lessons': 'updateLesson',
  complete: 'completeLesson',
  cancel: 'cancelLesson',
  restore: 'restoreLesson',
  remove: 'removeLesson',
  'mark-paid': 'markLessonPaid',
  payment: 'changePaymentDate',
  'clear-payment': 'clearLessonPayment',
  'POST homework': 'assignHomework',
  content: 'updateHomework',
  deadline: 'changeHomeworkDeadline',
  return: 'returnHomework',
  grade: 'gradeHomework',
  draft: 'saveHomeworkDraft',
  submit: 'submitHomework',
  reports: 'createReport',
  send: 'sendMaterials',
  library: 'updateLibrary',
}
function receiptAction(path, method) {
  const [area, , action] = path.replace(/^\/api\/(student\/)?/, '').split('/')
  if (area === 'homework' && action === 'cancel') return 'cancelHomework'
  if (area === 'materials' && action === 'remove') return 'removeMaterial'
  return operations[action ?? method + ' ' + area]
}
async function requestApi(request, url) {
  const { headers, method } = request
  const path = url.pathname
  const account = headers['x-preview-account']
  const student = db.students.find((s) => s.account_id === account) ?? db.primaryStudent
  const profile =
    account === 'guest'
      ? undefined
      : account && account !== 'tutor' && account !== db.tutor.id
        ? studentProfile(db, student)
        : db.tutor
  const role = profile?.role
  const body = await parse(request)
  const ctx = {
    db,
    role,
    student,
    profile,
    path,
    query: url.searchParams,
    method,
    headers,
    body,
    fail,
    sendFile,
    id,
    now,
    notice: notifier(db),
  }
  if (headers['x-expected-account'] && profile && headers['x-expected-account'] !== profile.id)
    fail(409, 'Демоданные обновились. Откройте кабинет заново.', 'account_changed')
  const key = headers['idempotency-key']
  if (path.startsWith('/api/actions/')) {
    const rec = db.receipts.get(profile.id + '/' + path.split('/').at(-1))
    if (!rec?.action) fail(404, 'Действие не найдено.')
    return { action: rec.action, result_id: rec.result_id }
  }
  const receipt = key && profile ? profile.id + '/' + key : null
  if (receipt && db.receipts.has(receipt)) return db.receipts.get(receipt).data
  // Optional, one-shot competing writes exercise the actual client-side conflict UI.
  if (headers['x-preview-example'] === 'payment' && path.endsWith('/payment')) {
    const row = db.lessons.find((l) => l.id === path.split('/')[3])
    if (row?.paid_on) {
      const shift = (days) =>
        new Date(Date.parse(row.paid_on) - days * 86400000).toISOString().slice(0, 10)
      const paid_on = body.paid_on === shift(1) ? shift(2) : shift(1)
      await schedule({ ...ctx, body: { ...body, paid_on } })
    }
  }
  if (
    headers['x-preview-example'] === 'answer' &&
    path.includes('/answers/') &&
    body.answer?.text
  ) {
    const text = body.answer.text === '0,25' ? '0,75' : '0,25'
    await assessments({ ...ctx, body: { ...body, answer: { ...body.answer, text } } })
  }
  if (
    headers['x-preview-example'] === 'deadline' &&
    /\/homework\/[^/]+\/(submit|draft)$/.test(path)
  ) {
    const row = db.homework.find((w) => w.id === path.split('/')[4] && w.student_id === student.id)
    if (row)
      await homework({
        ...ctx,
        profile: db.tutor,
        role: 'tutor',
        path: '/api/homework/' + row.id + '/deadline',
        method: 'PUT',
        body: {
          version: row.version,
          due_at: new Date(
            Math.max(Date.now(), Date.parse(row.due_at) || 0) + 86400000,
          ).toISOString(),
        },
      })
  }
  for (const handler of [accounts, schedule, homework, assessments, progress]) {
    const data = await handler(ctx)
    if (data === undefined) continue
    if (receipt && method !== 'GET') {
      const action = receiptAction(path, method)
      const result_id =
        data?.batch_id ??
        (path.includes('/homework/') ? data?.version : null) ??
        data?.id ??
        path.split('/')[3]
      db.receipts.set(receipt, { action, result_id, data: structuredClone(data) })
    }
    return data
  }
  fail(404, 'Запрос недоступен в деморежиме.', 'not_mocked')
}

async function handle(request, url) {
  const path = url.pathname
  if (path === '/__demo/bar.js') return sendFile(await readFile(controls), types['.js'])
  if (
    path === '/__demo/reset' &&
    request.method === 'POST' &&
    request.headers['x-preview-reset'] === 'yes'
  ) {
    db = initial()
    return { ok: true }
  }
  if (path === '/__demo/choices') {
    const first = db.primaryStudent
    return {
      students: [first, ...db.students.filter((s) => s.id !== first.id)]
        .filter((s) => s.connection_id && !s.archived)
        .map((s) => ({ key: s.account_id, name: s.name })),
      payment: db.lessons.find(
        (l) => l.paid_on && l.status === 'completed' && !l.hidden && !l.student_archived,
      )?.id,
      test: db.issues.find(
        (i) =>
          i.student_id === first.id &&
          !i.cancelled_at &&
          i.attempt_count < i.limit &&
          i.cards[0]?.kind === 'short',
      )?.id,
      homework: db.homework.find(
        (w) => w.student_id === first.id && w.status === 'assigned' && w.completion === 'solution',
      )?.id,
    }
  }
  if (path.startsWith('/api/')) return requestApi(request, url)
  if (request.method !== 'GET' && request.method !== 'HEAD') fail(405, 'Метод недоступен.')
  if (
    path === '/demo.html' ||
    path.startsWith('/assets/') ||
    path.startsWith('/fenloop/') ||
    (extname(path) && path !== '/index.html')
  ) {
    const filename = resolve(root, '.' + decodeURIComponent(path))
    if (!filename.startsWith(resolve(root) + sep)) fail(404, 'Файл не найден.')
    let raw = await readFile(filename)
    const ext = extname(filename)
    // The production catalogue only contains originals. Preview content has no FIPI provenance.
    if (path.startsWith('/assets/Assessments-') && ext === '.js' && raw.includes('ФИПИ')) {
      raw = Buffer.from(
        raw
          .toString()
          .replaceAll('Оригиналы из проверенного каталога ФИПИ.', 'Авторские примеры для демо.')
          .replaceAll('ФИПИ №', 'Пример №')
          .replaceAll(
            'Оригинал ФИПИ сохраняется с указанием источника.',
            'Авторский пример для демонстрации.',
          )
          .replaceAll('ФИПИ', 'Демокаталог'),
      )
    }
    return sendFile(raw, types[ext] || 'application/octet-stream')
  }
  const index = (await readFile(root + 'index.html', 'utf8')).replace(
    '<body>',
    '<body><script src="/__demo/bar.js"></script>',
  )
  return sendFile(index, types['.html'])
}

export const server = createServer(async (request, response) => {
  const host = '127.0.0.1:' + request.socket.localPort
  const origin = 'http://' + host
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  try {
    if (
      request.headers.host !== host ||
      (request.headers.origin && request.headers.origin !== origin) ||
      (request.headers['sec-fetch-site'] === 'cross-site' &&
        request.headers['sec-fetch-mode'] !== 'navigate')
    )
      fail(403, 'Демо открывается только на этом компьютере.')
    const url = new URL(request.url, origin)
    const result = await handle(request, url)
    if (result?.[file]) {
      response.setHeader('Content-Type', result.type)
      if (result.name)
        response.setHeader(
          'Content-Disposition',
          "inline; filename*=UTF-8''" + encodeURIComponent(result.name),
        )
      return response.end(result.data)
    }
    if (result === null) {
      response.statusCode = 204
      return response.end()
    }
    response.setHeader('Content-Type', 'application/json; charset=utf-8')
    response.end(JSON.stringify(result))
  } catch (e) {
    const status = e.status ?? (e.code === 'ENOENT' ? 404 : 500)
    if (status === 500)
      console.error('Ошибка демо', e.name, e.stack?.split('\n').slice(1, 4).join('\n'))
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    response.end(
      JSON.stringify({
        detail: e.status ? e.message : 'Данные недоступны.',
        code: e.code ?? 'preview',
        conflicts: e.conflicts ?? [],
      }),
    )
  }
})

if (import.meta.main) {
  await readFile(root + 'index.html')
  server.listen(port, '127.0.0.1', () =>
    console.log('Fenloop — http://127.0.0.1:' + server.address().port + '/tutor/home'),
  )
}
