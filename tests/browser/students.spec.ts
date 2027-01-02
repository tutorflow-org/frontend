import { test, expect, type Page } from '@playwright/test'
import { Temporal } from '@js-temporal/polyfill'
import { button, openWorkspace, profileAction, workspaceGet } from './workspace'

async function openCard(page: Page) {
  await page.getByRole('navigation').getByRole('link', { name: 'Ученики' }).click()
  await page.locator('[data-ui="student-row"]').click()
  await expect(page.getByRole('dialog')).toBeVisible()
}

test(
  'две вкладки сохраняют только изменённые поля',
  { tag: ['@UC-066', '@BR-056'] },
  async ({ page }) => {
    await openWorkspace(page)
    await openCard(page)
    const other = await page.context().newPage()
    await other.goto(page.url())
    for (const tab of [page, other]) await button(tab, 'Изменить карточку').click()
    await page.locator('[name="name"]').fill('Анна Петрова')
    await other.getByLabel('Личные заметки').fill('Домашнее задание в тетради')
    await button(page, 'Сохранить').click()
    await expect(page.getByRole('dialog')).toContainText('Анна Петрова')
    await button(other, 'Сохранить').click()
    await expect(other.getByRole('dialog')).toContainText('Домашнее задание в тетради')
    await expect(other.getByRole('dialog')).toContainText('Анна Петрова')
    await other.close()
    await page.reload()
    await expect(page.getByRole('dialog')).toContainText('Домашнее задание в тетради')
  },
)

test(
  'архив освобождает время и возвращает расписание по выбору',
  { tag: ['@UC-049', '@UC-073', '@BR-042'] },
  async ({ page }) => {
    const local = Temporal.Now.plainDateISO('Asia/Krasnoyarsk').add({ days: 5 }).toString()
    await openWorkspace(page, { timezone: 'Asia/Krasnoyarsk', start: local + 'T13:00:00+07:00' })
    const lesson = page.locator('[data-ui="agenda"] [data-ui="lesson-row"]')
    await expect(lesson).toBeVisible()
    await expect(lesson).toContainText('13:00')
    await openCard(page)
    await page.getByRole('tab', { name: /Контакты|Связь/ }).click()
    await button(page, 'В архив').click()
    await expect(page.locator('[data-ui="student-change"]')).toContainText('13:00')
    await button(page, 'Перенести в архив').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('[data-ui="student-row"]')).toHaveCount(0)
    await expect((await workspaceGet(page, '/api/lessons')).json()).resolves.toEqual([])
    await page.getByRole('button', { name: /^Архив\s*1$/ }).click()
    await page.locator('[data-ui="student-row"]').click()
    await page.getByRole('tab', { name: /Контакты|Связь/ }).click()
    await button(page, 'Вернуть из архива').click()
    await button(page, 'Вернуть с расписанием').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: /^Активные\s*1$/ }).click()
    await expect(page.locator('[data-ui="student-row"]')).toContainText('13:00')
    await expect((await workspaceGet(page, '/api/lessons')).json()).resolves.toHaveLength(1)
  },
)

test(
  'удаление пустой карточки требует подтверждения',
  { tag: ['@UC-051', '@BR-042'] },
  async ({ page }) => {
    await openWorkspace(page)
    await page.getByRole('navigation').getByRole('link', { name: 'Ученики' }).click()
    await button(page, 'Добавить ученика').click()
    await page.locator('[name="name"]').fill('Создан по ошибке')
    await page.locator('[data-ui="save-student"]').click()
    const row = page.locator('[data-ui="student-row"]').filter({ hasText: 'Создан по ошибке' })
    await row.click()
    await page.getByRole('tab', { name: /Контакты|Связь/ }).click()
    await button(page, 'Удалить карточку').click()
    await expect(page.getByRole('dialog')).toContainText('без возможности восстановления')
    await button(page, 'Удалить').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(row).toHaveCount(0)
    await expect(page.locator('[data-ui="student-row"]')).toHaveCount(1)
  },
)

test(
  'часовой пояс меняет отображение, сохраняя исходный момент урока',
  { tag: ['@UC-061', '@BR-052'] },
  async ({ page }) => {
    // В 11:00 Красноярска и 07:00 Москвы «Сегодня» означает один и тот же день.
    await page.clock.setFixedTime(new Date().setUTCHours(4, 0, 0, 0))
    await openWorkspace(page)
    const time = page.locator('[data-ui="agenda"] [data-ui="lesson-row"] .v-clock')
    await expect(time).toHaveText(/^12:00\s*13:00$/)
    const original = (await (await workspaceGet(page, '/api/lessons')).json())[0].starts_at
    for (const [zone, expected] of [
      ['Europe/Moscow', /^08:00\s*09:00$/],
      ['', /^12:00\s*13:00$/],
    ] as const) {
      await profileAction(page, 'Настройки профиля')
      await button(page, 'Часовой пояс').click()
      if (zone) {
        const search = page.getByRole('combobox', { name: 'Поиск города или часового пояса' })
        await search.fill('москва')
        await expect(page.getByRole('option', { name: /Москва/ })).toContainText(zone)
        await search.press('Enter')
      } else {
        await page.getByRole('option', { name: 'Автоматически', exact: true }).click()
      }
      await button(page, 'Сохранить').click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.reload()
      await expect(page.locator('[data-ui="agenda"]')).toBeVisible()
      await expect(
        page.locator('[data-ui="agenda"]').getByRole('button', { name: /^Сегодня/ }),
      ).toHaveAttribute('aria-expanded', 'true')
      await expect(time).toHaveText(expected)
      const lessons = await (await workspaceGet(page, '/api/lessons')).json()
      expect(lessons.map((row: { starts_at: string }) => row.starts_at)).toEqual([original])
    }
  },
)

test(
  'Прямая ссылка на ученика работает даже при сбое общего списка занятий',
  { tag: ['@UC-066'] },
  async ({ page }) => {
    await openWorkspace(page)
    await openCard(page)
    await expect(page.getByRole('dialog')).toContainText('Анна Орлова')
    await page.route(/\/api\/lessons(\?|$)/, (route) =>
      route.fulfill({ status: 503, json: { detail: 'Список временно недоступен' } }),
    )
    await page.reload()
    await expect(page.locator('main')).toContainText('Не удалось загрузить данные')
    await expect(page.getByRole('dialog')).toContainText('Анна Орлова')
    await expect(button(page, 'Изменить карточку')).toBeVisible()
  },
)
