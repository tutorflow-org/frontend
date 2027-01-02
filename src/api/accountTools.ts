import { http, value } from './transport'
import type { components } from './schema'

type Models = components['schemas']
type Owner = { 'X-Expected-Account': string }

export function accountToolsApi(owner: Owner) {
  const command = (key: string) => ({ ...owner, 'Idempotency-Key': key })
  return {
    photo: (signal: AbortSignal) =>
      value(http.GET('/api/me/photo', { params: { header: owner }, signal, parseAs: 'blob' })),
    replacePhoto: (file: File) =>
      http.PUT('/api/me/photo', {
        params: { header: owner },
        headers: { 'Content-Type': file.type },
        body: file.name,
        bodySerializer: () => file,
      }),
    removePhoto: () => http.DELETE('/api/me/photo', { params: { header: owner } }),
    closeAccount: (current_password: string) =>
      value(http.POST('/api/me/close', { params: { header: owner }, body: { current_password } })),
    histories: (offset: number, limit: number, signal: AbortSignal) =>
      value(
        http.GET('/api/me/history', {
          params: { header: owner, query: { offset, limit } },
          signal,
        }),
      ),
    eraseHistory: (history_id: string, key: string) =>
      http.DELETE('/api/me/history/{history_id}', {
        params: { header: command(key), path: { history_id } },
      }),
    tickets: (staff: boolean, offset: number, limit: number, signal: AbortSignal) =>
      value(
        http.GET('/api/support/tickets', {
          params: { header: owner, query: { staff, offset, limit } },
          signal,
        }),
      ),
    ticket: (ticket_id: string, signal: AbortSignal) =>
      value(
        http.GET('/api/support/tickets/{ticket_id}', {
          params: { header: owner, path: { ticket_id } },
          signal,
        }),
      ),
    createTicket: (body: Models['CreateTicket'], key: string) =>
      value(http.POST('/api/support/tickets', { params: { header: command(key) }, body })),
    reply: (ticket_id: string, body: Models['Reply'], key: string) =>
      value(
        http.POST('/api/support/tickets/{ticket_id}/messages', {
          params: { header: command(key), path: { ticket_id } },
          body,
        }),
      ),
    lookup: (account: string) =>
      value(
        http.POST('/api/admin/accounts/lookup', { params: { header: owner }, body: { account } }),
      ),
    manage: (account_id: string, action: Models['Intervention']['action'], key: string) =>
      value(
        http.POST('/api/admin/accounts/{account_id}/access', {
          params: { header: command(key), path: { account_id } },
          body: { action },
        }),
      ),
    actions: (offset: number, limit: number, signal: AbortSignal) =>
      value(
        http.GET('/api/admin/actions', {
          params: { header: owner, query: { offset, limit } },
          signal,
        }),
      ),
  }
}
