// Проверяем готовую сборку на отдельном экземпляре демонстрационного API.
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { server } from './server.mjs'

server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const page = await browser.newPage({
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 500) errors.push([r.status(), new URL(r.url()).pathname])
  })
  page.setDefaultTimeout(7500)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const open = (path) => page.goto(origin + path)
  const go = async (name) => button(name).click()
  const pupil = 'Даниил Лебедев'
  const checkWidth = async () => {
    for (const [width, height] of [
      [320, 720],
      [390, 844],
      [1366, 768],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
        .toBeLessThanOrEqual(1)
    }
    await page.setViewportSize({ width: 1366, height: 768 })
  }
  async function start(subject, numbers, exam = 'ОГЭ') {
    await open('/tutor/bank?tab=exam')
    await go(exam)
    await go(subject)
    const picker = page.getByRole('group', { name: 'Номер задания ' + exam })
    for (const n of numbers) {
      await picker.getByRole('button', { name: String(n), exact: true }).click()
      await page
        .locator('[data-ui=exam-question]')
        .first()
        .getByRole('button', { name: 'Добавить' })
        .click()
    }
    await checkWidth()
    await go('Сохранить в банк')
    await go('Выдать тест')
    await page.getByLabel(pupil, { exact: true }).check()
    await page.getByLabel('Минут на попытку').fill('20')
    await go('Выдать тест')
    const row = page.locator('[data-ui=issued-test]').filter({ hasText: pupil }).first()
    const id = await row.getAttribute('data-entity')
    const tools = page.locator('#mock-tools')
    await tools.locator('.pick').click()
    await tools.locator('#list').getByText(pupil).click()
    await page.waitForURL('**/student/home')
    await open('/student/tests?issue=' + id)
    await go('Начать тест')
    await go('Начать')
    await expect(page.getByRole('timer')).toBeVisible()
    await expect(page.getByText('Ключ проверки')).toHaveCount(0)
    return id
  }
  async function save() {
    await go('Сохранить ответ')
    await button('Очистить ответ').waitFor()
  }
  const math = await start('Математика · Профиль', [1, 13], 'ЕГЭ')
  await expect(page.getByAltText('Рисунок к заданию')).toBeVisible()
  await expect(page.locator('.ex-prompt .katex').first()).toBeVisible()
  await checkWidth()
  if (process.env.BOOK_PREVIEWS === '1') {
    await page.screenshot({ path: 'dist-designbook/ft-answer.png' })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: 'dist-designbook/ft-mobile.png', fullPage: true })
    await page.setViewportSize({ width: 1366, height: 768 })
  }
  await go('На потом')
  await page.getByLabel('Краткий ответ').fill('13,00')
  await save()
  await go('Дальше')
  await page.getByLabel('Ваше решение').fill('Проверка обоснования')
  await save()
  await go('Сдать тест')
  await expect(button('№ 1')).toBeVisible()
  await go('Подтвердить сдачу')
  await expect(button('Верно · 1')).toBeVisible()
  await expect(button('На проверке · 1')).toBeVisible()
  await open('/tutor/bank?issue=' + math)
  await go('Оценить ответ')
  await page.getByLabel(/Баллы из/).fill('2')
  await page.getByLabel('Комментарий к ответу').fill('Решение принято')
  await button('Сохранить').first().click()
  await expect(page.getByText('Решение принято').first()).toBeVisible()
  await start('Русский язык', [4, 13])
  await checkWidth()
  for (const digit of ['А — 3', 'Б — 1', 'В — 2']) await go(digit)
  await save()
  await go('Дальше')
  const theme = page.getByRole('radio').last()
  await theme.check()
  await page.getByLabel('Ваше решение').fill('Начало сочинения')
  await save()
  await page.reload()
  await page.getByRole('button', { name: /Вопрос 13,/ }).click()
  await expect(theme).toBeChecked()
  await expect(page.getByLabel('Ваше решение')).toHaveValue('Начало сочинения')
  const graph = await start('Математика', [22])
  await checkWidth()
  const board = page.getByRole('img', { name: 'Координатная плоскость' })
  const box = await board.boundingBox()
  await page.mouse.move(box.x + 80, box.y + 55)
  await page.mouse.down()
  await page.mouse.move(box.x + 140, box.y + 100, { steps: 10 })
  await page.mouse.up()
  await save()
  await go('Сдать тест')
  await go('Подтвердить сдачу')
  await expect(board.locator('polyline')).toHaveCount(1)
  await open('/tutor/bank?issue=' + graph)
  await expect(board.locator('polyline')).toHaveCount(1)
  expect(errors).toEqual([])
  console.log('ЕГЭ и ОГЭ в кабинетах — сборка, таймер, ответы, темы, график и проверка пройдены.')
} finally {
  await browser?.close()
  server.close()
}
