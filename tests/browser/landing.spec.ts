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
    await expect(page.getByRole('button', { name: 'Фенек', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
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
      await expect(button(page, 'Начать бесплатно')).toBeInViewport()
      await expect(page.locator('.fox img')).toBeInViewport()
      if (process.env.CABINET_SHOTS && test.info().project.name === 'chromium') {
        await page.screenshot({ path: process.env.CABINET_SHOTS + '/fennec-' + width + '.png' })
      }
    }
    await button(page, 'Пообщаться с фенеком').press('Enter')
    await expect(page.locator('.fox .response')).toContainText('Математика')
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

test('Ссылки на возможности и сравнение тарифов открывают нужный раздел', async ({ page }) => {
  await page.goto('/#fennec-students')
  const roster = page
    .getByRole('button', { name: 'Ученики', exact: true })
    .and(page.locator('[data-feature]'))
  await expect(roster).toHaveAttribute('aria-current', 'location')
  await roster.press('ArrowRight')
  await expect(page).toHaveURL(/#fennec-homework$/)
  await page.goBack()
  await expect(roster).toHaveAttribute('aria-current', 'location')
  await page.goto('/#fennec-compare')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('switch').click()
  await expect(dialog.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(page).toHaveURL(/#fennec-pricing$/)
})
