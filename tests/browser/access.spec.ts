import { expect, test } from '@playwright/test'
import { randomBytes, randomUUID } from 'node:crypto'
import { button, registrationCode, submitAuth } from './workspace'

test(
  'Возврат из почты сохраняет регистрацию, после подтверждения можно пропустить знакомство',
  { tag: ['@UC-001', '@BR-001', '@BR-005', '@BR-007'] },
  async ({ page }) => {
    const address = 'tutor-' + randomUUID() + '@example.com'
    const password = randomBytes(22).toString('hex')
    const backFromMail = () =>
      page.evaluate(() => {
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
      })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.locator('header').getByRole('link', { name: 'Войти' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.locator('[data-ui=demo]')).toHaveCount(0)
    await button(page, 'Регистрация репетитора').click()
    await expect(page).toHaveURL(/\/register$/)
    const email = page.locator('[name=email]')
    await email.fill(address)
    await backFromMail()
    await page.locator('[name=password]').fill(password)
    await expect(email).toHaveValue(address)
    await page.locator('[name=password_confirmation]').fill(password)
    const response = await submitAuth(page, 'Получить код', 'registrations')
    const { registration_id } = await response.json()
    const field = page.getByLabel('Код подтверждения')
    await field.fill('12')
    await backFromMail()
    const code = await registrationCode(registration_id)
    await expect(field).toHaveValue('12')
    await field.fill(code)
    await submitAuth(page, 'Подтвердить почту', 'registrations/confirm')
    await button(page, 'Пропустить').click()
    await expect(page).toHaveURL(/\/tutor\/home$/)
    await expect(page.locator('[data-ui=agenda]')).toBeVisible()
    await page.goto('/register')
    await expect(page).toHaveURL(/\/tutor\/home$/)
    await page.goto('/#fennec-signup')
    const section = page.locator('#signup')
    await expect(section.getByRole('link', { name: 'Открыть кабинет' })).toHaveAttribute(
      'href',
      '/cabinet',
    )
    await expect(section.getByLabel('Почта')).toHaveCount(0)
  },
)
