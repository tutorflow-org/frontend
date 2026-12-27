// Exercises only the portable HTML. Neither a server nor an account is needed.
import { setTimeout as pause } from 'node:timers/promises'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

const url = new URL('../dist-designbook/index.html', import.meta.url)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  const page = await browser.newPage({
    locale: 'ru-RU',
    reducedMotion: 'reduce',
    viewport: { width: 1366, height: 768 },
  })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push('Неожиданный запрос ' + req.url())
  })
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' })
  const active = (name) =>
    expect(page.locator('.bk-side a[aria-current]')).toHaveAttribute('href', '#' + name)
  const open = async (name) => {
    await page.evaluate((id) => {
      location.hash = id
    }, name)
    await active(name)
  }
  const dialog = page.getByRole('dialog')
  const escape = async () => {
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
  const lessons = page.locator('[data-ui="lesson-row"]')
  await page.goto(url.href)
  await active('overview')
  const pages = await page
    .locator('.bk-side nav a')
    .evaluateAll((links) => links.map((a) => a.hash.slice(1)))
  expect(pages).toHaveLength(16)
  for (const [width, height] of [
    [1366, 768],
    [1920, 1080],
    [390, 844],
    [320, 680],
    [1024, 760],
  ]) {
    await page.setViewportSize({ width, height })
    for (const id of pages) {
      await open(id)
      await expect(page.locator('h1')).toBeVisible()
      const extra = await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.images].map((image) => image.decode()))
        return document.documentElement.scrollWidth - innerWidth
      })
      expect(extra, id + ' при ширине ' + width).toBeLessThanOrEqual(0)
      if (
        process.env.BOOK_PREVIEWS &&
        ((width === 1366 && ['overview', 'components', 'schedule', 'invite'].includes(id)) ||
          (width === 390 && id === 'student'))
      ) {
        await page.screenshot({ path: 'dist-designbook/' + id + '.png', fullPage: true })
      }
    }
    console.log(width + '×' + height + ' — ' + pages.length + ' разделов')
  }

  await page.setViewportSize({ width: 1366, height: 768 })
  await open('overview')
  await page.keyboard.press('Control+k')
  const search = page.getByRole('searchbox')
  await expect(search).toBeFocused()
  await page.keyboard.type('css')
  await page.keyboard.press('Enter')
  await active('foundation')
  const download = page.waitForEvent('download')
  await button('Скачать токены CSS').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('fenloop-tokens.css')
  const css = await readFile(await file.path(), 'utf8')
  expect(css).toContain('--fl-blue')
  expect(css).toContain("data-theme='dark'")
  expect(css).not.toContain(':root')
  await button('Тёмная тема').click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button('Светлая тема').click()
  await open('graphics')
  const marks = page.locator('.bk-icons button')
  await expect(marks).toHaveCount(17)
  if (process.env.BOOK_PREVIEWS) {
    for (const icon of await marks.all()) {
      // Pace the optional batch export to respect Chromium's download rate limit.
      await pause(180)
      const saving = page.waitForEvent('download')
      await icon.click()
      const svg = await saving
      await svg.saveAs('dist-designbook/icons/' + svg.suggestedFilename())
    }
  }
  const saveMark = page.waitForEvent('download')
  await button('Скачать SVG, Расписание').click()
  const mark = await saveMark
  expect(mark.suggestedFilename()).toBe('Fenloop-Almanac.svg')
  expect(await readFile(await mark.path(), 'utf8')).toContain('viewBox="0 0 24 24"')
  await open('components')
  await button('Через полночь').click()
  await expect(lessons.first()).toContainText('до следующего дня')
  await button('Пересечение').click()
  await page.getByLabel('Длинное имя').check()
  await expect(lessons.first()).toContainText('Смирнова-Чернышёва')
  await button('Проверить поле').click()
  await expect(page.getByRole('alert')).toHaveText('Введите имя ученика')
  await page.getByLabel('Имя ученика').fill('Лена')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.keyboard.press('Control+k')
  await search.fill('дискриминант')
  await page.keyboard.press('Enter')
  await active('materials')
  await open('states')
  await button('Повторить').click()
  await expect(lessons.first()).toBeVisible()
  console.log('Поиск, экспорт, смена темы, валидация и повторная загрузка')

  await open('checks')
  await page.getByRole('checkbox').first().check()
  await page.reload()
  await expect(page.getByRole('checkbox').first()).toBeChecked()
  await page.getByRole('tab', { name: 'Ученик' }).click()
  await expect(page.getByRole('checkbox').first()).not.toBeChecked()
  await open('tutor')
  const create = button('Запланировать занятие')
  await create.focus()
  await page.keyboard.press('Enter')
  const person = dialog.getByLabel('Ученик', { exact: true })
  await expect(person).toBeFocused()
  await person.fill('смир')
  await page.keyboard.press('Escape')
  await expect(person).toBeFocused()
  await expect(person).toHaveAttribute('aria-expanded', 'false')
  await person.fill('смир')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  const confirmation = page.getByRole('alertdialog')
  await expect(confirmation).toBeVisible()
  await button('Остаться').click()
  await expect(person).toHaveValue('Анна Смирнова')
  await button('Заполнить пример с пересечением').click()
  await expect(dialog.getByRole('alert')).toContainText('Миша Орлов')
  await button('Сохранить с пересечением').click()
  await expect(lessons).toHaveCount(5)
  await expect(create).toBeFocused()
  await button(/Отметить проведение/).click()
  await dialog.getByText('Отметить проведение').click()
  await expect(button(/Отметить проведение/)).toHaveCount(0)
  await button('Сбросить примеры').click()
  await expect(lessons).toHaveCount(4)
  console.log('Планирование, сохранность ввода, пересечение и отметка проведения')

  await open('invite')
  await button('Создать приглашение').click()
  await expect(page.getByText('Подключиться', { exact: true })).toBeVisible()
  await button('Срок истёк').click()
  await expect(button('Подключиться')).toHaveCount(0)
  await button('Создать новую ссылку').click()
  await button('Подключиться').click()
  await button('Карточка ученика').click()
  await expect(dialog.locator('[data-ui="student-connection"]')).toHaveText('Подключён')
  await escape()
  await open('student')
  await lessons.first().click()
  await expect(dialog).not.toContainText('₽')
  await expect(dialog).not.toContainText('Личная заметка')
  await escape()
  await expect(lessons.first()).toBeFocused()
  await page.getByRole('link', { name: 'К заданиям' }).click()
  await active('work')
  await button(/Обыкновенные дроби/).click()
  await page.getByLabel('3/4').check()
  await button('Сдать задание').click()
  await expect(dialog).toContainText('Верно, 1 из 1')
  await escape()
  await page.getByRole('tab', { name: /Все/ }).click()
  await expect(button(/Обыкновенные дроби/)).toContainText('Проверено')
  await button('Репетитор').click()
  await expect(page.locator('main')).toContainText('Результат — 1 из 1')
  await open('finance')
  await button(/Ожидает оплаты/).click()
  await button(/Лев Белов/).click()
  await button('Отметить оплату').click()
  await expect(button(/Оплачено/)).toContainText('3 300 ₽')
  console.log('Доступ ученика, сдача задания и пример отметки об оплате')

  await page.setViewportSize({ width: 390, height: 844 })
  await button('Разделы').click()
  await dialog.getByRole('link', { name: 'Расписание' }).click()
  await active('schedule')
  await button('Ученик').click()
  await expect(button('Занятие')).toHaveCount(0)
  await button(/Четверг, 24 декабря/).click()
  await expect(lessons).toHaveCount(2)
  await expect(page.locator('.fl-conflict')).toHaveCount(2)
  await lessons.first().click()
  await expect(dialog).toContainText('Пересечение с другим занятием')
  expect((await dialog.boundingBox()).width).toBe(390)
  await escape()
  await button('Месяц').click()
  await expect(page.locator('.bk-day')).toHaveCount(31)
  await button('Список').click()
  await expect(lessons).toHaveCount(5)
  expect(errors).toEqual([])
  console.log('Мобильная навигация, календарь и разделение ролей. Ошибок и сетевых запросов нет.')
} finally {
  await browser.close()
}
