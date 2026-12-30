import { expect, test } from '@playwright/test'
import { button, submitAuth, openWorkspace, workspaceGet } from './workspace'
import { startInvitation } from './invitations'
test(
  'Выдача комплекта материалов, прочтение и отзыв доступа для одного ученика',
  { tag: ['@BR-041', '@UC-037', '@UC-045', '@UC-046', '@UC-052'] },
  async ({ page, browser }) => {
    test.setTimeout(80000)
    const student = await browser.newPage({
      baseURL: test.info().project.use.baseURL,
      viewport: { width: 390, height: 844 },
      timezoneId: 'Asia/Krasnoyarsk',
    })
    try {
      await startInvitation(page, student)
      await submitAuth(student, 'Подтвердить почту', 'registrations/confirm')
      await expect(student.locator('[data-ui="student-home"]')).toBeVisible()
      await page.reload()
      await expect(page.locator('[data-ui="student-connection"]')).toContainText('Подключён')
      await page.getByRole('dialog').locator('[data-ui="lesson-row"]').click()
      await button(page, 'Прикрепить материалы').click()
      const png = await page.evaluate(
        () => document.createElement('canvas').toDataURL().split(',')[1]!,
      )
      const fixture = Buffer.from(png, 'base64')
      await page.locator('input[type=file]').setInputFiles([
        { name: 'Таблица.png', mimeType: 'image/png', buffer: fixture },
        { name: 'Ошибка.png', mimeType: 'image/png', buffer: Buffer.from('bad') },
      ])
      await button(page, 'Прикрепить к занятию').click()
      const prepared = page.locator('[data-ui="prepared-file"]')
      await expect(prepared.first()).toContainText('Готово к отправке')
      await expect(prepared.last().getByRole('alert')).toBeVisible()
      expect(await (await workspaceGet(student, '/api/student/materials')).json()).toEqual([])
      await prepared.last().getByRole('button', { name: 'Убрать' }).click()
      await page.getByLabel('Ссылка', { exact: true }).fill('https://example.org/tasks')
      await button(page, 'Добавить ссылку').click()
      await button(page, 'Прикрепить к занятию').click()
      const rows = '[data-ui="material-row"]'
      await expect(page.getByRole('dialog').locator(rows)).toHaveCount(2)
      await student.goto('/notifications?unread=1')
      const notices = student
        .locator('[data-ui="notice-row"]')
        .filter({ hasText: 'Новые материалы' })
      await expect(notices).toHaveCount(1)
      await expect(notices).toContainText('Новые материалы · 2')
      await notices.click()
      await expect(student.getByRole('dialog').locator(rows)).toHaveCount(2)
      await button(student, 'Получить ссылку').click()
      await expect(student.getByRole('link', { name: 'Открыть example.org' })).toHaveAttribute(
        'href',
        'https://example.org/tasks',
      )
      const download = student.waitForEvent('download')
      await button(student, 'Скачать').click()
      expect((await download).suggestedFilename()).toBe('Таблица.png')
      await student.keyboard.press('Escape')
      await expect(notices).toHaveCount(0)
      await student.getByRole('link', { name: 'Все', exact: true }).click()
      await expect(notices).toHaveCount(1)
      await expect(notices.locator('[aria-label="Не прочитано"]')).toHaveCount(0)
      await page.goto('/materials')
      await button(page, 'Получить ссылку').click()
      await expect(page.getByRole('link', { name: 'Открыть example.org' })).toHaveAttribute(
        'href',
        'https://example.org/tasks',
      )
      const file = page.locator(rows).filter({ hasText: 'Таблица.png' })
      await file.getByRole('button', { name: 'Управление' }).click()
      await button(page, 'Добавить в библиотеку').click()
      await button(page, 'Библиотека').click()
      await expect(file).toBeVisible()
      await file.getByRole('button', { name: 'Отправить ученику' }).click()
      await page.getByRole('combobox', { name: 'Ученик' }).selectOption({ label: 'Анна Орлова' })
      await button(page, 'Отправить').click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await student.goto('/notifications?unread=1')
      await expect(notices).toHaveCount(1)
      await button(student, 'Прочитать все').click()
      await expect(notices).toHaveCount(0)
      await student.reload()
      await expect(student.getByText('Непрочитанных уведомлений нет')).toBeVisible()
      await student.getByRole('link', { name: 'Все', exact: true }).click()
      await expect(notices).toHaveCount(2)
      await notices.filter({ hasText: 'Новые материалы · 1' }).click()
      await expect(student).toHaveURL(/\/materials\?batch=/)
      await expect(student.locator(rows)).toHaveCount(1)
      await student.getByRole('link', { name: 'Все материалы' }).click()
      await expect(student.locator(rows)).toHaveCount(2)
      await expect(
        student.locator(rows).filter({ hasText: 'Таблица.png' }).getByRole('listitem'),
      ).toHaveCount(2)
      await file.getByRole('button', { name: 'Управление' }).click()
      await page.getByRole('button', { name: /Закрыть доступ в уроках и отправках/ }).click()
      await expect(page.getByRole('alertdialog')).toContainText('2')
      await button(page, 'Подтвердить').click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(file).toBeVisible()
      await student.reload()
      await expect(student.locator(rows)).toHaveCount(1)
      await expect(student.locator(rows)).not.toContainText('Таблица.png')
    } finally {
      await student.close()
    }
  },
)

test(
  'Отключение одного напоминания сохраняется после перезагрузки',
  { tag: ['@UC-038', '@BR-035'] },
  async ({ page }) => {
    await openWorkspace(page)
    await page.goto('/?panel=settings')
    const day = page.getByRole('checkbox', { name: 'За сутки до занятия' })
    await expect(day).toBeChecked()
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/api/me/reminders') && r.request().method() === 'PUT',
    )
    await day.click()
    expect((await response).ok()).toBe(true)
    await expect(day).not.toBeChecked()
    await page.reload()
    await expect(day).not.toBeChecked()
    await expect(page.getByRole('checkbox', { name: 'За час до занятия' })).toBeChecked()
    await page.keyboard.press('Escape')
    await page.goto('/materials')
    for (const [width, height] of [
      [390, 844],
      [1366, 768],
      [1920, 1080],
    ] as const) {
      await page.setViewportSize({ width, height })
      await expect(button(page, 'В библиотеку')).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width)
    }
  },
)

test(
  'Потерянный ответ о сохранении в библиотеке не дублирует запись',
  { tag: ['@UC-046', '@UC-053'] },
  async ({ page }) => {
    await openWorkspace(page)
    await page.goto('/materials')
    await button(page, 'В библиотеку').click()
    const url = page.getByLabel('Ссылка', { exact: true })
    await url.fill('https://example.org/reader')
    await page.keyboard.press('Escape')
    await button(page, 'Остаться').click()
    await expect(url).toHaveValue('https://example.org/reader')
    await button(page, 'Добавить ссылку').click()
    let writes = 0
    await page.route('**/api/materials/*/library', async (route) => {
      const response = await route.fetch()
      expect(response.ok()).toBe(true)
      writes++
      await route.abort()
    })
    await button(page, 'Сохранить в библиотеке').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(writes).toBe(1)
    await page.reload()
    await button(page, 'Библиотека').click()
    const files = page.locator('[data-ui="material-row"]')
    await expect(files).toHaveCount(1)
    await button(page, 'Управление').click()
    await button(page, 'Удалить везде').click()
    await expect(page.getByRole('alertdialog')).toContainText('Скачанные копии')
    await button(page, 'Подтвердить').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.reload()
    await button(page, 'Библиотека').click()
    await expect(page.getByText('Материалов пока нет')).toBeVisible()
    await expect(files).toHaveCount(0)
  },
)
