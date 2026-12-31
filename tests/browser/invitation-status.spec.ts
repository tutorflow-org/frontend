import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import type { Models } from '../../src/api/client'

test(
  'Список и открытая карточка показывают истечение и перевыпуск приглашения без перезагрузки',
  { tag: ['@BR-010'] },
  async ({ page }) => {
    const start = Date.parse('2026-12-01T10:00:00Z')
    await page.clock.install({ time: new Date(start) })
    const owner = randomUUID()
    const student: Models['StudentView'] = {
      id: randomUUID(),
      name: 'Иван Тестов',
      duration: null,
      price: null,
      contacts: null,
      notes: null,
      archived_at: null,
    }
    const path = '/api/students/' + student.id
    const connection: Models['ConnectionView'] = {
      state: 'pending',
      id: randomUUID(),
      expires_at: new Date(start + 60_000).toISOString(),
      token: randomUUID(),
      student_name: null,
    }
    await page.route('/api/**', (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const reply = (json: unknown) => route.fulfill({ json })
      switch (url.pathname) {
        case '/api/me/profile':
          return reply({
            id: owner,
            role: 'tutor',
            timezone: 'Europe/Moscow',
            display_name: 'Вера',
            name: 'Вера',
            has_photo: false,
          } satisfies Models['ProfileView'])
        case '/api/notifications':
          return reply({ unread: 0, items: [] } satisfies Models['InboxView'])
        case path + '/progress':
          return reply({
            lessons: 0,
            cancelled_lessons: 0,
            assignments: 0,
            results: [],
            check: [],
            revise: [],
            overdue: [],
            best: [],
            next_steps: [],
          } satisfies Models['ProgressView'])
        case '/api/students':
          return reply(url.searchParams.has('archived') ? [] : [student])
        case '/api/homework':
        case '/api/lessons':
          return reply([])
        case path:
          return reply(student)
        case path + '/connection':
          if (request.method() === 'POST') {
            expect(request.postDataJSON().action).toBe('issue')
            connection.expires_at = new Date(start + 3_600_000).toISOString()
            connection.state = 'pending'
            connection.id = randomUUID()
            connection.token = randomUUID()
          }
          return reply(connection)
        default:
          throw Error('Неожиданный запрос ' + url.pathname)
      }
    })
    await page.goto('/tutor/people')
    const row = page.locator('[data-ui="student-row"]')
    const title = page.locator('[data-ui="student-card"]').getByRole('heading', { level: 2 })
    await expect(row).toContainText('Ожидание')
    await row.press('Enter')
    await expect(title).toContainText('Ожидает подключения')
    await page.clock.fastForward(61_000)
    await expect(row).toContainText('Срок истёк')
    await expect(title).toContainText('Срок ссылки истёк')
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height })
      await expect(title).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width)
    }
    await page.getByRole('tab', { name: /Контакты|Связь/ }).click()
    await page.locator('[data-ui="issue-invitation"]').click()
    await expect(row).toContainText('Ожидание')
    await expect(title).toContainText('Ожидает подключения')
    await page.keyboard.press('Escape')
    connection.state = 'connected'
    connection.id = randomUUID()
    connection.token = null
    connection.expires_at = null
    connection.student_name = student.name
    await page.clock.fastForward(21_000)
    await expect(row).toContainText('Подключён')
  },
)
