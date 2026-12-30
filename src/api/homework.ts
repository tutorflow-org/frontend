import { http, value } from './transport'
import type { Models, Write } from './client'
import type { operations } from './schema'

export type WorkFilter = NonNullable<operations['listHomework']['parameters']['query']>
type Action =
  | { kind: 'updateHomework'; body: Models['EditHomework'] }
  | { kind: 'changeHomeworkDeadline'; body: Models['ChangeDeadline'] }
  | { kind: 'cancelHomework'; body: Models['Version'] }
  | { kind: 'returnHomework'; body: Models['ReturnHomework'] }
  | { kind: 'gradeHomework'; body: Models['GradeHomework'] }
  | { kind: 'submitHomework' | 'saveHomeworkDraft'; body: Models['SubmitHomework'] }

export function homeworkApi(owner: { 'X-Expected-Account': string }) {
  const command = (key: string) => ({ ...owner, 'Idempotency-Key': key })
  function change(homework_id: string, edit: Action): Write {
    async function send(key: string) {
      const params = { header: command(key), path: { homework_id } }
      const { kind, body } = edit
      switch (kind) {
        case 'updateHomework':
          return value(http.PUT('/api/homework/{homework_id}/content', { params, body }))
        case 'changeHomeworkDeadline':
          return value(http.PUT('/api/homework/{homework_id}/deadline', { params, body }))
        case 'cancelHomework':
          return value(http.POST('/api/homework/{homework_id}/cancel', { params, body }))
        case 'returnHomework':
          return value(http.POST('/api/homework/{homework_id}/return', { params, body }))
        case 'gradeHomework':
          return value(http.POST('/api/homework/{homework_id}/grade', { params, body }))
        case 'submitHomework':
          return value(http.POST('/api/student/homework/{homework_id}/submit', { params, body }))
        case 'saveHomeworkDraft':
          return value(http.PUT('/api/student/homework/{homework_id}/draft', { params, body }))
      }
    }
    return {
      area: 'homework',
      action: edit.kind,
      payload: { homework_id, ...edit.body },
      send: async (key) => ({ id: (await send(key)).version }),
    }
  }
  return {
    change,
    list: (student: boolean, query: WorkFilter, signal: AbortSignal) => {
      const params = { header: owner, query }
      return student
        ? value(http.GET('/api/student/homework', { params, signal }))
        : value(http.GET('/api/homework', { params, signal }))
    },
    get: (student: boolean, homework_id: string, signal: AbortSignal) => {
      const params = { header: owner, path: { homework_id } }
      return student
        ? value(http.GET('/api/student/homework/{homework_id}', { params, signal }))
        : value(http.GET('/api/homework/{homework_id}', { params, signal }))
    },
    assign: (body: Models['IssueHomework']): Write => ({
      area: 'homework',
      action: 'assignHomework',
      payload: body,
      send: async (key) => ({
        id: (await value(http.POST('/api/homework', { params: { header: command(key) }, body })))
          .batch_id,
      }),
    }),
    uploadAnswer: (file: File, key: string, signal: AbortSignal) =>
      value(
        http.POST('/api/student/materials/uploads', {
          signal,
          params: { header: { ...command(key), 'X-Filename': encodeURIComponent(file.name) } },
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file.name,
          bodySerializer: () => file,
        }),
      ),
    ownAnswer: (material_id: string, signal: AbortSignal) =>
      value(
        http.GET('/api/student/materials/uploads/{material_id}', {
          params: { header: owner, path: { material_id } },
          signal,
          parseAs: 'blob',
        }),
      ),
    file: (student: boolean, homework_id: string, file_id: string, signal: AbortSignal) => {
      const params = { header: owner, path: { homework_id, file_id } }
      return student
        ? value(
            http.GET('/api/student/homework/{homework_id}/files/{file_id}', {
              params,
              signal,
              parseAs: 'blob',
            }),
          )
        : value(
            http.GET('/api/homework/{homework_id}/files/{file_id}', {
              params,
              signal,
              parseAs: 'blob',
            }),
          )
    },
  }
}
