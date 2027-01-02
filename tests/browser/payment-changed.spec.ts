import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import type { Lesson, Models } from '../../src/api/client'

test(
  'Чужое изменение оплаты обновляет карточку и обе суммы, но не перезаписывает введённую дату',
  { tag: ['@UC-016', '@BR-064'] },
  async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-24T11:00:00Z'))
    const owner = randomUUID()
    const first = randomUUID()
    const original = randomUUID()
    const changed = randomUUID()
    const draft = '2026-10-10'
    const lesson: Lesson = {
      id: randomUUID(),
      student_id: randomUUID(),
      student_name: 'Лев Тестов',
      starts_at: '2026-12-18T10:00:00Z',
      ends_at: '2026-12-18T11:00:00Z',
      status: 'completed',
      price: 1800,
      paid_on: '2026-12-18',
      payment_version: first,
      requires_mark: false,
      series_id: null,
      series_index: null,
      series_timezone: null,
      series_date: null,
      series_days: null,
      series_until: null,
      series_start_time: null,
      series_duration: null,
      series_price: null,
      is_exception: false,
      student_archived: false,
      version: 'a'.repeat(64),
    }
    const writes: unknown[] = []
    const months: string[] = []
    let outstandingRequests = 0
    const path = '/api/lessons/' + lesson.id
    await page.route('/api/**', (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const reply = (json: unknown) => route.fulfill({ json })
      const paid = lesson.paid_on ? lesson.price : 0
      const due = lesson.price - paid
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
          return reply({ unread: 0, items: [] })
        case '/api/homework':
        case '/api/materials':
          return reply([])
        case '/api/lessons':
          expect(Date.parse(url.searchParams.get('start')!)).toBe(Date.parse('2026-12-23T21:00Z'))
          expect(Date.parse(url.searchParams.get('end')!)).toBe(Date.parse('2026-12-31T21:00Z'))
          return reply([])
        case '/api/finances/paid':
        case '/api/finances/outstanding': {
          const income = url.pathname.endsWith('/paid')
          if (income) {
            expect(request.headers()['x-timezone']).toBe('Europe/Moscow')
            expect(url.searchParams.get('month')).toMatch(/^2026-(0[7-9]|1[0-2])$/)
            months.push(url.searchParams.get('month')!)
          } else outstandingRequests++
          const total = income
            ? url.searchParams.get('month') === lesson.paid_on?.slice(0, 7)
              ? paid
              : 0
            : due
          const items = total ? [{ ...lesson, lesson_id: lesson.id, read_only: false }] : []
          return reply({ total, count: items.length, items } satisfies Models['LedgerView'])
        }
        case path:
          return reply(lesson)
        case path + '/payment':
          expect(request.method()).toBe('PATCH')
          writes.push(request.postDataJSON())
          if (writes.length === 1) {
            lesson.paid_on = '2026-11-18'
            lesson.payment_version = original
            return reply({
              lesson_id: lesson.id,
              price: lesson.price,
              paid_on: lesson.paid_on,
              version: original,
            } satisfies Models['PaymentView'])
          }
          lesson.price = 2100
          lesson.paid_on = writes.length === 2 ? '2026-12-20' : null
          lesson.payment_version = writes.length === 2 ? changed : null
          return route.fulfill({
            status: 409,
            json: { code: 'payment_changed', detail: 'Конфликт' },
          })
        default:
          throw Error('Неожиданный запрос ' + url.pathname)
      }
    })
    await page.goto('/tutor/finance')
    const graph = page.getByRole('group', { name: 'Поступления за шесть месяцев' })
    await expect(graph.getByRole('button')).toHaveCount(6)
    await expect(graph.getByRole('button', { name: /Июль 2026, 0 ₽/ })).toBeVisible()
    await expect(graph.getByRole('button', { name: /Декабрь 2026, 1\s800 ₽/ })).toBeVisible()
    const forecast = page.locator('.fn-forecast')
    await expect(forecast.getByRole('heading')).toHaveText('Прогноз на декабрь')
    await expect(forecast.locator('strong')).toHaveText(/1\s800 ₽/)
    const selected = page.locator('.fn-plot [aria-pressed=true]')
    await page.locator('.ledger-row').click()
    const card = page.getByRole('dialog')
    const input = card.getByLabel('Дата оплаты')
    const save = card.getByRole('button', { name: 'Сохранить', exact: true })
    const clear = card.getByRole('button', { name: 'Снять оплату', exact: true })
    await expect.poll(() => months.length).toBe(6)
    const dueBefore = outstandingRequests
    months.length = 0
    await card.getByRole('button', { name: /^Оплачено/ }).click()
    await input.fill('2026-11-18')
    await save.click()
    await expect(page.locator('.fn-plot [aria-label^="Ноябрь"]')).toHaveAttribute(
      'aria-label',
      /Ноябрь 2026, 1\s800 ₽/,
    )
    await expect(selected).toHaveAttribute('aria-label', /Декабрь 2026, 0 ₽/)
    await expect(forecast.locator('strong')).toHaveText('0 ₽')
    await expect(card).toContainText('Оплачено 18 ноя')
    expect(months.sort()).toEqual(['2026-11', '2026-12'])
    expect(outstandingRequests).toBe(dueBefore)
    months.length = 0
    await card.getByRole('button', { name: /^Оплачено/ }).click()
    await input.fill(draft)
    await save.click()
    await expect(card.getByRole('alert')).toContainText('Оплата изменилась')
    await expect(card).toContainText('Оплачено 20')
    await expect(page.locator('.ledger-row')).toContainText(/2\s100/)
    await expect(selected).toHaveAttribute('aria-label', /Декабрь 2026, 2\s100 ₽/)
    expect(months.sort()).toEqual(['2026-11', '2026-12'])
    months.length = 0
    await expect(input).toHaveValue(draft)
    await expect(save).toBeDisabled()
    await expect(clear).toBeDisabled()
    await card.getByRole('button', { name: 'Продолжить с новыми данными' }).click()
    await expect(input).toHaveValue(draft)
    expect(writes).toEqual([
      { paid_on: '2026-11-18', version: first, price: 1800 },
      { paid_on: draft, version: original, price: 1800 },
    ])
    await save.click()
    await expect(card.getByRole('alert')).toContainText('Отметку оплаты уже сняли')
    await expect(card).toContainText('Не оплачено')
    await expect(input).toHaveValue(draft)
    await expect(save).toBeDisabled()
    await expect(clear).toBeDisabled()
    await expect(page.locator('.ledger-row')).toHaveCount(0)
    await expect(selected).toHaveAttribute('aria-label', /Декабрь 2026, 0 ₽/)
    await expect(page.locator('.fn-totals button').last()).toContainText(/2\s100/)
    await expect(forecast.locator('strong')).toHaveText(/2\s100 ₽/)
    await expect(forecast.getByText('За проведённые').locator('..')).toContainText(/2\s100 ₽/)
    expect(months).toEqual(['2026-12'])
    expect(writes).toHaveLength(3)
    expect(writes[2]).toEqual({ paid_on: draft, version: changed, price: 2100 })
  },
)
