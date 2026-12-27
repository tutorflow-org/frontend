import { Failure, http } from '../../api/client'
import type { operations } from '../../api/schema'
import { account, fail, read, save, type Store } from './store'
import { accountsApi } from './accounts'
import { calendar, invitation, studentsApi } from './people'
import { expandCalendar, ledger, lessons } from './lessons'

const actions: Record<string, keyof operations> = {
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
}
let fault: 'read' | 'write' | 'receipt' | 'expired' | 'slow' | undefined
export function simulate(next: typeof fault) {
  fault = next
}
function offline(): never {
  fault = undefined
  throw new Failure(503, 'offline', 'Связь прервалась. Повторите действие.')
}
function route(
  db: Store,
  path: string,
  method: string,
  owner: string,
  q: URLSearchParams,
  body: unknown,
  zone: string,
) {
  const [, area, id, action] = path.split('/')
  if (area === 'invitations')
    return invitation(db, (body as { token: string }).token, owner, id === 'accept')
  if (area === 'actions') {
    const receipt = db.receipts[id!]
    if (!receipt || receipt.owner !== owner) fail('Нет подтверждения операции.', 'not_found', 404)
    return { action: receipt.action, result_id: receipt.result_id }
  }
  if (area === 'student') return calendar(db, owner, q)
  if (area === 'lessons' || area === 'students' || area === 'finances') {
    if (account(db, owner).profile.role !== 'tutor')
      fail('Раздел доступен репетитору.', 'forbidden', 403)
    if (area === 'students') return studentsApi(db, owner, method, id, action, q, body)
    if (area === 'lessons') return lessons(db, owner, method, id, action, q, body, zone)
    return ledger(db, owner, id === 'paid', q)
  }
  return accountsApi(db, path, method, owner, body)
}
// This module is imported only by the standalone catalogue. Always resolve locally or throw.
export function installDemo() {
  http.use({
    async onRequest({ request }) {
      const url = new URL(request.url),
        path = url.pathname.slice('/api'.length),
        method = request.method
      const owner = request.headers.get('X-Expected-Account') || ''
      const key = request.headers.get('Idempotency-Key')
      const zone = request.headers.get('X-Timezone') || 'UTC'
      const body = request.body ? await request.json() : {}
      const write = method !== 'GET' && path !== '/invitations/preview'
      if (fault === 'expired' && write && owner && path !== '/sessions/current') {
        fault = undefined
        window.dispatchEvent(new Event('demo-expired'))
        throw new Failure(401, 'session_required', 'Войдите снова и повторите сохранение.')
      }
      if (fault === 'slow' && !write) {
        fault = undefined
        await new Promise((r) => setTimeout(r, 2000))
      }
      if ((fault === 'read' && !write) || (fault === 'write' && write)) offline()
      const db = read()
      const end = url.searchParams.get('end')
      if (
        !write &&
        end &&
        (path === '/lessons' || path === '/student/calendar') &&
        expandCalendar(db, end)
      )
        save(db)
      if (key && db.receipts[key]?.owner === owner) return Response.json(db.receipts[key]!.result)
      const result = await route(db, path, method, owner, url.searchParams, body, zone)
      if (write) {
        const [, area, , operation] = path.split('/')
        const action = actions[operation || method + ' ' + area]
        if (key && action && result && typeof result === 'object' && 'id' in result) {
          db.receipts[key] = { owner, action, result_id: String(result.id), result }
          const keys = Object.keys(db.receipts)
          if (keys.length > 40) delete db.receipts[keys[0]!]
        }
        save(db)
        if (fault === 'receipt' && key && action) offline()
      }
      const status =
        path === '/registrations' || path === '/registrations/resend'
          ? 202
          : path === '/registrations/confirm'
            ? 201
            : 200
      return Response.json(result, { status })
    },
  })
}
