import { chromium, expect } from '@playwright/test'
const url = new URL('../dist-designbook/Fenloop-cabinets.html', import.meta.url)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const page = await browser.newPage({ offline: true, locale: 'ru-RU', reducedMotion: 'reduce' })
page.setDefaultTimeout(4500)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push(r.url())
})
const go = async (path) => {
  await page.goto(url + '#/student/' + path)
  await page.locator('.main h1').waitFor()
}
const snap = async (name, width) => {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    name + ' ' + width,
  ).toBeLessThanOrEqual(1)
  await expect(page.locator('.katex-error')).toHaveCount(0)
  if (process.env.BOOK_PREVIEWS)
    await page.screenshot({
      path: 'dist-designbook/v2-student-' + name + '-' + width + '.png',
      fullPage: name !== 'zoom' && name !== 'reader',
    })
}
try {
  for (const width of [1366, 390, 320, 820, 1024, 1920]) {
    await page.setViewportSize({ width, height: width >= 1600 ? 1080 : width > 900 ? 768 : 844 })
    await go('home')
    await expect(page.locator('.v-greeting h1')).toContainText('Привет')
    await expect(page.locator('.v-greeting p')).toHaveCount(0)
    await go('work')
    await expect(page.locator('.qa-next')).toBeVisible()
    await snap('queue', width)
    await go('materials')
    await expect(page.locator('.qa-note')).toHaveCount(5)
    await snap('materials', width)
  }
  await page.getByRole('button', { name: 'Тёмная тема' }).click()
  await snap('materials-night', 1920)
  await go('work')
  await snap('queue-night', 1920)
  await page.getByRole('button', { name: 'Светлая тема' }).click()
  await go('materials')
  await page.getByLabel('Поиск по материалам').fill('дискриминант')
  await expect(page.locator('.qa-note')).toHaveCount(1)
  await expect(page.locator('.qa-preview')).toContainText('Квадратные уравнения')
  await page.getByLabel('Поиск по материалам').fill('')
  await page.getByRole('button', { name: 'В избранное — Памятка о дробях' }).click()
  await page.getByRole('tab', { name: /Избранное/ }).click()
  await expect(page.locator('.qa-note')).toHaveCount(2)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByLabel('Предмет', { exact: true }).selectOption('Русский язык')
  await expect(page.locator('.qa-note')).toHaveCount(0)
  await page.getByLabel('Предмет', { exact: true }).selectOption('')
  await page.locator('.qa-note').first().locator('button').first().click()
  await expect(page.getByRole('dialog')).toContainText('Как прочитать дробь')
  await snap('reader', 390)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await go('work')
  await page.locator('.qa-next').click()
  await page.getByRole('button', { name: 'Начать тест' }).click()
  await expect(page.locator('.qa-desk .qa-plot')).toBeVisible()
  await page.getByLabel('Краткий ответ').fill('2')
  await page.getByRole('button', { name: 'Увеличить рисунок' }).click()
  await expect(page.locator('.qa-scale')).toContainText('150%')
  const center = await page
    .locator('.qa-scroll')
    .evaluate((el) => Math.abs(el.scrollLeft - (el.scrollWidth - el.clientWidth) / 2))
  expect(center).toBeLessThan(2)
  await snap('zoom', 390)
  await page.getByRole('button', { name: 'Исходный размер' }).click()
  await expect(page.locator('.qa-scale')).toContainText('100%')
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Краткий ответ')).toHaveValue('2')
  await page.getByRole('button', { name: 'Сохранить ответ' }).click()
  await page.reload()
  await expect(page.locator('.qa-next')).toContainText('Продолжить')
  expect(errors).toEqual([])
  console.log('Student home, queue, bookmarks, reader, search and progress OK')
} finally {
  await browser.close()
}
