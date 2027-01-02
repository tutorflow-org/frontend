import type { Models } from './client'
import type { operations } from './schema'
import { http, value } from './transport'

export type CatalogFilter = NonNullable<operations['listAssessments']['parameters']['query']>
export type IssueFilter = NonNullable<operations['listTestIssues']['parameters']['query']>
export type ExamFilter = NonNullable<operations['listExamQuestions']['parameters']['query']>

export function assessmentsApi(owner: { 'X-Expected-Account': string }) {
  const write = (key: string) => ({ ...owner, 'Idempotency-Key': key })
  return {
    catalog: (query: CatalogFilter, signal: AbortSignal) =>
      value(http.GET('/api/assessments', { params: { header: owner, query }, signal })),
    get: (assessment_id: string, signal: AbortSignal) =>
      value(
        http.GET('/api/assessments/{assessment_id}', {
          params: { header: owner, path: { assessment_id } },
          signal,
        }),
      ),
    create: (body: Models['AssessmentInput'], key: string) =>
      value(http.POST('/api/assessments', { params: { header: write(key) }, body })),
    save: (assessment_id: string, body: Models['AssessmentUpdate'], key: string) =>
      value(
        http.PUT('/api/assessments/{assessment_id}', {
          params: { header: write(key), path: { assessment_id } },
          body,
        }),
      ),
    remove: (assessment_id: string, version_id: string, key: string) =>
      value(
        http.DELETE('/api/assessments/{assessment_id}', {
          params: { header: write(key), path: { assessment_id }, query: { version_id } },
        }),
      ),
    assign: (assessment_id: string, body: Models['TestAssignment'], key: string) =>
      value(
        http.POST('/api/assessments/{assessment_id}/assign', {
          params: { header: write(key), path: { assessment_id } },
          body,
        }),
      ),
    candidates: (source: string, signal: AbortSignal) =>
      value(
        http.GET('/api/assessment-corrections', {
          params: { header: owner, query: { source } },
          signal,
        }),
      ),
    correct: (body: Models['Correction'], key: string) =>
      value(http.POST('/api/assessment-corrections', { params: { header: write(key) }, body })),
    preview: (body: Models['RecheckInput'], signal: AbortSignal) =>
      value(
        http.POST('/api/assessment-rechecks/preview', { params: { header: owner }, body, signal }),
      ),
    recheck: (body: Models['RecheckApply'], key: string) =>
      value(http.POST('/api/assessment-rechecks', { params: { header: write(key) }, body })),
    issues: (student: boolean, query: IssueFilter, signal: AbortSignal) =>
      student
        ? value(
            http.GET('/api/student/test-issues', {
              params: {
                header: owner,
                query: {
                  limit: query.limit,
                  offset: query.offset,
                  attention_only: query.attention_only,
                },
              },
              signal,
            }),
          )
        : value(http.GET('/api/test-issues', { params: { header: owner, query }, signal })),
    issue: (student: boolean, issue_id: string, signal: AbortSignal) => {
      const params = { header: owner, path: { issue_id } }
      return student
        ? value(http.GET('/api/student/test-issues/{issue_id}', { params, signal }))
        : value(http.GET('/api/test-issues/{issue_id}', { params, signal }))
    },
    limits: (issue_id: string, body: Models['TestLimits'], key: string) =>
      value(
        http.PUT('/api/test-issues/{issue_id}/limits', {
          params: { header: write(key), path: { issue_id } },
          body,
        }),
      ),
    cancel: (issue_id: string, key: string) =>
      value(
        http.POST('/api/test-issues/{issue_id}/cancel', {
          params: { header: write(key), path: { issue_id } },
        }),
      ),
    start: (issue_id: string, key: string) =>
      value(
        http.POST('/api/student/test-issues/{issue_id}/start', {
          params: { header: write(key), path: { issue_id } },
        }),
      ),
    answer: (
      issue_id: string,
      attempt_id: string,
      position: number,
      body: Models['TestAnswer'],
      key: string,
    ) =>
      value(
        http.PUT('/api/student/test-issues/{issue_id}/attempts/{attempt_id}/answers/{position}', {
          params: { header: write(key), path: { issue_id, attempt_id, position } },
          body,
        }),
      ),
    submit: (issue_id: string, attempt_id: string, body: Models['Submission'], key: string) =>
      value(
        http.POST('/api/student/test-issues/{issue_id}/attempts/{attempt_id}/submit', {
          params: { header: write(key), path: { issue_id, attempt_id } },
          body,
        }),
      ),
    grade: (issue_id: string, attempt_id: string, body: Models['AttemptGrade'], key: string) =>
      value(
        http.POST('/api/test-issues/{issue_id}/attempts/{attempt_id}/grade', {
          params: { header: write(key), path: { issue_id, attempt_id } },
          body,
        }),
      ),
    file: (student: boolean, issue_id: string, material_id: string, signal: AbortSignal) => {
      const params = { header: owner, path: { issue_id, material_id } }
      return student
        ? value(
            http.GET('/api/student/test-issues/{issue_id}/files/{material_id}', {
              params,
              signal,
              parseAs: 'blob',
            }),
          )
        : value(
            http.GET('/api/test-issues/{issue_id}/files/{material_id}', {
              params,
              signal,
              parseAs: 'blob',
            }),
          )
    },
    templates: (signal: AbortSignal) =>
      value(http.GET('/api/exams/templates', { params: { header: owner }, signal })),
    template: (signal: AbortSignal) =>
      value(http.GET('/api/exams/ru-2027', { params: { header: owner }, signal })),
    questions: (template: string, query: ExamFilter, signal: AbortSignal) =>
      template === 'ru-2027'
        ? value(
            http.GET('/api/exams/ru-2027/questions', { params: { header: owner, query }, signal }),
          )
        : value(
            http.GET('/api/exams/{template}/questions', {
              params: { header: owner, path: { template }, query },
              signal,
            }),
          ),
    assemble: (template: string, body: Models['Selection'], key: string) =>
      template === 'ru-2027'
        ? value(http.POST('/api/exams/ru-2027/assemble', { params: { header: write(key) }, body }))
        : value(
            http.POST('/api/exams/{template}/assemble', {
              params: { header: write(key), path: { template } },
              body,
            }),
          ),
  }
}
