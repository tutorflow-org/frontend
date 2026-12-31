import { describe, it, expect } from 'vitest'
import type { Models } from '../src/api/client'
import {
  answerValid,
  asInput,
  blankCard,
  canRecheck,
  examProblems,
  timeLeft,
  type ExamItem,
} from '../src/features/assessments/model'

const template: Models['TemplateView'] = {
  maxima: [1, 1, 1, 1],
  groups: [[1, 2, 3]],
  year: 2027,
  revision: 'ru-2027',
  subject: 'Русский язык',
  minutes: 200,
  specs_url: 'https://example.test',
}
const q: ExamItem = {
  id: 'a',
  position: 1,
  code: 'abc123',
  content: 'Тест',
  source: template.specs_url,
  passage: 'Текст',
  revision: '1',
  checked_on: '2026-10-10',
}
describe('Банк вопросов и экзаменационный шаблон', () => {
  it('передаёт ссылки на версию и оригинал без дублирования содержимого', () => {
    const card = { ...blankCard(), keys: ['42'], external_id: 'ext' }
    expect(asInput(card)).toEqual({ external_id: 'ext' })
    expect(asInput({ ...card, bank_version_id: 'saved' })).toEqual({ bank_version_id: 'saved' })
    expect(asInput(blankCard())).toEqual(blankCard())
  })
  it('не разрешает перепроверку оригиналов и вопросов с ручной оценкой', () => {
    expect(canRecheck(blankCard())).toBe(true)
    expect(canRecheck({ ...blankCard(), manual: true } as Models['AuthorCard'])).toBe(false)
    expect(
      canRecheck({
        ...blankCard(),
        origin: { source: 'Тест', code: '1', revision: '2', url: 'https://example.test' },
      }),
    ).toBe(false)
    expect(canRecheck({ ...blankCard(), kind: 'file' })).toBe(false)
  })
  it('для полной работы показывает пропуски, для тренировки проверяет общий текст без требования полноты', () => {
    expect(examProblems(template, [q], true)).toEqual({ missing: [2, 3, 4], incompatible: [] })
    expect(
      examProblems(template, [q, { ...q, position: 2, passage: 'Другой текст' }], false),
    ).toEqual({ missing: [], incompatible: [1, 2] })
    expect(examProblems(template, [{ ...q, passage: null }], false).incompatible).toEqual([1])
    expect(examProblems(template, [q, { ...q, position: 3 }], false)).toEqual({
      missing: [],
      incompatible: [],
    })
  })
})
describe('Решение теста', () => {
  it('проверяет типы ответов и ограничения до отправки', () => {
    expect(answerValid('short', { text: ' ' })).toBe(false)
    expect(answerValid('short', { text: 'а'.repeat(500) })).toBe(true)
    expect(answerValid('short', { text: 'а'.repeat(501) })).toBe(false)
    expect(answerValid('file', { text: 'Ответ' })).toBe(false)
    expect(answerValid('file', { files: ['a'] })).toBe(true)
    expect(answerValid('free', { files: ['a'], text: 'Решение' })).toBe(true)
    expect(answerValid('free', { files: Array<string>(6).fill('a') })).toBe(false)
    expect(answerValid('single', { selected: ['а', 'б'] })).toBe(false)
    expect(answerValid('multiple', { selected: ['а', 'б'] })).toBe(true)
  })
  it('показывает остаток по серверной дате и не показывает отрицательное время', () => {
    const now = Date.parse('2026-12-10T00:00:00.500Z')
    expect(timeLeft('2026-12-10T04:02:03+03:00', now)).toBe('01:02:03')
    expect(timeLeft('2026-12-10T00:00:00Z', now)).toBe('00:00:00')
  })
})
