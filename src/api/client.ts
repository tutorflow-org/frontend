import createClient from 'openapi-fetch'
import type { components, operations, paths } from './schema'

export type Models = components['schemas']
export type Lesson = Models['LessonResponse']
export type Student = Models['StudentItem']
export type Profile = Models['ProfileView']
export type Conflict = Models['Confirmation']
export type MaterialQuery = NonNullable<operations['listMaterials']['parameters']['query']>
export type ReceivedQuery = NonNullable<operations['listReceivedMaterials']['parameters']['query']>
export type InboxQuery = NonNullable<operations['listNotifications']['parameters']['query']>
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

export const http = createClient<paths>({ credentials: 'same-origin' })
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
      issue.retry_after ?? (Number(response.headers.get('Retry-After')) || undefined),
    )
    if (failure.status === 401 && failure.code === 'session_required')
      window.dispatchEvent(new Event('session-required'))
    if (failure.code === 'account_changed') window.dispatchEvent(new Event('account-changed'))
    throw failure
  },
})

export async function value<T>(request: Promise<{ data?: T }>): Promise<T> {
  const { data } = await request
  if (data === undefined) throw new Error('Пустой ответ сервера')
  return data
}

export async function pages<T>(read: (offset: number) => Promise<T[]>) {
  const rows: T[] = []
  for (;;) {
    const page = await read(rows.length)
    rows.push(...page)
    if (page.length < 100) return rows
  }
}

export const header = (key: string) => ({ 'Idempotency-Key': key })
export const api = {
  previewInvitation: (token: string, accountId: string | undefined, signal: AbortSignal) =>
    value(
      http.POST('/api/invitations/preview', {
        body: { token },
        signal,
        params: { header: accountId ? { 'X-Expected-Account': accountId } : {} },
      }),
    ),
  profile: (signal?: AbortSignal) =>
    value(http.GET('/api/me/profile', { signal, params: { header: { 'X-User-Activity': true } } })),
  login: (body: Models['SignIn']) => value(http.POST('/api/sessions', { body })),
  register: (body: Models['RegistrationInput'], key: string) =>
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
}

export type Write = {
  action: keyof operations
  payload: object
  target?: string
  send: (key: string) => Promise<{ id: string }>
}
export function workspaceApi(accountId: string) {
  const owner = { 'X-Expected-Account': accountId }
  const command = (key: string) => ({ ...owner, ...header(key) })
  return {
    materials: (query: MaterialQuery, signal: AbortSignal) =>
      value(http.GET('/api/materials', { signal, params: { header: owner, query } })),
    received: (query: ReceivedQuery, signal: AbortSignal) =>
      value(http.GET('/api/student/materials', { signal, params: { header: owner, query } })),
    uploadMaterial: (file: File, key: string, signal: AbortSignal) =>
      value(
        http.POST('/api/materials/uploads', {
          signal,
          params: { header: { ...command(key), 'X-Filename': encodeURIComponent(file.name) } },
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file.name,
          bodySerializer: () => file,
        }),
      ),
    addLink: (body: Models['MaterialLink'], key: string, signal: AbortSignal) =>
      value(http.POST('/api/materials/links', { signal, body, params: { header: command(key) } })),
    sendMaterials: (body: Models['MaterialDelivery']): Write => ({
      action: 'sendMaterials',
      payload: body,
      send: (key) =>
        value(http.POST('/api/materials/send', { body, params: { header: command(key) } })),
    }),
    updateLibrary: (material_id: string, body: Models['LibraryChange']): Write => ({
      action: 'updateLibrary',
      target: material_id,
      payload: body,
      send: (key) =>
        value(
          http.PATCH('/api/materials/{material_id}/library', {
            body,
            params: { path: { material_id }, header: command(key) },
          }),
        ),
    }),
    removeMaterial: (material_id: string, body: Models['MaterialRemoval']): Write => ({
      action: 'removeMaterial',
      target: material_id,
      payload: body,
      send: (key) =>
        value(
          http.POST('/api/materials/{material_id}/remove', {
            body,
            params: { path: { material_id }, header: command(key) },
          }),
        ),
    }),
    materialContent: (material_id: string, usage_id: string | undefined, signal: AbortSignal) =>
      usage_id
        ? value(
            http.GET('/api/student/materials/{material_id}/content/{usage_id}', {
              signal,
              parseAs: 'blob',
              params: { path: { material_id, usage_id }, header: owner },
            }),
          )
        : value(
            http.GET('/api/materials/{material_id}/content', {
              signal,
              parseAs: 'blob',
              params: { path: { material_id }, header: owner },
            }),
          ),
    inbox: (query: InboxQuery, signal: AbortSignal) =>
      value(http.GET('/api/notifications', { signal, params: { query, header: owner } })),
    markRead: (notice_id?: string) =>
      notice_id
        ? http.POST('/api/notifications/{notice_id}/read', {
            params: { path: { notice_id }, header: owner },
          })
        : http.POST('/api/notifications/read', { params: { header: owner } }),
    reminders: (signal: AbortSignal) =>
      value(http.GET('/api/me/reminders', { signal, params: { header: owner } })),
    saveReminders: (body: Models['ReminderSettings']) =>
      http.PUT('/api/me/reminders', { body, params: { header: owner } }),
    connection: (student_id: string, signal: AbortSignal) =>
      value(
        http.GET('/api/students/{student_id}/connection', {
          signal,
          params: { path: { student_id }, header: owner },
        }),
      ),
    changeConnection: (student_id: string, body: Models['ConnectionChange'], key: string) =>
      value(
        http.POST('/api/students/{student_id}/connection', {
          body,
          params: { path: { student_id }, header: command(key) },
        }),
      ),
    acceptInvitation: (token: string) =>
      value(http.POST('/api/invitations/accept', { body: { token }, params: { header: owner } })),
    studentCalendar: (period: { start: string; end: string }, signal: AbortSignal) =>
      value(
        http.GET('/api/student/calendar', { signal, params: { header: owner, query: period } }),
      ),
    updateProfile: (body: Models['UpdateProfile']) =>
      value(http.PATCH('/api/me/profile', { body, params: { header: owner } })),
    logout: () => http.DELETE('/api/sessions/current', { params: { header: owner } }),
    receipt: (key: string) =>
      value(http.GET('/api/actions/{key}', { params: { path: { key }, header: owner } })),
    students: (signal: AbortSignal, archived = false) =>
      pages<Student>((offset) =>
        value(
          http.GET('/api/students', {
            signal,
            params: {
              header: owner,
              query: { ...(archived ? { archived } : {}), offset, limit: 100 },
            },
          }),
        ),
      ),
    student: (student_id: string, signal: AbortSignal) =>
      value(
        http.GET('/api/students/{student_id}', {
          signal,
          params: { header: owner, path: { student_id } },
        }),
      ),
    addStudent: (body: Models['StudentInput']): Write => ({
      action: 'createStudent',
      payload: body,
      send: (key) => value(http.POST('/api/students', { body, params: { header: command(key) } })),
    }),
    updateStudent: (student_id: string, body: Models['StudentUpdate']): Write => ({
      action: 'updateStudent',
      target: student_id,
      payload: body,
      send: (key) =>
        value(
          http.PATCH('/api/students/{student_id}', {
            body,
            params: { path: { student_id }, header: command(key) },
          }),
        ),
    }),
    previewStudent: (student_id: string, signal?: AbortSignal) =>
      value(
        http.GET('/api/students/{student_id}/preview', {
          signal,
          params: { path: { student_id }, header: owner },
        }),
      ),
    changeStudent: (student_id: string, body: Models['StudentChange']): Write => ({
      action: 'changeStudentStatus',
      target: student_id,
      payload: body,
      send: (key) =>
        value(
          http.POST('/api/students/{student_id}/status', {
            body,
            params: { path: { student_id }, header: command(key) },
          }),
        ),
    }),
    studentLessons: (student_id: string, signal: AbortSignal) =>
      pages<Lesson>((offset) =>
        value(
          http.GET('/api/lessons', {
            signal,
            params: { header: owner, query: { student_id, offset, limit: 100 } },
          }),
        ),
      ),
    lessons: (signal: AbortSignal, range?: { start: string; end: string }) =>
      pages<Lesson>((offset) =>
        value(
          http.GET('/api/lessons', {
            signal,
            params: { header: owner, query: { ...range, offset, limit: 100 } },
          }),
        ),
      ),
    lesson: (lesson_id: string, signal: AbortSignal) =>
      value(
        http.GET('/api/lessons/{lesson_id}', {
          signal,
          params: { header: owner, path: { lesson_id } },
        }),
      ),
    addLesson: (body: Models['LessonInput']): Write => ({
      action: 'createLesson',
      payload: body,
      send: (key) => value(http.POST('/api/lessons', { body, params: { header: command(key) } })),
    }),
    updateLesson: (lesson_id: string, body: Models['LessonUpdate']): Write => ({
      action: 'updateLesson',
      target: lesson_id,
      payload: body,
      send: (key) =>
        value(
          http.PATCH('/api/lessons/{lesson_id}', {
            body,
            params: { path: { lesson_id }, header: command(key) },
          }),
        ),
    }),
    restoreLesson(lesson_id: string, body: Models['RestoreInput']): Write {
      return {
        action: 'restoreLesson',
        target: lesson_id,
        payload: body,
        send: (key) =>
          value(
            http.POST('/api/lessons/{lesson_id}/restore', {
              body,
              params: { path: { lesson_id }, header: command(key) },
            }),
          ),
      }
    },
    previewLessonRemoval(
      lesson_id: string,
      query: Pick<Models['RemovalInput'], 'scope' | 'action'>,
      signal: AbortSignal,
    ) {
      return value(
        http.GET('/api/lessons/{lesson_id}/removal', {
          signal,
          params: { path: { lesson_id }, header: owner, query },
        }),
      )
    },
    removeLesson(lesson_id: string, body: Models['RemovalInput']): Write {
      return {
        action: 'removeLesson',
        target: lesson_id,
        payload: body,
        send: (key) =>
          value(
            http.POST('/api/lessons/{lesson_id}/remove', {
              body,
              params: { path: { lesson_id }, header: command(key) },
            }),
          ),
      }
    },
    act(row: Lesson, action: PaymentAction, zone: string, date?: string): Write {
      const actions = {
        complete: 'completeLesson',
        cancel: 'cancelLesson',
        'mark-paid': 'markLessonPaid',
        'clear-payment': 'clearLessonPayment',
        payment: 'changePaymentDate',
      } as const
      return {
        action: actions[action],
        target: row.id,
        payload: { price: row.price, version: row.payment_version, zone, date },
        async send(key) {
          const params = {
            path: { lesson_id: row.id },
            header: { ...command(key), 'X-Timezone': zone },
          }
          switch (action) {
            case 'complete':
              await http.POST('/api/lessons/{lesson_id}/complete', { params })
              break
            case 'cancel':
              return value(http.POST('/api/lessons/{lesson_id}/cancel', { params }))
            case 'mark-paid':
              await http.POST('/api/lessons/{lesson_id}/mark-paid', { params })
              break
            case 'clear-payment':
            case 'payment': {
              if (!row.payment_version)
                throw new Failure(409, 'payment_changed', 'Данные оплаты изменились')
              const body = { price: row.price, version: row.payment_version }
              if (action === 'clear-payment')
                await http.POST('/api/lessons/{lesson_id}/clear-payment', { params, body })
              else if (date)
                await http.PATCH('/api/lessons/{lesson_id}/payment', {
                  params,
                  body: { ...body, paid_on: date },
                })
              else throw new Failure(422, 'date_required', 'Укажите дату оплаты')
            }
          }
          return { id: row.id }
        },
      }
    },
    ledger: (paid: boolean, month: string, zone: string, offset: number, signal: AbortSignal) =>
      paid
        ? value(
            http.GET('/api/finances/paid', {
              signal,
              params: {
                header: { ...owner, 'X-Timezone': zone },
                query: { month, offset, limit: 50 },
              },
            }),
          )
        : value(
            http.GET('/api/finances/outstanding', {
              signal,
              params: { header: owner, query: { offset, limit: 50 } },
            }),
          ),
  }
}

export type StudentCalendar = Models['StudentCalendarView']
export type StudentLesson = Models['StudentLessonView']
export type CalendarLesson = Lesson | StudentLesson
