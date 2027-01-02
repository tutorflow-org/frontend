import { chromium, expect } from '@playwright/test'
const url = new URL('../dist-designbook/Fenloop-cabinets.html', import.meta.url)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const page = await browser.newPage({
  offline: true,
  locale: 'ru-RU',
  reducedMotion: 'reduce',
  viewport: { width: 1366, height: 768 },
})
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 200))
})
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push(r.url())
})
page.setDefaultTimeout(4500)
const go = async (path) => {
  await page.goto(url + '#/' + path)
  await page.locator('.main h1').waitFor()
}
const dialog = page.getByRole('dialog')
const button = (name, root = page) =>
  root.getByRole('button', { name, exact: typeof name === 'string' })
const click = async (name, root) => button(name, root).click()
const snap = async (suffix) => {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  })
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    suffix,
  ).toBeLessThanOrEqual(1)
  if (process.env.BOOK_PREVIEWS)
    await page.screenshot({ path: 'dist-designbook/v2-' + suffix + '.png' })
}
const close = async () => {
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
}
const paper = (n) => page.locator('[data-ui=exam-variant][data-entity="-' + n + '"]')
const number = (n) => dialog.locator('.qa-numbers button').nth(n - 1)
const size = (width) =>
  page.setViewportSize({ width, height: width >= 1600 ? 1080 : width > 900 ? 768 : 844 })
const fits = async (label) => {
  const overflow = await page
    .locator(
      '.qa-desk,.qa-main,.qa-left,.qa-right,.qa-plot,.qa-home,.qa-entry,.qa-foot,.qa-actions,.qa-body',
    )
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => n.scrollWidth > n.clientWidth + 2 && n.clientWidth > 0)
        .map((n) => n.className + ' ' + n.scrollWidth + ' / ' + n.clientWidth),
    )
  expect(overflow, label).toEqual([])
  await expect(page.locator('.katex-error')).toHaveCount(0)
}
try {
  await go('student/work')
  await expect(page.locator('[data-ui=exam-variant]')).toHaveCount(5)
  await snap('student-tasks')
  for (const [id, n] of [
    [51, 19],
    [54, 27],
    [52, 21],
    [53, 25],
    [55, 13],
  ]) {
    const downloading = page.waitForEvent('download')
    await page.locator('[data-ui=variant-pdf][data-entity="-' + id + '"]').click()
    const file = await downloading
    expect(file.suggestedFilename()).toMatch(/\.pdf$/)
    expect(await file.failure()).toBe(null)
    if (process.env.BOOK_PREVIEWS) await file.saveAs('dist-designbook/variant-' + id + '.pdf')
    await paper(id).click()
    await expect(dialog.locator('.qa-numbers button')).toHaveCount(n)
    for (let q = 1; q <= n; q++) {
      if (q !== 1) await number(q).click()
      await expect(dialog.locator('.qa-title h3')).toHaveText('Задание № ' + q)
      if (id === 54 && q === 1) {
        await click('Развернуть текст')
        await expect(page.locator('.qa-magnify-text')).toContainText('кровли')
        await snap('passage-expanded')
        await page.keyboard.press('Escape')
        await expect(page.locator('.qa-magnify-text')).toHaveCount(0)
      }
      await fits(id + ' / ' + q)
      await expect(dialog.locator('.qa-body > div')).toHaveCount(2)
      if (
        [5101, 5108, 5113, 5206, 5301, 5311, 5322, 5401, 5408, 5427, 5501, 5513].includes(
          id * 100 + q,
        )
      )
        await snap('task-' + (id * 100 + q))
      if (id === 51 && q === 8) {
        await click('Увеличить рисунок')
        await click('Увеличить')
        await expect(page.locator('.qa-scale')).toContainText('150%')
        await snap('task-enlarged')
        await page.keyboard.press('Escape')
        await expect(page.locator('.qa-magnify')).toHaveCount(0)
        await expect(dialog.locator('.qa-title h3')).toHaveText('Задание № 8')
      }
      if (id === 55 && q === 1) {
        const audio = dialog.locator('audio')
        await expect.poll(() => audio.evaluate((a) => a.duration)).toBeGreaterThan(60)
        await audio.evaluate(async (a) => {
          a.muted = true
          await a.play()
          a.pause()
        })
      }
    }
    await close()
  }
  for (const width of [1920, 1024, 820, 390, 320]) {
    await size(width)
    await fits('Список ' + width)
    if (width === 390) await snap('student-tasks-390')
    for (const [id, questions] of [
      [54, [1, 8, 27]],
      [55, [1, 13]],
      [52, [3, 6]],
      [51, [1, 13]],
    ]) {
      await paper(id).click()
      for (const q of questions) {
        await number(q).click()
        await fits(id + ' / ' + q + ' @' + width)
        if (width === 390) await snap('task-' + (id * 100 + q) + '-390')
      }
      await close()
    }
  }
  await size(1366)
  await click('Тёмная тема')
  await paper(54).click()
  await number(27).click()
  await snap('task-essay-night')
  await close()
  await click('Светлая тема')
  await paper(51).click()
  await number(12).click()
  await dialog.getByLabel('Краткий ответ').fill('8,00')
  await click('Сменить знак числа')
  await expect(dialog.getByLabel('Краткий ответ')).toHaveValue('−8,00')
  await click('Сохранить ответ')
  await number(1).click()
  await dialog.getByLabel('Краткий ответ').fill('13')
  await click('На потом')
  await click('Следующий вопрос')
  await click('Сохранить и перейти')
  await expect(number(1)).toHaveAttribute('aria-label', /сохранён, отмечен/)
  await number(13).click()
  await click('Символы')
  await click('π')
  await expect(dialog.locator('textarea')).toHaveValue('π')
  await dialog.locator('textarea').fill('Решим уравнение.')
  await page.keyboard.press('Escape')
  await click('Остаться')
  await page.reload()
  await paper(51).click()
  await expect(dialog.locator('textarea')).toHaveValue('Решим уравнение.')
  await click('Сохранить ответ')
  await close()
  await page.reload()
  await paper(51).click()
  await expect(dialog.locator('textarea')).toHaveValue('Решим уравнение.')
  await click('Сдать тест')
  await click('Подтвердить сдачу')
  await expect(dialog).toContainText('На проверке — 1')
  await close()
  await paper(55).click()
  await number(13).click()
  await dialog.getByRole('radio').nth(2).check()
  await dialog.locator('textarea').fill('Мой первый пример.')
  await expect(dialog.locator('.qa-caption b')).toHaveText('3')
  await click('Сохранить ответ')
  await close()
  await paper(52).click()
  await number(2).click()
  for (const [i, d] of ['3', '1', '4', '2'].entries()) await click('АБВГ'[i] + ' — ' + d)
  await click('Сохранить ответ')
  await close()
  await paper(53).click()
  await number(22).click()
  await click('Развернуть график')
  await expect(page.locator('.qa-magnify .qa-pad > svg')).toBeVisible()
  await snap('pad-expanded')
  await page.keyboard.press('Escape')
  await expect(page.locator('.qa-magnify')).toHaveCount(0)
  const pad = dialog.locator('.qa-pad > svg')
  const box = await pad.boundingBox()
  await page.mouse.move(box.x + 80, box.y + 55)
  await page.mouse.down()
  await page.mouse.move(box.x + 140, box.y + 98, { steps: 10 })
  await page.mouse.up()
  await dialog.locator('textarea').fill('m = 4')
  await click('Сохранить ответ')
  await close()
  await paper(53).click()
  await expect(pad.locator('g:last-child path')).toHaveCount(1)
  await close()
  await go('tutor/work/pending')
  await click(/ЕГЭ по математике, профиль/)
  await expect(dialog).toContainText('Решим уравнение.')
  await click('0', dialog)
  await dialog.getByLabel('Комментарий к ответу').fill('Запишите корни.')
  await click('Сохранить оценку')
  await expect(dialog).not.toContainText('На проверке — 1')
  await close()
  expect(errors).toEqual([])
  console.log('Пять экзаменационных работ, 105 номеров, мобильная вёрстка, аудио и ручная проверка')
} catch (error) {
  console.error(
    errors,
    page.url().split('#')[1],
    (await page.locator('body').innerText()).slice(-800),
  )
  throw error
} finally {
  await browser.close()
}
