import { expect, test, type Page } from '@playwright/test'
import { randomBytes, randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { button, openWorkspace, registrationCode } from './workspace'

async function requestCode(page: Page) {
  const buttonCode = button(page, 'Получить код')
  const send = async () => {
    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/registrations') && r.request().method() === 'POST',
    )
    await buttonCode.click()
    return saved
  }
  let response = await send()
  if (response.status() === 429) {
    const delay = Number(response.headers()['retry-after'])
    expect(delay).toBeLessThanOrEqual(60)
    test.setTimeout(test.info().timeout + delay * 1000 + 3000)
    await wait(delay * 1000 + 1200)
    response = await send()
  }
  expect(response.status()).toBe(202)
  return registrationCode((await response.json()).registration_id)
}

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
  const code = await requestCode(recipient)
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
      await button(student, 'Подтвердить почту').click()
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
      await button(student, 'Подтвердить почту').click()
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
