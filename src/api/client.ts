import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

export type Models = components['schemas']
export type Lesson = Models['LessonResponse']
export type Student = Models['StudentItem']
export type Profile = Models['ProfileView']
export type Conflict = Models['Confirmation']
export type PaymentAction = 'mark-paid' | 'clear-payment' | 'complete' | 'cancel' | 'payment'

export class Failure extends Error {
  constructor(
    public status: number,
    public code: string,
    detail: string,
    public conflicts: Conflict[] = [],
    public fields: Record<string, string> = {},
    public retryAfter?: number,
  ) {
    super(detail)
  }
}

const http = createClient<paths>({ credentials: 'same-origin' })
http.use({
  async onResponse({ response }) {
    if (response.ok) return
    const issue = await response.json().catch(() => ({}))
    const failure = new Failure(
      response.status,
      issue.code,
      issue.detail || 'Не удалось выполнить запрос. Попробуйте ещё раз.',
      issue.conflicts,
      issue.fields,
      issue.retry_after,
    )
    if (failure.status === 401 && failure.code === 'session_required')
      window.dispatchEvent(new Event('session-required'))
    throw failure
  },
})

async function value<T>(request: Promise<{ data?: T }>): Promise<T> {
  const { data } = await request
  if (data === undefined) throw new Error('Пустой ответ сервера')
  return data
}

async function pages<T>(read: (offset: number) => Promise<T[]>) {
  const rows: T[] = []
  for (;;) {
    const page = await read(rows.length)
    rows.push(...page)
    if (page.length < 100) return rows
  }
}

const header = (key: string) => ({ 'Idempotency-Key': key })
export const api = {
  profile: () =>
    value(http.GET('/api/me/profile', { params: { header: { 'X-User-Activity': true } } })),
  updateProfile: (body: Models['UpdateProfile']) => value(http.PATCH('/api/me/profile', { body })),
  login: (body: Models['SignIn']) => value(http.POST('/api/sessions', { body })),
  logout: () => http.DELETE('/api/sessions/current'),
  register: (body: Models['RegisterTutor'], key: string) =>
    value(http.POST('/api/registrations', { body, params: { header: header(key) } })),
  confirm: (body: Models['ConfirmRegistration'], key: string) =>
    value(http.POST('/api/registrations/confirm', { body, params: { header: header(key) } })),
  resend: (registration_id: string, key: string) =>
    value(
      http.POST('/api/registrations/resend', {
        body: { registration_id },
        params: { header: header(key) },
      }),
    ),
  students: () =>
    pages<Student>((offset) =>
      value(http.GET('/api/students', { params: { query: { offset, limit: 100 } } })),
    ),
  student: (student_id: string) =>
    value(http.GET('/api/students/{student_id}', { params: { path: { student_id } } })),
  addStudent: (body: Models['StudentInput'], key: string) =>
    value(http.POST('/api/students', { body, params: { header: header(key) } })),
  lessons: () =>
    pages<Lesson>((offset) =>
      value(http.GET('/api/lessons', { params: { query: { offset, limit: 100 } } })),
    ),
  addLesson: (body: Models['LessonInput'], key: string) =>
    value(http.POST('/api/lessons', { body, params: { header: header(key) } })),
  updateLesson: (lesson_id: string, body: Models['LessonUpdate'], key: string) =>
    value(
      http.PATCH('/api/lessons/{lesson_id}', {
        body,
        params: { path: { lesson_id }, header: header(key) },
      }),
    ),
  async act(row: Lesson, action: PaymentAction, zone: string, key: string, date?: string) {
    const params = { path: { lesson_id: row.id }, header: { ...header(key), 'X-Timezone': zone } }
    switch (action) {
      case 'complete':
        return http.POST('/api/lessons/{lesson_id}/complete', { params })
      case 'cancel':
        return http.POST('/api/lessons/{lesson_id}/cancel', { params })
      case 'mark-paid':
        return http.POST('/api/lessons/{lesson_id}/mark-paid', { params })
      case 'clear-payment':
      case 'payment': {
        if (!row.payment_version) throw new Error('Данные оплаты изменились')
        const body = { price: row.price, version: row.payment_version }
        return action === 'clear-payment'
          ? http.POST('/api/lessons/{lesson_id}/clear-payment', { params, body })
          : http.PATCH('/api/lessons/{lesson_id}/payment', {
              params,
              body: { ...body, paid_on: date! },
            })
      }
    }
  },
  ledger: (paid: boolean, month: string, zone: string, offset: number) =>
    paid
      ? value(
          http.GET('/api/finances/paid', {
            params: { header: { 'X-Timezone': zone }, query: { month, offset, limit: 50 } },
          }),
        )
      : value(http.GET('/api/finances/outstanding', { params: { query: { offset, limit: 50 } } })),
}
