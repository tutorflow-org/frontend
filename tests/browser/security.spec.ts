import { expect, test, type Page } from '@playwright/test'
import { randomBytes, randomUUID } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { button, registrationCode, submitAuth, withinRequestBudget } from './workspace'

async function securityCode(email: string, opened: Set<string>) {
  const directory = process.env.DEV_MAILDIR
  if (!directory) throw new Error('Для теста нужен отдельный локальный DEV_MAILDIR.')
  let code: string | undefined
  await expect
    .poll(async () => {
      for (const file of await readdir(directory)) {
        if (opened.has(file)) continue
        const body = await readFile(join(directory, file), 'utf8')
        if (!body.includes('To: ' + email) || body.includes('X-Registration-ID:')) continue
        code = body.replace(/=\r?\n/g, '').match(/(?:=20|\s)(\d{6})\s*$/)?.[1]
        if (code) {
          opened.add(file)
          return true
        }
      }
      return false
    })
    .toBe(true)
  return code!
}

async function newPassword(page: Page, password: string) {
  await page.locator('[name="password"]').fill(password)
  await page.locator('[name="password_confirmation"]').fill(password)
}

test(
  'Смена пароля и почты, восстановление и вход в тот же аккаунт',
  {
    tag: ['@UC-057', '@UC-058', '@UC-059', '@BR-049', '@BR-050'],
  },
  async ({ page }) => {
    const opened = new Set<string>()
    const email = randomUUID() + '@example.com'
    const updated = randomUUID() + '@example.com'
    const initial = randomBytes(18).toString('hex')
    const password = randomBytes(18).toString('hex')
    const recovered = randomBytes(18).toString('hex')
    const registrationKey = randomUUID()
    const register = await withinRequestBudget(() =>
      page.request.post('/api/registrations', {
        headers: { 'Idempotency-Key': registrationKey },
        data: { email, password: initial, password_confirmation: initial },
      }),
    )
    await expect(register).toBeOK()
    const { registration_id } = await register.json()
    const confirmationKey = randomUUID()
    const codeFromMail = await registrationCode(registration_id)
    const confirmation = await withinRequestBudget(() =>
      page.request.post('/api/registrations/confirm', {
        headers: { 'Idempotency-Key': confirmationKey },
        data: { registration_id, code: codeFromMail },
      }),
    )
    await expect(confirmation).toBeOK()
    const { account_id } = await confirmation.json()

    await page.goto('/cabinet')
    await page.getByRole('button', { name: /Меню профиля/ }).click()
    await page.getByRole('menuitem', { name: 'Настройки' }).click()
    await button(page, 'Изменить пароль').click()
    await page.getByLabel('Текущий пароль', { exact: true }).fill(initial)
    await newPassword(page, password)
    await submitAuth(page, 'Сохранить пароль', 'me/password')
    await expect(page.getByText('Пароль изменён. Остальные сеансы завершены.')).toBeVisible()

    await button(page, 'Изменить почту').click()
    await page.getByLabel('Новая почта').fill(updated)
    await page.getByLabel('Текущий пароль', { exact: true }).fill(password)
    await submitAuth(page, 'Получить код', 'me/email-changes')
    await page.getByLabel('Код из письма').fill(await securityCode(updated, opened))
    await submitAuth(page, 'Подтвердить почту', 'me/email-changes/confirm')
    await expect(
      page.getByText('Почта для входа изменена. Остальные сеансы завершены.'),
    ).toBeVisible()

    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: /Меню профиля/ }).click()
    await page.getByRole('menuitem', { name: 'Выйти' }).click()
    await page.setViewportSize({ width: 375, height: 760 })
    await page.getByLabel('Почта').fill(updated)
    await button(page, 'Забыли пароль?').click()
    await expect(page.getByLabel('Почта для входа')).toHaveValue(updated)
    await submitAuth(page, 'Получить код', 'password-resets')
    await expect(page.getByText(/Если аккаунт/)).toContainText(updated)
    await expect(page.getByRole('button', { name: /Новый код через/ })).toBeDisabled()
    const code = await securityCode(updated, opened)
    await page.reload()
    await button(page, 'Забыли пароль?').click()
    await page.getByLabel('Почта для входа').fill(updated)
    await button(page, 'У меня есть код').click()
    await page.getByLabel('Код из письма').fill(code)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await newPassword(page, recovered)
    await submitAuth(page, 'Сохранить пароль', 'password-resets/confirm')
    await expect(page.getByText(/Войдите с новым паролем/)).toBeVisible()
    await expect(page.getByLabel('Почта')).toHaveValue(updated)
    await page.locator('[name="password"]').fill(recovered)
    await submitAuth(page, 'Войти', 'sessions')
    await expect(page.locator('[data-ui="agenda"]')).toBeVisible()
    expect((await (await page.request.get('/api/me/profile')).json()).id).toBe(account_id)
  },
)
