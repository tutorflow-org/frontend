import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import type { Models } from '../../src/api/client'

const task: Models['StudentWork'] = {
  id: randomUUID(),
  tutor_id: randomUUID(),
  lesson_id: null,
  title: 'Пробный ответ',
  instruction: 'Приведите пример',
  files: [],
  completion: 'solution',
  grading: 'pass',
  maximum: null,
  status: 'assigned',
  assigned_at: '2026-12-20T08:00:00Z',
  due_at: '2026-12-25T10:00:00Z',
  first_submitted_at: null,
  submitted_at: null,
  graded_at: null,
  grade: null,
  version: randomUUID(),
  changed_at: '2026-12-20T08:00:00Z',
  archived: false,
}

test(
  'В делах репетитора остаются только работы, которые можно проверить',
  { tag: '@BR-030' },
  async ({ page }) => {
    const active: Models['TeacherWork'] = {
      ...task,
      student_id: randomUUID(),
      connection_id: randomUUID(),
      batch_id: randomUUID(),
      disconnected: false,
      status: 'submitted',
      title: 'Активная работа',
    }
    const archived = { ...active, id: randomUUID(), archived: true, title: 'Из архива' }
    const closed = { ...active, id: randomUUID(), disconnected: true, title: 'Закрытая связь' }
    await page.route('/api/**', (route) => {
      const url = new URL(route.request().url())
      const reply = (json: unknown) => route.fulfill({ json })
      switch (url.pathname) {
        case '/api/me/profile':
          return reply({
            id: task.tutor_id,
            role: 'tutor',
            timezone: 'Europe/Moscow',
            name: 'Лев',
            display_name: 'Лев',
            has_photo: false,
          } satisfies Models['ProfileView'])
        case '/api/notifications':
          return reply({ unread: 0, items: [] })
        case '/api/lessons':
        case '/api/students':
        case '/api/test-issues':
          return reply([])
        case '/api/finances/outstanding':
          return reply({ total: 0, count: 0, items: [] })
        case '/api/homework':
          expect(url.searchParams.get('active_only')).toBe('true')
          expect(url.searchParams.get('status')).toBe('submitted')
          return reply([active, archived, closed])
        default:
          throw Error('Неожиданный запрос ' + url.pathname)
      }
    })
    await page.goto('/tutor/attention')
    const tasks = page.locator('section[data-ui=attention]')
    await expect(tasks).toContainText(active.title)
    await expect(tasks).not.toContainText(archived.title)
    await expect(tasks).not.toContainText(closed.title)
    await expect(tasks.locator('.v-task-count')).toHaveText('1')
  },
)

for (const draft of [true, false]) {
  test(
    'Продление срока сохраняет ввод и файлы при ' + (draft ? 'сохранении черновика' : 'сдаче'),
    { tag: ['@BR-026', '@BR-030'] },
    async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-24T11:00:00Z'))
      const owner = randomUUID()
      const file = randomUUID()
      const fresh = { ...task, version: randomUUID(), due_at: '2026-12-27T14:00:00Z' }
      const path = '/api/student/homework/' + task.id
      const writes: unknown[] = []
      let uploads = 0
      await page.route('/api/**', (route) => {
        const request = route.request()
        const url = new URL(request.url())
        const reply = (json: unknown) => route.fulfill({ json })
        const current = writes.length ? fresh : task
        switch (url.pathname) {
          case '/api/me/profile':
            return reply({
              id: owner,
              role: 'student',
              timezone: 'Europe/Moscow',
              name: 'Лев',
              display_name: 'Лев',
              has_photo: false,
            } satisfies Models['ProfileView'])
          case '/api/notifications':
            return reply({ unread: 0, items: [] })
          case '/api/student/homework':
            return reply([current])
          case path:
            return reply({
              work: current,
              events: [],
              draft: null,
            } satisfies Models['StudentDetails'])
          case '/api/student/materials/uploads':
            uploads++
            return reply({ id: file })
          case path + (draft ? '/draft' : '/submit'):
            writes.push(request.postDataJSON())
            if (writes.length === 1)
              return route.fulfill({
                status: 409,
                json: { code: 'homework_changed', detail: 'Задание изменилось.' },
              })
            return reply({ version: fresh.version })
          default:
            throw Error('Неожиданный запрос ' + url.pathname)
        }
      })
      await page.goto('/student/work')
      await page.locator('[data-ui=homework-row]').click()
      await page.getByRole('button', { name: 'Написать ответ' }).click()
      const form = page.getByRole('dialog')
      const solution = form.getByLabel('Ваше решение')
      await solution.fill('Мой пример')
      await form
        .locator('input[type=file]')
        .setInputFiles({ name: 'Пример.png', mimeType: 'image/png', buffer: Buffer.from('test') })
      const save = form.getByRole('button', { name: 'Сохранить черновик' })
      const submit = form.getByRole('button', { name: 'Сдать задание' })
      const action = draft ? save : submit
      await action.click()
      await expect(form.getByRole('alert')).toContainText('Задание изменилось')
      await expect(form).toContainText('27 декабря')
      await expect(solution).toHaveValue('Мой пример')
      await expect(form.locator('[data-ui=prepared-file]')).toContainText('Пример.png')
      await expect(save).toBeDisabled()
      await expect(submit).toBeDisabled()
      await form.getByRole('button', { name: 'Продолжить с моим ответом' }).click()
      await expect(action).toBeEnabled()
      expect(writes).toHaveLength(1)
      await action.click()
      await expect(form).toHaveCount(0)
      expect(uploads).toBe(1)
      expect(writes).toEqual(
        [task.version, fresh.version].map((version) => ({
          version,
          text: 'Мой пример',
          files: [file],
        })),
      )
    },
  )
}
