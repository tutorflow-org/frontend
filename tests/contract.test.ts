import { expectTypeOf, test } from 'vitest'
import type { Models } from '../src/api/client'

test('изменение занятия требует хотя бы одного значения и исключает null', () => {
  type Patch = Models['LessonUpdate']
  expectTypeOf<{ scope: 'one'; price: 0 }>().toExtend<Patch>()
  expectTypeOf<{ scope: 'following'; starts_at: string; duration: number }>().toExtend<Patch>()
  expectTypeOf<{ scope: 'one' }>().not.toExtend<Patch>()
  expectTypeOf<{ scope: 'one'; duration: number; price: null }>().not.toExtend<Patch>()
})
