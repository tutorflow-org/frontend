import { expect, type Page } from '@playwright/test'
import { randomBytes, randomUUID } from 'node:crypto'
import { button, openWorkspace, registrationCode, submitAuth } from './workspace'

export async function issueInvitation(page: Page) {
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

export async function startInvitation(page: Page, recipient: Page) {
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000)
  start.setUTCMinutes(0, 0, 0)
  await openWorkspace(page, { timezone: 'Asia/Krasnoyarsk', start: start.toISOString() })
  await page.getByRole('navigation').getByRole('link', { name: 'Ученики' }).click()
  await page.locator('[data-ui="student-row"]').click()
  await page.getByRole('tab', { name: /Контакты|Связь/ }).click()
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

export async function connectStudent(tutor: Page, student: Page) {
  await startInvitation(tutor, student)
  await submitAuth(student, 'Подтвердить почту', 'registrations/confirm')
  await expect(student).toHaveURL(/\/student\/home$/)
  await expect(student.locator('[data-ui="student-home"]')).toBeVisible()
  await expect(student.locator('[data-ui="study-tasks"]')).toBeVisible()
}

export async function openConnectedLesson(page: Page) {
  await page.reload()
  const card = page.locator('[data-ui="student-card"]')
  await expect(card.locator('[data-ui="student-connection"]')).toContainText('Подключён')
  await card.getByRole('tab', { name: /Занятия|Уроки/ }).click()
  await card.locator('[data-ui="lesson-row"]').click()
  await expect(page.getByRole('dialog', { name: 'Занятие', exact: true })).toBeVisible()
}
