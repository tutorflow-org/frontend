import createClient from 'openapi-fetch'
import type { components, operations, paths } from './schema'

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

async function save<T>(
  request: Promise<T>,
  key: string,
  action: keyof operations,
  expectedId?: string,
) {
  try {
    return await request
  } catch (error) {
    const uncertain =
      error instanceof Failure
        ? error.status >= 500
        : error instanceof TypeError || error instanceof SyntaxError
    if (!uncertain) throw error
    const receipt = await value(
      http.GET('/api/actions/{key}', { params: { path: { key } } }),
    ).catch(() => undefined)
    if (!receipt || receipt.action !== action || (expectedId && receipt.result_id !== expectedId)) {
      throw error
    }
    return { id: receipt.result_id }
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
    save(
      value(http.POST('/api/students', { body, params: { header: header(key) } })),
      key,
      'createStudent',
    ),
  lessons: () =>
    pages<Lesson>((offset) =>
      value(http.GET('/api/lessons', { params: { query: { offset, limit: 100 } } })),
    ),
  lesson: (lesson_id: string) =>
    value(http.GET('/api/lessons/{lesson_id}', { params: { path: { lesson_id } } })),
  addLesson: (body: Models['LessonInput'], key: string) =>
    save(
      value(http.POST('/api/lessons', { body, params: { header: header(key) } })),
      key,
      'createLesson',
    ),
  updateLesson: (lesson_id: string, body: Models['LessonUpdate'], key: string) =>
    save(
      value(
        http.PATCH('/api/lessons/{lesson_id}', {
          body,
          params: { path: { lesson_id }, header: header(key) },
        }),
      ),
      key,
      'updateLesson',
      lesson_id,
    ),
  async act(row: Lesson, action: PaymentAction, zone: string, key: string, date?: string) {
    const params = { path: { lesson_id: row.id }, header: { ...header(key), 'X-Timezone': zone } }
    switch (action) {
      case 'complete':
        return save(
          http.POST('/api/lessons/{lesson_id}/complete', { params }),
          key,
          'completeLesson',
          row.id,
        )
      case 'cancel':
        return save(
          http.POST('/api/lessons/{lesson_id}/cancel', { params }),
          key,
          'cancelLesson',
          row.id,
        )
      case 'mark-paid':
        return save(
          http.POST('/api/lessons/{lesson_id}/mark-paid', { params }),
          key,
          'markLessonPaid',
          row.id,
        )
      case 'clear-payment':
      case 'payment': {
        if (!row.payment_version) throw new Error('Данные оплаты изменились')
        const body = { price: row.price, version: row.payment_version }
        return action === 'clear-payment'
          ? save(
              http.POST('/api/lessons/{lesson_id}/clear-payment', { params, body }),
              key,
              'clearLessonPayment',
              row.id,
            )
          : save(
              http.PATCH('/api/lessons/{lesson_id}/payment', {
                params,
                body: { ...body, paid_on: date! },
              }),
              key,
              'changePaymentDate',
              row.id,
            )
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
