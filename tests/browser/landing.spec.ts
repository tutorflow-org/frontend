import { expect, test } from '@playwright/test'
import { button } from './workspace'

test(
  'Лендинг и демо двух ролей работают без API',
  { tag: ['@UC-006', '@BR-065'] },
  async ({ page }) => {
    const api: string[] = []
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/api/**', (route) => {
      api.push(route.request().method())
      return route.abort()
    })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /Меньше\s*рутины\s*Больше\s*времени/i,
    )
    const register = page.getByRole('link', { name: 'Начать бесплатно' })
    await expect(register).toHaveAttribute('href', '/register')
    await expect(page.locator('header').getByRole('link', { name: 'Войти' })).toHaveAttribute(
      'href',
      '/login',
    )
    await expect(page.locator('[data-switch], .dock, #objects, #panel, .night')).toHaveCount(0)
    await expect(page.locator('.flow-stop :is(input, select, textarea, button, form)')).toHaveCount(
      0,
    )
    await expect(page.locator('main')).not.toContainText(/Лемур|тариф|ИИ-помощник/i)
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height })
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width)
      await expect(register).toBeInViewport()
      await expect(page.locator('.fox img')).toBeInViewport()
      if (process.env.CABINET_SHOTS && test.info().project.name === 'chromium') {
        await page.screenshot({ path: process.env.CABINET_SHOTS + '/fennec-' + width + '.png' })
      }
    }
    await button(page, 'Открыть демо').click()
    await expect(page).toHaveURL(/#fennec-demo$/)
    const demo = page.locator('#demo')
    await demo.getByRole('button', { name: /Аня Смирнова/ }).click()
    await demo.getByRole('button', { name: 'Выдать задание' }).click()
    await expect(demo).toHaveAttribute('data-viewer', 'student')
    await demo.getByLabel('Ваш ответ').fill('40')
    await demo.getByRole('button', { name: 'Сдать работу' }).click()
    await demo.getByRole('button', { name: 'Проверить ответ' }).click()
    await expect(demo).toHaveAttribute('data-viewer', 'teacher')
    await expect(demo.locator('.tour-reply')).toHaveText('40')
    await expect(demo.locator('.tour-correct')).toContainText('Верно')
    expect(api).toEqual([])
    expect(errors).toEqual([])
  },
)

test('Навигация по возможностям поддерживает клавиатуру и возврат назад', async ({ page }) => {
  await page.goto('/#fennec-students')
  const roster = page
    .getByRole('button', { name: 'Ученики', exact: true })
    .and(page.locator('[data-feature]'))
  await expect(roster).toHaveAttribute('aria-current', 'location')
  await roster.press('ArrowRight')
  await expect(page).toHaveURL(/#fennec-finance$/)
  await page.goBack()
  await expect(roster).toHaveAttribute('aria-current', 'location')
  await roster.press('End')
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/#fennec-schedule$/)
})

test('Ученик видит инструкции по приглашению, реальная регистрация доступна репетитору', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#lemur')
  await expect(page.locator('.fox img')).toBeInViewport()
  await expect(page.locator('[data-switch], .night')).toHaveCount(0)
  const menu = button(page, 'Меню')
  await menu.press('Enter')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'О платформе' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await menu.click()
  await page.locator('header').getByRole('link', { name: 'Как начать' }).click()
  await expect(page).toHaveURL(/#fennec-start$/)
  const start = page.locator('#start')
  await expect(start.getByRole('link', { name: 'Создать кабинет' })).toHaveAttribute(
    'href',
    '/register',
  )
  const student = start.getByRole('article', { name: 'Ученику' })
  await expect(student).toContainText('личную ссылку')
  await expect(student.getByRole('link')).toHaveAttribute('href', '/login')
  await page.getByRole('tab', { name: 'Ученику' }).click()
  await expect(page.getByRole('tabpanel')).toContainText('личную ссылку')
  await page.getByRole('tab', { name: 'Ученику' }).press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Вход' })).toHaveAttribute('aria-selected', 'true')
  await button(page, 'Как восстановить пароль?').click()
  await expect(page.getByRole('link', { name: 'Перейти ко входу' })).toHaveAttribute(
    'href',
    '/login',
  )
})
