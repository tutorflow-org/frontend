import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isUuid,
  photoError,
  requestKey,
  resultLabel,
  ticketStatus,
} from '../src/features/accountTools/model'

describe('Профиль и поддержка', () => {
  it('проверяет формат фото и включительный лимит в пять миллионов байт', () => {
    for (const type of ['image/png', 'image/jpeg']) {
      expect(photoError({ type, size: 5_000_000 })).toBe('')
      expect(photoError({ type, size: 5_000_001 })).toContain('5 МБ')
      expect(photoError({ type, size: 0 })).toContain('пуст')
    }
    expect(photoError({ type: 'image/svg+xml', size: 10 })).toContain('JPEG')
  })
  it('в истории виден нулевой балл, оценка и отсутствие зачёта', () => {
    expect(resultLabel({ grade: '0', maximum: '12', grading: 'points' })).toBe('0 из 12')
    expect(resultLabel({ grade: null, grading: 'points' })).toBe('Без оценки')
    expect(resultLabel({ grade: '3', grading: 'mark' })).toBe('Оценка 3')
    expect(resultLabel({ grade: '0', grading: 'pass' })).toBe('Не зачтено')
    expect(resultLabel({ grade: '1', grading: 'pass' })).toBe('Зачтено')
    expect(ticketStatus('answered')).toBe('Есть ответ')
    expect(ticketStatus('closed')).toBe('Закрыто')
  })
  it('повтор после обрыва сохраняет ключ только для неизменённого сообщения и получателя', () => {
    const body = ['id1', { text: 'Повтор', close: false }]
    const original = requestKey(null, body)
    expect(isUuid(original.key)).toBe(true)
    expect(isUuid('Технический сбой')).toBe(false)
    expect(requestKey(original, body)).toBe(original)
    expect(requestKey(original, ['id2', body[1]]).key).not.toBe(original.key)
    expect(requestKey(original, ['id1', { text: 'Повтор', close: true }]).key).not.toBe(
      original.key,
    )
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function localTransport(handle: (request: Request) => Response) {
  class LocalRequest extends Request {
    constructor(url: string, options?: RequestInit) {
      super(new URL(url, 'https://fenloop.test'), options)
    }
  }
  vi.stubGlobal('Request', LocalRequest)
  vi.stubGlobal('fetch', async (request: Request) => handle(request))
  const { accountToolsApi } = await import('../src/api/accountTools')
  return accountToolsApi({ 'X-Expected-Account': 'current-owner' })
}

it('через HTTP-клиент передаёт владельца во всех 13 операциях и командный ключ только там, где он нужен', async () => {
  const calls: Request[] = []
  const api = await localTransport((request) => {
    calls.push(request)
    if (request.url.endsWith('/photo') && request.method === 'GET')
      return new Response('png', { headers: { 'Content-Type': 'image/png' } })
    if (request.method === 'PUT' || request.method === 'DELETE')
      return new Response(null, { status: 204 })
    return Response.json({ id: 'answer' })
  })
  const { signal } = new AbortController()
  const key = crypto.randomUUID()
  const id = crypto.randomUUID()
  const photo = await api.photo(signal)
  expect(photo.type).toBe('image/png')
  await api.replacePhoto(new File(['file-data'], 'name.jpg', { type: 'image/jpeg' }))
  await api.removePhoto()
  await api.histories(2, 20, signal)
  await api.eraseHistory(id, key)
  await api.tickets(true, 0, 21, signal)
  await api.ticket(id, signal)
  await api.createTicket({ subject: 'Файл', text: 'Ошибка', request_id: id }, key)
  await api.reply(id, { text: 'Готово', close: true }, key)
  await api.lookup('test@example.org')
  await api.manage(id, 'revoke_sessions', key)
  await api.actions(0, 21, signal)
  await api.closeAccount('example-password')
  expect(calls.map((r) => r.method + ' ' + new URL(r.url).pathname)).toEqual([
    'GET /api/me/photo',
    'PUT /api/me/photo',
    'DELETE /api/me/photo',
    'GET /api/me/history',
    'DELETE /api/me/history/' + id,
    'GET /api/support/tickets',
    'GET /api/support/tickets/' + id,
    'POST /api/support/tickets',
    'POST /api/support/tickets/' + id + '/messages',
    'POST /api/admin/accounts/lookup',
    'POST /api/admin/accounts/' + id + '/access',
    'GET /api/admin/actions',
    'POST /api/me/close',
  ])
  calls.forEach((request, index) => {
    expect(request.headers.get('X-Expected-Account')).toBe('current-owner')
    expect(request.headers.get('Idempotency-Key')).toBe([4, 7, 8, 10].includes(index) ? key : null)
    expect(request.url).not.toMatch(/password|example.org/)
  })
  expect(calls[1]!.headers.get('Content-Type')).toBe('image/jpeg')
  expect(await calls[1]!.text()).toBe('file-data')
  expect(new URL(calls[5]!.url).searchParams.get('staff')).toBe('true')
  expect(await calls[8]!.json()).toEqual({ text: 'Готово', close: true })
  expect(await calls[10]!.json()).toEqual({ action: 'revoke_sessions' })
  expect(await calls[12]!.json()).toEqual({ current_password: 'example-password' })
})

it('не подменяет отказ доступа сотрудника пустой очередью', async () => {
  const api = await localTransport(() =>
    Response.json({ code: 'denied', detail: 'Недостаточно прав.' }, { status: 403 }),
  )
  await expect(api.tickets(true, 0, 21, new AbortController().signal)).rejects.toMatchObject({
    status: 403,
    code: 'denied',
  })
})
