import { expect, test, type Page } from '@playwright/test'
import { randomBytes, randomUUID } from 'node:crypto'
import { button, openWorkspace, registrationCode, submitAuth, workspaceGet } from './workspace'

async function issueInvitation(page: Page) {
  const changed = page.waitForResponse(
    (r) => r.url().endsWith('/connection') && r.request().method() === 'POST',
  )
  await page.locator('[data-ui="issue-invitation"]').click()
  const invitation = await changed
  expect(invitation.status()).toBe(200)
  const { token } = await invitation.json()
  await expect(page.locator('[data-ui="student-connection"]')).toContainText('Ожидает подключения')
  return '/invite#' + token
}

async function startInvitation(page: Page, recipient: Page) {
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000)
  start.setUTCMinutes(0, 0, 0)
  await openWorkspace(page, { timezone: 'Asia/Krasnoyarsk', start: start.toISOString() })
  await page.getByRole('navigation').getByRole('link', { name: 'Ученики' }).click()
  await page.locator('[data-ui="student-row"]').click()
  await recipient.goto(await issueInvitation(page))
  await expect(recipient.locator('[data-ui="invitation"]')).toContainText('Инна Комарова')
  await button(recipient, 'Зарегистрироваться').click()
  const password = randomBytes(18).toString('hex')
  await recipient.locator('[name=email]').fill(randomUUID() + '@example.com')
  await recipient.locator('[name=password]').fill(password)
  await recipient.locator('[name=password_confirmation]').fill(password)
  const response = await submitAuth(recipient, 'Получить код', 'registrations')
  const code = await registrationCode((await response.json()).registration_id)
  await recipient.locator('[name=code]').fill(code)
}
async function confirmAction(page: Page, title: string) {
  await button(page, title).click()
  await page.getByRole('alertdialog').getByRole('button', { name: title, exact: true }).click()
}
test(
  'Ученик видит расписание до отключения и не может открыть рабочие действия репетитора',
  { tag: ['@UC-002', '@UC-010', '@UC-040', '@UC-041', '@UC-050', '@BR-002', '@BR-036', '@BR-043'] },
  async ({ page, browser }) => {
    const student = await browser.newPage({
      baseURL: test.info().project.use.baseURL,
      viewport: { width: 390, height: 844 },
      timezoneId: 'Asia/Krasnoyarsk',
    })
    try {
      await startInvitation(page, student)
      await submitAuth(student, 'Подтвердить почту', 'registrations/confirm')
      await expect(student.locator('[data-ui="student-home"]')).toBeVisible()
      await expect(student.locator('[data-ui="lesson-row"]')).toContainText('Инна Комарова')
      await expect(student.getByRole('navigation').getByText('Финансы')).toHaveCount(0)
      for (const [width, height] of [
        [390, 844],
        [1366, 768],
        [1920, 1080],
      ] as const) {
        await student.setViewportSize({ width, height })
        await expect
          .poll(() => student.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width)
        if (process.env.CABINET_SHOTS && test.info().project.name === 'chromium')
          await student.screenshot({ path: process.env.CABINET_SHOTS + '/home-' + width + '.png' })
      }
      await student.setViewportSize({ width: 390, height: 844 })
      await student.locator('[data-ui="lesson-row"]').click()
      await expect(student.getByRole('dialog')).toContainText('Инна Комарова')
      await expect(student.getByRole('dialog')).not.toContainText('₽')
      const link = student.url()
      await student.keyboard.press('Escape')
      await student.getByRole('navigation').getByRole('link', { name: 'Расписание' }).click()
      await expect(student.locator('[data-ui="calendar"]')).toBeVisible()
      await expect(button(student, 'Занятие')).toHaveCount(0)
      await student.goto('/finance?panel=new-lesson')
      await expect(student.getByText('Страница не найдена')).toBeVisible()
      await expect(student.getByRole('dialog')).toHaveCount(0)
      await page.reload()
      await expect(page.locator('[data-ui="student-connection"]')).toContainText('Подключён')
      await confirmAction(page, 'Отключить аккаунт')
      await expect(page.locator('[data-ui="student-connection"]')).toContainText('Не приглашён')
      await student.goto(link)
      await expect(student.getByRole('dialog')).toContainText('Занятие недоступно')
      await expect(student.locator('[data-ui="student-home"]')).toContainText(
        'Пока нет подключённых',
      )
      const second = await issueInvitation(page)
      await student.goto(second)
      await expect(button(student, 'Подключиться')).toBeVisible()
      await page.reload()
      await expect(page.locator('[data-ui="student-connection"]')).toContainText(
        'Ожидает подключения',
      )
      await button(student, 'Подключиться').click()
      await expect(student.locator('[data-ui="lesson-row"]')).toHaveCount(1)
      await student.goto(second)
      await expect(student.getByRole('heading', { name: 'Вы уже подключены' })).toBeVisible()
      await expect(button(student, 'Подключиться')).toHaveCount(0)
    } finally {
      await student.close()
    }
  },
)
test(
  'Отзыв во время регистрации оставляет кабинет без связи',
  { tag: ['@UC-002', '@BR-001', '@BR-010'] },
  async ({ page, browser }) => {
    const student = await browser.newPage({ baseURL: test.info().project.use.baseURL })
    try {
      await startInvitation(page, student)
      await confirmAction(page, 'Отозвать ссылку')
      await expect(page.locator('[data-ui="student-connection"]')).toContainText('Не приглашён')
      await submitAuth(student, 'Подтвердить почту', 'registrations/confirm')
      await expect(
        student.getByText(/Аккаунт создан. Приглашение больше не действует/),
      ).toBeVisible()
      await button(student, 'Перейти в кабинет').click()
      await expect(student.locator('[data-ui="student-home"]')).toContainText(
        'Пока нет подключённых',
      )
    } finally {
      await student.close()
    }
  },
)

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
