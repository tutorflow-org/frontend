import { describe, expect, it } from 'vitest'
import type { Models, Profile } from '../src/api/client'
import { changes, project } from '../src/learning/model'
import { sheetQuestion } from '../src/designbook/study'

const profile: Profile = {
  id: 'teacher',
  role: 'tutor',
  name: 'Вера',
  display_name: 'Вера',
  timezone: 'Europe/Moscow',
}
const bank = { questions: [], variants: [] }
const sheet = {
  id: 101,
  owner: profile.id,
  card: 'card',
  recipient: 'pupil',
  revision: 2,
  title: 'Уравнения',
  items: [2, 2],
  sent: '2026-12-01',
  format: 'test',
  reveal: 'end',
  due: '',
  started: true,
  saved: { 2: ['2'], '-2': ['3'] },
  marks: [],
  cursor: 1,
  done: true,
  reviews: {},
}
const view: Models['LearningView'] = {
  revision: 4,
  settings: { portrait: null, dark: false },
  members: [],
  deliveries: [sheet],
  attempts: {},
}
describe('Синхронизация кабинетов', () => {
  it('отправляет исправления раздельно, сохраняя порядок и версию работы', () => {
    const base = project(profile, view, bank)
    const next = structuredClone(base.data)
    const test = next.sheets[0]!
    expect(test.items).toEqual([2, -2])
    expect(sheetQuestion(test, -2).id).toBe(2)
    const first = { points: 0, comment: 'Проверьте знак' }
    const second = { points: 1, comment: 'Верно' }
    test.reviews = { 2: [first], '-2': [second] }
    const packet = changes(profile, base, next)
    expect(packet?.more).toBe(true)
    expect(packet?.body.changes).toEqual([{ id: 101, revision: 2, grade: first, question: 2 }])
    const updated = project(
      profile,
      { ...view, deliveries: [{ ...sheet, revision: 3, reviews: { 2: [first] } }] },
      bank,
    )
    const last = changes(profile, updated, next)
    expect(last?.more).toBe(false)
    expect(last?.body.changes).toEqual([{ id: 101, revision: 3, grade: second, question: -2 }])
  })
  it('передаёт только попытку ученика, сохраняя ключи и баллы на сервере', () => {
    const pupil: Profile = { ...profile, id: 'pupil', role: 'student' }
    const base = project(pupil, { ...view, deliveries: [{ ...sheet, done: false }] }, bank)
    const next = structuredClone(base.data)
    next.sheets[0]!.done = true
    next.sheets[0]!.scores = { 2: 1 }
    const packet = changes(pupil, base, next)
    expect(packet?.body.settings).toBeUndefined()
    expect(packet?.body.changes).toEqual([
      {
        id: 101,
        revision: 2,
        progress: { started: true, done: true, saved: sheet.saved, cursor: 1, marks: [] },
      },
    ])
  })
  it('не примешивает примеры к пустому профилю и сохраняет сброс аватара', () => {
    const base = project(
      profile,
      { ...view, settings: { portrait: 2, dark: false }, deliveries: [] },
      bank,
    )
    expect(base.data.sheets).toEqual([])
    expect(base.data.collections[profile.id]).toEqual([])
    expect(changes(profile, base, base.data)).toBeNull()
    const changed = changes(profile, base, { ...base.data, portrait: null })
    expect(changed?.body.revision).toBe(4)
    expect(changed?.body.settings?.portrait).toBeNull()
    expect(changed?.body.changes).toEqual([])
  })
})
