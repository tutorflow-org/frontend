import { test, expect, type Page } from '@playwright/test'
import { openWorkspace, button } from './workspace'
import { connectStudent, openConnectedLesson } from './invitations'

async function choose(page: Page, field: RegExp, option: RegExp) {
  await page.getByRole('button', { name: field }).click()
  await page.getByRole('menuitemradio', { name: option }).click()
}

test(
  'Без подключения можно исправить условие и срок, отмена сохраняет историю',
  { tag: ['@BR-021', '@BR-026'] },
  async ({ page }) => {
    await openWorkspace(page)
    await page.goto('/tutor/work')
    await button(page, 'Новое задание').click()
    await page.getByRole('combobox', { name: 'Ученик' }).click()
    await page.getByRole('option', { name: 'Анна Орлова' }).click()
    await page.getByLabel('Название задания').fill('Чтение')
    await page.getByLabel('Условие', { exact: true }).fill('Прочитайте § 10')
    await choose(page, /^Как сдать/, /^Достаточно отметки/)
    await expect(page.getByRole('dialog')).toContainText('Ученик пока не подключён')
    await page.getByLabel('Ссылка', { exact: true }).fill('https://example.org/reading')
    await button(page, 'Добавить ссылку').click()
    await button(page, 'Выдать задание').click()
    const row = page.locator('[data-ui="homework-row"]')
    await expect(row).toHaveCount(1)
    await row.click()
    await button(page, 'Изменить условие').click()
    await button(page, 'Убрать').click()
    await button(page, 'Закрыть').click()
    await expect(page.getByRole('alertdialog')).toContainText('Выйти без сохранения?')
    await button(page, 'Остаться').click()
    await page.getByLabel('Условие', { exact: true }).fill('Прочитайте § 12')
    await button(page, 'Сохранить условие').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await row.click()
    await expect(page.getByRole('dialog')).toContainText('Прочитайте § 12')
    await button(page, 'Изменить срок').click()
    const year = new Date().getFullYear() + 1
    await page.getByRole('checkbox', { name: 'Без срока' }).uncheck()
    await page.getByLabel('Дата сдачи', { exact: true }).fill(year + '-03-15')
    await page.locator('input[name=due-time]').fill('13:40')
    await button(page, 'Сохранить срок').click()
    await expect(row).toContainText('13:40')
    await row.click()
    await button(page, 'Отменить задание').click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Отменить задание' }).click()
    await expect(row).toContainText('Отменено')
    await expect(page).toHaveURL(/\/tutor\/work$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.reload()
    await row.click()
    await expect(page.getByRole('dialog')).toContainText('Отменено')
    await expect(button(page, 'Изменить условие')).toHaveCount(0)
  },
)

test(
  'Задание к уроку сохраняет черновик, защищает заменённый ответ и принимает доработку',
  { tag: ['@BR-021', '@BR-025', '@BR-027', '@BR-030', '@BR-041', '@BR-056'] },
  async ({ page, browser }) => {
    test.setTimeout(120000)
    const student = await browser.newPage({
      baseURL: test.info().project.use.baseURL,
      viewport: { width: 390, height: 844 },
      timezoneId: 'Asia/Krasnoyarsk',
    })
    const item = (tab: Page) =>
      tab.locator('[data-ui="homework-row"]').filter({ hasText: 'Проверка орфографии' })
    const action = (tab: Page) => tab.getByRole('dialog')
    try {
      await connectStudent(page, student)
      await openConnectedLesson(page)
      await button(page, 'Новое задание').click()
      await expect(page).toHaveURL(/[?&]lesson=/)
      const lesson = new URL(page.url()).searchParams.get('lesson')
      await page.getByLabel('Название задания').fill('Проверка орфографии')
      await page.getByLabel('Условие', { exact: true }).fill('Запишите ответ')
      await page.getByLabel('Ссылка', { exact: true }).fill('https://example.org/grammar')
      await button(page, 'Добавить ссылку').click()
      const grading = page.getByRole('button', { name: /^Проверка / })
      await choose(page, /^Как сдать/, /^Достаточно отметки/)
      await expect(grading).toBeHidden()
      await choose(page, /^Как сдать/, /^Прислать решение/)
      await expect(grading).toBeVisible()
      await choose(page, /^Проверка /, /^Баллы/)
      await page.getByLabel('Максимум баллов').fill('4')
      const issued = page.waitForRequest(
        (r) => r.url().endsWith('/api/homework') && r.method() === 'POST',
      )
      await button(page, 'Выдать задание').click()
      expect((await issued).postDataJSON().lesson_id).toBe(lesson)
      await expect(item(page)).toHaveCount(1)
      await student.goto('/student/work')
      await item(student).click()
      await button(student, 'Вложение 1').click()
      await expect(student.getByRole('link', { name: 'Открыть example.org' })).toHaveAttribute(
        'href',
        'https://example.org/grammar',
      )
      await button(student, 'Написать ответ').click()
      await student.getByLabel('Ваше решение').fill('Пробный ответ')
      const png = await student.evaluate(
        () => document.createElement('canvas').toDataURL().split(',')[1]!,
      )
      await student.locator('input[type=file]').setInputFiles({
        name: 'Ответ.png',
        mimeType: 'image/png',
        buffer: Buffer.from(png, 'base64'),
      })
      await button(student, 'Сохранить черновик').click()
      await expect(action(student)).toHaveCount(0)
      await student.reload()
      await item(student).click()
      await expect(action(student)).toContainText('Сохранён черновик')
      const own = student.waitForEvent('download')
      const content = student.waitForResponse(/\/api\/student\/materials\/uploads\/[^/]+$/)
      await student
        .locator('[data-ui="homework-draft"]')
        .getByRole('button', { name: 'Вложение 1' })
        .click()
      expect((await content).ok()).toBe(true)
      expect((await own).suggestedFilename()).toMatch(/\.png$/)
      await button(student, 'Написать ответ').click()
      await expect(student.getByLabel('Ваше решение')).toHaveValue('Пробный ответ')
      await student.getByLabel('Ваше решение').fill('Первый ответ')
      await button(student, 'Сдать задание').click()
      await expect(item(student)).toContainText('На проверке')
      await page.goto('/tutor/work')
      await item(page).click()
      await expect(action(page)).toContainText('Первый ответ')
      await expect(action(page)).not.toContainText('Пробный ответ')
      const download = page.waitForEvent('download')
      await page
        .locator('[data-ui="homework-event"]')
        .filter({ hasText: 'Первый ответ' })
        .getByRole('button', { name: 'Вложение 1' })
        .click()
      expect((await download).suggestedFilename()).toMatch(/\.png$/)
      await button(page, 'Проверить').click()
      await page.getByLabel('Баллы из 4').fill('1')
      await item(student).click()
      await button(student, 'Заменить ответ').click()
      await student.getByLabel('Ваше решение').fill('Уточнение')
      await button(student, 'Сдать задание').click()
      await expect(action(student)).toHaveCount(0)
      await button(page, 'Сохранить результат').click()
      await expect(action(page)).toContainText('Задание изменилось')
      await page.goto('/tutor/work')
      await expect(item(page)).toContainText('На проверке')
      await item(page).click()
      await expect(action(page)).toContainText('Уточнение')
      await button(page, 'Вернуть на доработку').click()
      await page.getByLabel('Комментарий').fill('Приведи пример')
      await button(page, 'Вернуть ученику').click()
      await expect(item(page)).toContainText('На доработке')
      await student.reload()
      await item(student).click()
      await expect(action(student)).toContainText('Приведи пример')
      await button(student, 'Написать ответ').click()
      await student.getByLabel('Ваше решение').fill('Исправленное решение')
      await button(student, 'Сдать задание').click()
      await expect(action(student)).toHaveCount(0)
      await page.reload()
      await item(page).click()
      await expect(action(page)).toContainText('Исправленное решение')
      await button(page, 'Проверить').click()
      await page.getByLabel('Баллы из 4').fill('3.5')
      await page.getByLabel('Комментарий').fill('Верное решение')
      await button(page, 'Сохранить результат').click()
      await expect(item(page)).toContainText('Проверено')
      await student.reload()
      await expect(item(student)).toContainText('3.5 из 4')
      await item(student).click()
      await expect(action(student)).toContainText('Верное решение')
      await expect(button(student, 'Заменить ответ')).toHaveCount(0)
    } finally {
      await student.close()
    }
  },
)

test(
  'Уведомление открывает задание, отметка ученика даёт автоматический зачёт',
  { tag: ['@BR-027', '@UC-037'] },
  async ({ page, browser }) => {
    test.setTimeout(80000)
    const student = await browser.newPage({
      baseURL: test.info().project.use.baseURL,
      viewport: { width: 390, height: 844 },
      timezoneId: 'Asia/Krasnoyarsk',
    })
    try {
      await connectStudent(page, student)
      await page.goto('/tutor/work')
      await button(page, 'Новое задание').click()
      await page.getByRole('combobox', { name: 'Ученик' }).click()
      await page.getByRole('option', { name: 'Анна Орлова' }).click()
      await page.getByLabel('Название задания').fill('Чтение')
      await page.getByLabel('Условие', { exact: true }).fill('Прочитайте § 10')
      await choose(page, /^Как сдать/, /^Достаточно отметки/)
      await button(page, 'Выдать задание').click()
      const row = page.locator('[data-ui="homework-row"]')
      await expect(row).toHaveCount(1)
      await student.goto('/student/notifications?unread=1')
      await student.locator('[data-ui="notice-row"]').filter({ hasText: 'Новое задание' }).click()
      await expect(student.getByRole('dialog')).toContainText('Прочитайте § 10')
      await button(student, 'Отметить выполнение').click()
      await button(student, 'Подтвердить выполнение').click()
      await expect(student.getByRole('dialog')).toHaveCount(0)
      await page.reload()
      await expect(row).toContainText('Зачтено')
      await row.click()
      await button(page, 'Исправить результат').click()
      await page.getByRole('combobox', { name: 'Результат' }).selectOption('0')
      await button(page, 'Сохранить результат').click()
      await expect(row).toContainText('Не зачтено')
      await student.goto('/student/work')
      await expect(student.locator('[data-ui="homework-row"]')).toContainText('Не зачтено')
    } finally {
      await student.close()
    }
  },
)
