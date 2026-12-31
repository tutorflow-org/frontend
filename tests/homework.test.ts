import { expect, it } from 'vitest'
import { deadline, dueInput } from '../src/features/homework/summary'

it('BR-026 · редактирование срока сохраняет исходный момент при повторном часе', () => {
  const zone = 'Europe/Berlin'
  const original = '2026-10-25T01:30:00Z'
  const local = dueInput(original, zone)
  expect(local).toBe('2026-10-25T02:30')
  expect(deadline(local, zone, original)).toBe(original)
  expect(() => deadline(local, zone)).toThrow()
  expect(deadline('', zone, original)).toBeNull()
})
