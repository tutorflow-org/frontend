import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { server } from './server.mjs'

// A separate process and an ephemeral port keep the reviewer's work untouched.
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
  page.setDefaultTimeout(7500)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 500) errors.push(r.status())
  })
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const controls = page.locator('#mock-tools')
  const go = (path) => page.goto(origin + path)
  const example = async (key, path) => {
    await go('/tutor/home')
    await controls.locator('.menu').click()
    await controls.locator('#' + key).click()
    await page.waitForURL((u) => u.pathname === path)
  }

  await go('/student/work?panel=settings')
  const settings = page.getByRole('dialog', { name: 'Настройки' })
  const picture = await settings.locator('.at-preview').screenshot()
  await page.getByLabel('Файл фотографии').setInputFiles({
    name: 'initials.png',
    mimeType: 'image/png',
    buffer: picture,
  })
  await expect(settings.getByAltText('Предпросмотр фотографии')).toBeVisible()
  await btn('Сохранить').click()
  await expect(settings).toHaveCount(0)
  const profile = page.getByRole('button', { name: /Меню профиля/ })
  await profile.click()
  const profileMenu = page.getByRole('dialog', { name: 'Профиль', exact: true })
  await expect(profileMenu.locator('img')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(profile).toBeFocused()
  await profile.click()
  await btn('Настройки профиля').click()
  await expect(settings.locator('.at-preview img')).toBeVisible()
  await btn('Удалить фото').click()
  await expect(settings.locator('.at-preview img')).toHaveCount(0)
  await btn('Сохранить').click()
  await expect(settings).toHaveCount(0)
  await btn('Настройки').click()
  await expect(btn('Выбрать фото')).toBeVisible()
  await btn('Уведомления').click()
  const reminder = page.getByLabel('За сутки до сдачи работы')
  await reminder.uncheck()
  await expect(reminder).toBeEnabled()
  await expect(reminder).not.toBeChecked()
  await page.reload()
  await btn('Уведомления').click()
  await expect(reminder).not.toBeChecked()
  await page.keyboard.press('Escape')

  const rows = page.locator('[data-ui=homework-row]')
  for (const [label, count] of [
    ['Нужно сделать', 3],
    ['Выдано', 3],
    ['На проверке', 1],
    ['Проверено', 1],
    ['Отменено', 1],
    ['На доработке', 1],
    ['Срок прошёл', 1],
  ]) {
    await page.getByRole('button', { name: /Статус задания/ }).click()
    await page.getByRole('menuitemradio', { name: label, exact: true }).click()
    await expect(rows).toHaveCount(count)
    if (label !== 'Нужно сделать') await expect(rows.first()).toContainText(label)
    if (label === 'На доработке' || label === 'Срок прошёл') {
      await rows.first().click()
      const details = label === 'На доработке' ? 'revision-comment' : 'homework-draft'
      await expect(page.locator('[data-ui=' + details + ']')).toBeVisible()
      await page.keyboard.press('Escape')
    }
  }

  await go('/student/home')
  await btn('Следующая неделя').click()
  await btn('К текущей неделе').click()
  await expect(page.locator('.v-week [aria-current=date]')).toHaveCount(1)
  await go('/student/materials')
  await page
    .locator('[data-ui=material-row]')
    .filter({ hasText: 'Геометрия на координатной плоскости' })
    .getByRole('button', { name: /^Занятие / })
    .click()
  const lesson = page.locator('[data-ui=student-lesson]')
  await lesson.getByRole('button', { name: 'Получить ссылку' }).click()
  await expect(lesson.getByRole('link', { name: /Открыть .*geogebra/ })).toBeVisible()
  await lesson.locator('[data-ui=homework-row]').click()
  await expect(page.locator('[data-ui=homework-card]')).toContainText('График линейной функции')
  await btn('Вложение 1').click()
  await expect(page.getByRole('link', { name: /Открыть .*desmos/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(lesson).toBeVisible()

  await go('/student/schedule?day=2026-12-31&view=week')
  const datePicker = btn('Открыть календарь, Дата календаря')
  await datePicker.click()
  await expect(page.locator('[data-date="2026-12-31"]')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-date="2027-01-01"]')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Дата календаря', { exact: true })).toHaveValue('2027-01-01')
  await datePicker.click()
  await btn('Следующий месяц').click()
  await page.keyboard.press('Escape')
  await expect(datePicker).toBeFocused()
  await expect(datePicker).toContainText('01.01.2027')

  await go('/student/notifications?unread=1')
  const notices = page.locator('[data-ui=notice-row]')
  await notices.filter({ hasText: 'Новое задание' }).click()
  await expect(page.locator('[data-ui=homework-card]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(notices.filter({ hasText: 'Новое задание' })).toHaveCount(0)
  await btn('Прочитать все').click()
  await expect(page.getByText('Непрочитанных уведомлений нет')).toBeVisible()
  await page.getByRole('link', { name: 'Все', exact: true }).click()
  await expect(notices.filter({ hasText: 'Новый тест' })).toHaveAttribute('data-read', 'true')

  await go('/student/work')
  await rows.filter({ hasText: 'Проценты и скидки' }).click()
  const reviewed = page.locator('[data-ui=homework-card]')
  await expect(reviewed.getByText('Оценка 5', { exact: true })).toHaveCount(1)
  await expect(reviewed).toContainText('Проверка репетитора')
  await expect(reviewed).toContainText('Ваш ответ')

  await go('/student/tests')
  await page
    .locator('[data-ui=issued-test]')
    .filter({ hasText: 'Средства выразительности' })
    .click()
  await expect(page.locator('.at-test-facts dt')).toHaveCount(4)
  await expect(page.locator('.at-score')).toContainText('1 балл')
  await btn('Вопрос 2, на проверке').click()
  await expect(page.getByRole('article', { name: 'Вопрос 2' })).toContainText('На ручной проверке')
  await btn('Назад').click()
  await expect(btn('Вопрос 1, полный балл')).toHaveAttribute('aria-pressed', 'true')

  await go('/student/progress')
  const filters = page.locator('[data-ui=progress-filters]')
  const results = page.locator('[data-ui=progress-results]')
  await expect(results).toBeVisible()
  for (const width of [1440, 1140, 981]) {
    await page.setViewportSize({ width, height: 844 })
    const fields = await filters
      .locator('.choice-trigger, .date-entry input, .fl-segments')
      .evaluateAll((nodes) =>
        nodes.map((node) => [node.offsetHeight, node.getBoundingClientRect().top]),
      )
    expect(fields).toHaveLength(4)
    for (const field of fields) expect(field).toEqual(fields[0])
    const centers = await filters
      .locator('.choice-field > span, .date-field label, .pg-presets > span')
      .evaluateAll((labels) =>
        labels
          .filter((el) => el.offsetHeight && getComputedStyle(el).position !== 'absolute')
          .map((el) => {
            const rect = el.getBoundingClientRect()
            return rect.top + rect.height / 2
          }),
      )
    if (width === 1440) expect(centers).toHaveLength(4)
    for (const center of centers)
      expect(Math.abs(center - fields[0][1] - fields[0][0] / 2)).toBeLessThan(1)
  }
  await btn('Показать все работы').click()
  await expect(results.getByRole('button', { name: 'Свернуть' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await results.getByRole('button', { name: /На доработке/ }).click()
  await results.getByRole('button', { name: 'Вводные слова и знаки препинания' }).click()
  await expect(page.locator('[data-ui=revision-comment]')).toBeVisible()
  await go('/tutor/people')
  await page.locator('[data-ui=student-row]').filter({ hasText: 'Анна Орлова' }).click()
  const summary = page.locator('[data-ui=student-summary]')
  await summary.getByRole('button', { name: /К разбору/ }).click()
  await expect(summary).toContainText('Разобрать № 1')
  await summary.getByRole('button', { name: /Статус работы/ }).click()
  await page.getByRole('menuitemradio', { name: /На проверке/ }).click()
  await expect(summary).toContainText('Корни квадратного уравнения')
  await page.getByRole('tab', { name: 'Материалы' }).click()
  const personal = page.locator('[data-ui=attached-materials]')
  await personal.getByRole('searchbox').fill('геометрия')
  await expect(personal.locator('[data-ui=material-row]')).toHaveCount(1)
  await btn('Отправить материал').click()
  await expect(page.getByRole('dialog')).toContainText('Анна Орлова')
  await go('/tutor/progress')
  const progressStudent = filters.getByRole('combobox', { name: 'Ученик' })
  await progressStudent.click()
  await page.getByRole('option', { name: 'Артём Мельников' }).click()
  await expect(progressStudent).toHaveValue('Артём Мельников')
  await page.evaluate(() => document.fonts.ready)
  for (const width of [1440, 1366, 1140, 981]) {
    await page.setViewportSize({ width, height: 844 })
    await progressStudent.focus()
    const tops = await filters.locator('input, .fl-segments').evaluateAll((fields) =>
      fields.map((field) => field.getBoundingClientRect().top),
    )
    expect(tops).toHaveLength(4)
    expect(new Set(tops).size).toBe(1)
    expect(await progressStudent.evaluate((input) => input.scrollWidth <= input.clientWidth)).toBe(true)
  }
  await filters.getByRole('button', { name: '7 дней' }).click()
  await expect(page).toHaveURL(/[?&]from=/)
  await page.reload()
  await expect(progressStudent).toHaveValue('Артём Мельников')
  await expect(filters.getByRole('button', { name: '7 дней' })).toHaveAttribute('aria-pressed', 'true')
  await page.setViewportSize({ width: 1280, height: 720 })

  const dialog = page.getByRole('dialog')
  await go('/tutor/schedule')
  const scheduleFilter = page.getByRole('combobox', { name: 'Фильтр по ученику' })
  const allStudents = page.getByRole('option', { name: 'Все ученики', exact: true })
  await scheduleFilter.fill('Орл')
  await scheduleFilter.press('Enter')
  await expect(page).toHaveURL(/[?&]pupil=/)
  await scheduleFilter.click()
  await allStudents.click()
  await expect(page).not.toHaveURL(/[?&]pupil=/)
  await expect(scheduleFilter).toHaveValue('')

  await go('/tutor/bank?tab=issues')
  const issuedFilter = page.getByRole('combobox', { name: 'Ученик' })
  await issuedFilter.click()
  await page.getByRole('option', { name: 'Анна Орлова' }).click()
  await expect(page).toHaveURL(/[?&]student=/)
  await issuedFilter.click()
  await allStudents.click()
  await expect(page).not.toHaveURL(/[?&]student=/)
  await go('/tutor/work?panel=assign')
  await dialog.getByRole('combobox', { name: 'Ученик' }).click()
  await expect(dialog.getByRole('option', { name: 'Анна Орлова' })).toBeVisible()
  await expect(allStudents).toHaveCount(0)
  await page.keyboard.press('Escape')
  const grading = dialog.getByRole('button', { name: /^Проверка / })
  const completion = dialog.getByRole('button', { name: /^Как сдать / })
  await grading.click()
  await page.getByRole('menuitemradio', { name: /^Баллы/ }).click()
  const maximum = dialog.getByLabel('Максимум баллов')
  await maximum.fill('7.5')
  await completion.click()
  await page.getByRole('menuitemradio', { name: /^Достаточно отметки/ }).click()
  await expect(grading).toHaveCount(0)
  await expect(maximum).toHaveCount(0)
  await completion.click()
  await page.getByRole('menuitemradio', { name: /^Прислать решение/ }).click()
  await expect(maximum).toHaveValue('7.5')
  await page.keyboard.press('Escape')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Выйти', exact: true }).click()
  await expect(dialog).toHaveCount(0)

  await go('/tutor/notifications?unread=1')
  const submission = notices.filter({ hasText: 'Арифметическая прогрессия' })
  await expect(submission).toContainText('Ксения Воронова')
  await submission.getByText('Открыть решение').click()
  await expect(dialog).toContainText('7 + 9 × 3 = 34')
  await page.keyboard.press('Escape')
  await expect(submission).toHaveCount(0)

  await go('/tutor/materials')
  const graph = page
    .locator('[data-ui=material-row]')
    .filter({ hasText: 'Построение графиков функций' })
  const history = graph.getByRole('button', { name: /4 ученика/ })
  await expect(history).toHaveAttribute('aria-expanded', 'false')
  await history.press('Enter')
  await expect(graph.getByRole('listitem')).toHaveCount(4)
  await graph.getByRole('button', { name: 'Задание' }).click()
  await expect(dialog).toContainText('График линейной функции')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.getByRole('searchbox', { name: 'Поиск материалов' }).fill('Кирилл Фомин')
  await expect(graph.getByText('Кирилл Фомин')).toBeVisible()
  await btn('Очистить поиск').click()
  await expect(history).toHaveAttribute('aria-expanded', 'false')
  await graph.getByRole('button', { name: 'Получить ссылку' }).click()
  await expect(graph.getByRole('link', { name: /Открыть .*desmos/ })).toBeVisible()
  await graph.getByRole('button', { name: 'Управление' }).click()
  await expect(dialog.getByRole('button', { name: 'Удалить везде' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await btn('В библиотеку').click()
  const linkField = dialog.getByLabel('Ссылка', { exact: true })
  const addLink = btn('Добавить ссылку')
  const saveLink = btn('Сохранить в библиотеке')
  await linkField.fill('https://example.test/' + 'a'.repeat(248))
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 720 })
    const [field, add, save] = await Promise.all(
      [linkField, addLink, saveLink].map((element) => element.boundingBox()),
    )
    expect(
      Math.max(add.x - field.x - field.width, add.y - field.y - field.height),
    ).toBeGreaterThanOrEqual(8)
    expect(save.y - add.y - add.height).toBeGreaterThanOrEqual(8)
  }
  await linkField.press('Enter')
  await expect(saveLink).toBeEnabled()
  await expect(dialog.evaluate((sheet) => sheet.scrollWidth <= sheet.clientWidth)).resolves.toBe(
    true,
  )
  await dialog.getByRole('button', { name: 'Убрать' }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await btn('Библиотека').click()
  await expect(page.getByText('Ещё не отправляли')).toBeVisible()
  await graph.getByRole('button', { name: 'Отправить ученику' }).click()
  const materialStudent = dialog.getByRole('combobox', { name: 'Ученик' })
  await materialStudent.click()
  await expect(allStudents).toHaveCount(0)
  await materialStudent.fill('орл')
  await expect(dialog.getByRole('option', { name: 'Анна Орлова' })).toBeVisible()
  await materialStudent.press('Escape')
  await expect(materialStudent).toHaveAttribute('aria-expanded', 'false')
  await materialStudent.click()
  await dialog.getByRole('option', { name: 'Анна Орлова' }).click()
  await dialog.getByRole('button', { name: 'Отправить', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await btn('Отправленные').click()
  await history.click()
  // Повторная отправка Анне добавляет запись, но не нового ученика.
  await expect(graph.getByRole('listitem')).toHaveCount(5)
  await expect(history).toHaveAttribute('aria-expanded', 'true')

  await go('/tutor/bank')
  const pupil = 'Даниил Лебедев'
  await page.locator('[data-ui=assessment-entry]').filter({ hasText: 'Действия с дробями' }).click()
  await btn('Выдать тест').click()
  await page.getByLabel(pupil, { exact: true }).check()
  await page.getByLabel('Привязать к занятию').selectOption({ index: 1 })
  await btn('Выдать тест').click()
  const issued = page.locator('[data-ui=issued-test]').filter({ hasText: pupil }).first()
  const issue = await issued.getAttribute('data-entity')
  await controls.locator('.pick').click()
  await controls.locator('#list').getByText(pupil).click()
  await page.waitForURL('**/student/home')
  await page.getByRole('navigation', { name: 'Разделы' }).getByText('Тесты').click()
  await page.locator('[data-entity="' + issue + '"]').click()
  await expect(page.locator('.at-start-test')).toContainText('Срок сдачи')
  await expect(page.locator('.at-test-facts')).toContainText('Попыток осталось')
  await btn('Начать тест').click()
  await btn('Начать').click()
  await page.getByLabel('Краткий ответ').fill('0,5')
  await btn('Сохранить ответ').click()
  await btn('Очистить ответ').waitFor()
  await btn('Сдать тест').click()
  await btn('Сдать с пропусками').click()
  await page.getByText('Лучший результат — 1', { exact: true }).waitFor()
  await go('/tutor/bank?issue=' + issue)
  await expect(page.getByText('Лучший результат — 1', { exact: true })).toBeVisible()

  await example('answer', '/student/tests')
  await btn('Начать тест').click()
  await btn('Начать').click()
  await page.getByLabel('Краткий ответ').fill('0.5')
  await btn('Сохранить ответ').click()
  await expect(page.locator('[data-ui=answer-conflict]')).toBeVisible()
  await btn('Оставить мой вариант').click()
  await btn('Сохранить ответ').click()
  await btn('Очистить ответ').waitFor()

  await example('deadline', '/student/work')
  await btn('Написать ответ').click()
  const answer = 'Точки (0, -4) и (2, 0).'
  await dialog.locator('textarea').fill(answer)
  await dialog.getByLabel('Загрузить с устройства').setInputFiles({
    name: 'Решение.png',
    mimeType: 'image/png',
    buffer: picture,
  })
  await expect(dialog.locator('[data-ui=prepared-file]')).toContainText('Решение.png')
  await btn('Сдать задание').click()
  await btn('Продолжить с моим ответом').click()
  await expect(dialog.locator('textarea')).toHaveValue(answer)
  await btn('Сдать задание').click()
  await expect(dialog).toHaveCount(0)
  await rows.filter({ hasText: 'График линейной функции' }).click()
  await expect(dialog).toContainText(answer)
  const submittedFile = dialog
    .locator('[data-ui=homework-event]')
    .getByRole('button', { name: 'Вложение 1' })
  await expect(submittedFile).toBeVisible()
  const [attachment] = await Promise.all([page.waitForEvent('download'), submittedFile.click()])
  expect(attachment.suggestedFilename()).toBe('Вложение 1.png')
  expect(await attachment.failure()).toBeNull()
  await go('/tutor/work')
  const work = page.getByText('График линейной функции', { exact: true }).first()
  await work.click()
  await expect(submittedFile).toBeVisible()
  await btn('Проверить').click()
  await page.getByLabel('Баллы из 3').fill('3')
  await page.getByLabel('Комментарий', { exact: true }).fill('Верное решение.')
  await btn('Сохранить результат').click()
  await expect(dialog).toHaveCount(0)
  await work.click()
  await expect(dialog).toContainText('Верное решение.')
  await go('/student/work')
  await work.click()
  await expect(dialog).toContainText('Верное решение.')

  await example('payment', '/tutor/finance')
  await dialog.getByRole('button', { name: /Оплачено / }).click()
  await dialog
    .getByLabel('Дата оплаты')
    .fill(new Date(Date.now() - 86400000 * 5).toISOString().slice(0, 10))
  await btn('Сохранить').click()
  await btn('Продолжить с новыми данными').click()
  await btn('Сохранить').click()
  await expect(dialog.getByLabel('Дата оплаты')).toHaveCount(0)

  await example('report', '/tutor/progress')
  await btn('Создать отчёт').click()
  await page.getByLabel('Имя для отчёта').fill('Анна Орлова')
  const comment = 'На следующем занятии разберём график функции.'
  await page.getByLabel('Комментарий для родителя').fill(comment)
  await dialog.getByRole('button', { name: 'Повторить загрузку' }).click()
  await btn('Предпросмотр').click()
  await expect(dialog).toContainText(comment)
  await btn('Сохранить отчёт').click()
  const [file] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    btn('Скачать PDF').click(),
  ])
  expect(await file.failure()).toBe(null)
  await go('/student/home')
  const avatar = await page.locator('.v-task .avatar').first().boundingBox()
  expect(avatar.width).toBe(avatar.height)
  await controls.locator('.menu').click()
  page.once('dialog', (d) => d.accept())
  await controls.locator('.reset').click()
  await btn('Новое занятие').waitFor()
  expect(errors).toEqual([])
  console.log(
    'Две роли, выдача теста, домашняя работа, четыре сценария демо, PDF и сброс — пройдены.',
  )
} finally {
  await browser?.close()
  server.close()
}
