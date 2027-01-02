import type { Models, Write } from './client'
import type { operations, paths } from './schema'
import { http, value } from './transport'

export type Period = operations['getStudentProgress']['parameters']['query']

export function progressApi(owner: { 'X-Expected-Account': string }) {
  const command = (key: string) => ({ ...owner, 'Idempotency-Key': key })
  return {
    student: (student_id: string, query: Period, signal: AbortSignal) =>
      value(
        http.GET('/api/students/{student_id}/progress', {
          params: { header: owner, path: { student_id }, query },
          signal,
        }),
      ),
    mine: (connection_id: string, query: Period, signal: AbortSignal) =>
      value(
        http.GET('/api/student/progress/{connection_id}', {
          params: { header: owner, path: { connection_id }, query },
          signal,
        }),
      ),
    reports: (student_id: string, offset: number, limit: number, signal: AbortSignal) =>
      value(
        http.GET('/api/students/{student_id}/reports', {
          params: { header: owner, path: { student_id }, query: { offset, limit } },
          signal,
        }),
      ),
    create: (student_id: string, body: Models['NewReport']): Write => ({
      action: 'createReport',
      payload: { student_id, ...body },
      send: (key) =>
        value(
          http.POST('/api/students/{student_id}/reports', {
            params: { header: command(key), path: { student_id } },
            body,
          }),
        ),
    }),
    share: (report_id: string, active: boolean, key: string) =>
      value(
        http.POST('/api/reports/{report_id}/link', {
          params: { header: command(key), path: { report_id } },
          body: { active },
        }),
      ),
    pdf: (report_id: string) =>
      value(
        http.GET('/api/reports/{report_id}/pdf', {
          params: { header: owner, path: { report_id } },
          parseAs: 'blob',
        }),
      ),
  }
}

// Public HTML and PDF open directly on the server. Never store their token in the query cache.
export function sharedReportLinks(id: string, path: string | null) {
  const page = '/api/shared-reports/{report_id}/{token}' satisfies keyof paths
  const file = '/api/shared-reports/{report_id}/{token}/pdf' satisfies keyof paths
  const prefix = page.replace('{report_id}', id).replace('{token}', '')
  if (!path?.startsWith(prefix)) return null
  const token = path.slice(prefix.length)
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null
  return { page: path, pdf: file.replace('{report_id}', id).replace('{token}', token) }
}
