import { describe, it, expect } from 'vitest'
import type { Models } from '../src/api/client'
import {
  answerValid,
  asInput,
  blankCard,
  canRecheck,
  examProblems,
  pointsLabel,
  questionState,
  timeLeft,
  type ExamItem,
} from '../src/features/assessments/model'

const template: Models['TemplateView'] = {
  exam: 'ЕГЭ',
  written: [4],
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
  it('показывает полный балл только после сдачи и проверки ответа', () => {
    const grade = (points: number | null) => ({ points, manual: false, comment: null, history: [] })
    const answer = { text: 'решение' }
    const run = {
      submitted_at: '2026-12-17T14:00:00Z',
      answers: { 1: answer, 2: answer, 3: answer, 4: answer },
      grades: { 1: grade(2), 2: grade(null), 3: grade(0.5), 4: grade(0), 5: grade(0) },
    }
    expect(questionState({ ...run, submitted_at: null }, 1, 2)).toBe('saved')
    expect(questionState({ ...run, submitted_at: null }, 5, 2)).toBe('empty')
    expect([1, 2, 3, 4, 5].map((n) => questionState(run, n, 2))).toEqual([
      'full',
      'pending',
      'partial',
      'zero',
      'skipped',
    ])
  })
  it('склоняет баллы и выводит дробные значения через запятую', () => {
    expect([0, 1, 1.5, 2, 5, 11, 21].map(pointsLabel)).toEqual([
      '0 баллов',
      '1 балл',
      '1,5 балла',
      '2 балла',
      '5 баллов',
      '11 баллов',
      '21 балл',
    ])
  })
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
describe('Экзаменационные ответы', () => {
  const source = { source: 'ФИПИ', url: '', code: '1', revision: '1' }
  it('различает числа и последовательность цифр', () => {
    const number = { ...source, mode: 'number' as const }
    for (const text of ['−0,25', '-0.25', '0', ',5'])
      expect(answerValid('short', { text }, number)).toBe(true)
    for (const text of ['5,', '', '1 2', 'x', '1/3'])
      expect(answerValid('short', { text }, number)).toBe(false)
    expect(answerValid('short', { text: '03' }, { ...source, mode: 'seq' })).toBe(true)
    expect(answerValid('short', { text: '0,3' }, { ...source, mode: 'seq' })).toBe(false)
  })
  it('проверяет пропуски в таблице и границы вариантов', () => {
    const pairs = { ...source, mode: 'pairs' as const, list: ['x', 'y'], pairs: ['x', 'z', 'y'] }
    for (const text of [' 21', '1 2', '223', '22 '])
      expect(answerValid('short', { text }, pairs)).toBe(false)
    expect(answerValid('short', { text: '112' }, pairs)).toBe(true)
    expect(answerValid('short', { text: '11' }, { ...pairs, mode: 'multi' })).toBe(false)
  })
  it('допускает рисунок в задании на график и проверяет выбранную тему', () => {
    const paths = [
      [
        [0, 0],
        [1, 1],
      ],
    ]
    expect(answerValid('free', { paths }, { ...source, template: 'oge-math', position: 22 })).toBe(
      true,
    )
    expect(answerValid('free', { paths }, { ...source, template: 'oge-math', position: 21 })).toBe(
      false,
    )
    expect(
      answerValid('free', { text: 'Пример', theme: 1 }, { ...source, themes: ['Без выбора'] }),
    ).toBe(false)
    expect(answerValid('free', { text: 'Пример', theme: 0 }, { ...source, themes: ['Тема'] })).toBe(
      true,
    )
  })
})
