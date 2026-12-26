import { expect, test } from '@playwright/test'
import { button } from './workspace'

test(
  'Лендинг и демо двух ролей работают без API',
  { tag: ['@UC-006', '@BR-065'] },
  async ({ page }) => {
    const api: string[] = []
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route(
      (url) => url.pathname.startsWith('/api/'),
      (route) => {
        api.push(route.request().method())
        return route.abort()
      },
    )
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /Меньше\s*рутины\s*Больше\s*времени/i,
    )
    const register = page.getByRole('link', { name: 'Начать бесплатно' })
    await expect(register).toHaveAttribute('href', '#fennec-signup')
    await expect(page.locator('header').getByRole('link', { name: 'Регистрация' })).toHaveAttribute(
      'href',
      '#fennec-signup',
    )
    await expect(page.locator('header').getByRole('link', { name: 'Войти' })).toHaveAttribute(
      'href',
      '/login',
    )
    await expect(page.locator('[data-switch], .dock, #objects, .night')).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText(/Лемур/i)
    await expect(page.locator('[data-feature]')).toHaveText([
      'Расписание',
      'Ученики',
      'Домашка',
      'Оплаты',
      'ИИ-помощник',
    ])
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
  await expect(page).toHaveURL(/#fennec-homework$/)
  await page.goBack()
  await expect(roster).toHaveAttribute('aria-current', 'location')
  await roster.press('End')
  await expect(page).toHaveURL(/#fennec-ai$/)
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
  await page.locator('header').getByRole('link', { name: 'Тарифы' }).click()
  await expect(page).toHaveURL(/#fennec-pricing$/)
  await expect(page.locator('#pricing')).toBeInViewport()
  await page.getByRole('tab', { name: 'Ученику' }).click()
  await expect(page.locator('#answers-student')).toContainText('личную ссылку')
  await page.getByRole('tab', { name: 'Ученику' }).press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Тарифы' })).toHaveAttribute('aria-selected', 'true')
  await button(page, 'Сколько стоит подписка?').click()
  await expect(page.locator('#answer-plans-1')).toContainText('4 900 ₽')
  await page.getByRole('tab', { name: 'Тарифы' }).press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Вход' })).toHaveAttribute('aria-selected', 'true')
  await button(page, 'Как восстановить пароль?').click()
  await expect(page.getByRole('link', { name: 'Перейти ко входу' })).toHaveAttribute(
    'href',
    '/login',
  )
})

test('Задание из ИИ-помощника можно открыть в домашней работе', async ({ page }) => {
  await page.goto('/#fennec-ai')
  const question = page.locator('.ai-question')
  await expect(question).not.toBeEmpty()
  const first = await question.innerText()
  await button(page, 'Ещё вариант').click()
  await expect(question).not.toHaveText(first)
  const draft = await question.innerText()
  await button(page, 'В домашнюю работу').click()
  await expect(page).toHaveURL(/#fennec-homework$/)
  await expect(page.locator('#teacher-side')).toContainText(draft)
})

test('Тарифы, годовая скидка, сравнение и выбор в форме регистрации', async ({ page }) => {
  await page.goto('/#fennec-compare')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('switch').click()
  await expect(dialog.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  await expect(dialog.getByRole('row', { name: /Пробный период/ })).toContainText('14 дней')
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(page).toHaveURL(/#fennec-pricing$/)
  const prices = page.locator('#pricing .fare strong')
  await expect(prices).toHaveText(['1 900 ₽', '4 900 ₽'])
  await page
    .locator('#pricing')
    .getByRole('button', { name: /На год/ })
    .click()
  await expect(prices).toHaveText(['1 615 ₽', '4 165 ₽'])
  await button(page, 'Сравнить тарифы').click()
  await expect(dialog).toContainText('19 380 ₽')
  await expect(dialog).toContainText('49 980 ₽')
  await dialog.getByRole('button', { name: 'Выбрать тариф «Про»' }).click()
  await expect(page).toHaveURL(/#fennec-signup$/)
  const signup = page.locator('#signup')
  const summary = signup.getByRole('status')
  await expect(summary).toBeInViewport()
  await expect(summary).toHaveText('«Про» · 4 165 ₽ в месяц · 49 980 ₽ за год')
  const email = signup.getByLabel('Почта', { exact: true })
  await email.fill('tutor@example.com')
  await page.goBack()
  await expect(page).toHaveURL(/#fennec-pricing$/)
  await button(page, 'На месяц').click()
  await button(page, 'Подробнее о «Старте»').click()
  await expect(dialog).toHaveAccessibleName('Тариф «Старт»')
  await button(page, 'Выбрать «Старт»').click()
  await expect(summary).toHaveText('«Старт» · 1 900 ₽ в месяц')
  await expect(email).toHaveValue('tutor@example.com')
})
