import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

export class Failure extends Error {
  constructor(
    public status: number,
    public code: string,
    detail: string,
    public conflicts: components['schemas']['Confirmation'][] = [],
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
