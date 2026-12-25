import { expect, it } from 'vitest'
import { weeklyRange } from '../src/features/schedule/weekly'

it('BR-060 · начало и конец серии включительны, нерабочие дни остаются пустыми', () => {
  expect(weeklyRange('2027-01-05', [2, 4], '2027-01-14')).toEqual({
    first: '2027-01-05',
    last: '2027-01-14',
    count: 4,
  })
  expect(weeklyRange('2027-01-06', [2, 4], '2027-01-10')).toEqual({
    first: '2027-01-07',
    last: '2027-01-07',
    count: 1,
  })
  expect(weeklyRange('2027-01-08', [2, 4], '2027-01-11')).toBeNull()
})

it('BR-060 · у бессрочной серии известен первый день, последней даты и итога нет', () => {
  expect(weeklyRange('2026-12-31', [1, 3], '')).toEqual({
    first: '2027-01-04',
    last: null,
    count: null,
  })
  expect(weeklyRange('2026-12-31', [], '')).toBeNull()
})
