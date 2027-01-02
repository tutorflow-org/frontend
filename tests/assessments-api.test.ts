import { it, expect, vi } from 'vitest'
import { assessmentsApi } from '../src/api/assessments'

const request = vi.hoisted(() => vi.fn())
vi.mock('../src/api/transport', () => ({
  value: (response: unknown) => response,
  http: new Proxy(
    {},
    { get: (_, verb: string) => (path: string, options: unknown) => request(verb, path, options) },
  ),
}))
it('отправляет 28 операций банка и тестов с аккаунтом и ключами только для изменений', async () => {
  const api = assessmentsApi({ 'X-Expected-Account': 'account' })
  const signal = new AbortController().signal
  const key = 'command'
  const doc = { title: 'Пример', kind: 'test' as const, instruction: '', cards: [] }
  const review = { version_id: 'ver', position: 1, keys: ['1'] }
  const requested = { limit: 12, offset: 0, batch_id: 'batch', student_id: 'learner' }
  await Promise.all([
    api.catalog({}, signal),
    api.get('test', signal),
    api.create(doc, key),
    api.save('test', { ...doc, version_id: 'ver' }, key),
    api.remove('test', 'ver', key),
    api.assign(
      'test',
      {
        version_id: 'ver',
        limit: 1,
        recipients: [{ student_id: 'learner', connection_id: 'connection' }],
      },
      key,
    ),
    api.candidates('ver', signal),
    api.correct(
      {
        source: 'ver',
        replacement: 'ver2',
        targets: [{ issue_id: 'test', version_id: 'v', position: 1 }],
      },
      key,
    ),
    api.preview(review, signal),
    api.recheck({ ...review, token: 'a'.repeat(64) }, key),
    api.issues(true, requested, signal),
    api.issues(false, requested, signal),
    api.issue(true, 'i', signal),
    api.issue(false, 'i', signal),
    api.limits('i', { limit: 5, revision: 1, duration: 60, due_at: null }, key),
    api.cancel('i', key),
    api.start('i', key),
    api.answer('i', 'a', 2, { revision: 4, answer: null }, key),
    api.submit('i', 'a', { allow_empty: true }, key),
    api.grade('i', 'a', { revision: 2, points: 1, position: 1 }, key),
    api.file(true, 'i', 'file', signal),
    api.file(false, 'i', 'file', signal),
    api.templates(signal),
    api.template(signal),
    api.questions('math-profile', { position: 1 }, signal),
    api.assemble('math-profile', { questions: ['m'], full: false }, key),
    api.questions('ru-2027', { position: 1 }, signal),
    api.assemble('ru-2027', { questions: ['q'], full: false }, key),
  ])
  const calls = request.mock.calls
  expect(new Set(calls.map(([verb, path]) => verb + ' ' + path)).size).toBe(28)
  for (const [verb, path, opts] of calls) {
    expect(opts.params.header['X-Expected-Account']).toBe('account')
    if (verb === 'GET' || path.endsWith('/preview')) {
      expect(opts.signal).toBe(signal)
      expect(opts.params.header['Idempotency-Key']).toBeUndefined()
    } else expect(opts.params.header['Idempotency-Key']).toBe(key)
    if (path.endsWith('/files/{material_id}')) expect(opts.parseAs).toBe('blob')
  }
  expect(calls.find(([, p]) => p === '/api/student/test-issues')?.[2].params.query).toEqual({
    offset: 0,
    limit: 12,
  })
  expect(calls.find(([v]) => v === 'DELETE')?.[2].params.query).toEqual({ version_id: 'ver' })
  expect(calls.find(([, p]) => p.endsWith('/answers/{position}'))?.[2]).toMatchObject({
    params: { path: { issue_id: 'i', attempt_id: 'a', position: 2 } },
    body: { revision: 4, answer: null },
  })
})
