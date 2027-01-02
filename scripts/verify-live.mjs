// Проверяем собранный клиент в изолированном контексте с вымышленными данными.
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

const origin = 'https://fenloop.test'
const owner = crypto.randomUUID(),
  recipient = crypto.randomUUID(),
  card = crypto.randomUUID(),
  connection = crypto.randomUUID()
const learner = { id: card, name: 'Анна Орлова', duration: 60, price: 1800 }
const progress = {
  lessons: 9,
  cancelled_lessons: 1,
  assignments: 7,
  results: [],
  best: [],
  revise: [],
  check: [],
  overdue: [],
  next_steps: ['Повторить выражения со скобками'],
}
const errors = []
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
async function scenario(role) {
  const tutor = role === 'tutor'
  const name = tutor ? 'Мария' : 'Анна'
  const profile = {
    id: tutor ? owner : recipient,
    role,
    timezone: 'Europe/Moscow',
    display_name: name,
    name,
    has_photo: false,
  }
  const page = await browser.newPage({ locale: 'ru-RU', reducedMotion: 'reduce' })
  const calls = new Set()
  const reads = []
  const inboxLimits = []
  const notice = {
    id: crypto.randomUUID(),
    kind: 'materials',
    created_at: '2026-12-01T10:00:00Z',
    read: true,
    count: 1,
  }
  let failRefresh = false
  let retry = tutor
  page.setDefaultTimeout(4500)
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('Failed to load resource'))
      errors.push(message.text())
  })
  await page.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url()),
      path = url.pathname
    if (url.origin !== origin) {
      errors.push(url.origin)
      return route.abort()
    }
    if (!path.startsWith('/api/')) {
      const asset =
        path.startsWith('/assets/') || path.startsWith('/fenloop/') ? path : '/index.html'
      return route.fulfill({ path: fileURLToPath(new URL('../dist' + asset, import.meta.url)) })
    }
    calls.add(path)
    reads.push(url)
    const reply = (json) => route.fulfill({ json })
    if (
      failRefresh &&
      [
        '/api/me/profile',
        '/api/students',
        '/api/students/' + card + '/progress',
        '/api/students/' + card + '/reports',
      ].includes(path)
    )
      return route.fulfill({ status: 503, json: { detail: 'Временный сбой' } })
    if (path === '/api/me/profile') return reply(profile)
    if (req.headers()['x-expected-account'] !== profile.id) errors.push('Account header ' + path)
    if (path === '/api/students') {
      if (retry) {
        retry = false
        return route.fulfill({ status: 503, json: { detail: 'Проверка повтора' } })
      }
      return reply(url.searchParams.get('archived') ? [] : [learner])
    }
    if (path === '/api/students/' + card)
      return reply({ ...learner, contacts: 'anna@example.test', archived_at: null, notes: null })
    if (path === '/api/students/' + card + '/connection')
      return reply({
        id: connection,
        state: 'connected',
        student_name: learner.name,
        token: null,
        expires_at: null,
      })
    if (path === '/api/student/calendar')
      return reply({
        lessons: [],
        tutors: [{ id: owner, connection_id: connection, name: 'Мария', archived: false }],
        next_lesson: null,
      })
    if (
      path ===
      (tutor ? '/api/students/' + card + '/progress' : '/api/student/progress/' + connection)
    )
      return reply(progress)
    if (path === '/api/notifications') {
      inboxLimits.push(Number(url.searchParams.get('limit')))
      const read = !tutor && url.searchParams.get('unread') !== 'true'
      return reply({ unread: 0, items: read ? [notice] : [] })
    }
    if (path === '/api/me/reminders') return reply({ day: true, hour: true, assignment_day: true })
    if (path === '/api/finances/paid' || path === '/api/finances/outstanding')
      return reply({ count: 0, total: 0, items: [] })
    if (path === '/api/exams/templates')
      return reply([
        {
          exam: 'ЕГЭ',
          written: [27],
          year: 2027,
          subject: 'Русский язык',
          revision: 'ru-2027',
          minutes: 200,
          maxima: [1, 1],
          groups: [],
          specs_url: '',
        },
      ])
    if (path === '/api/support/tickets' && url.searchParams.get('staff') === 'true')
      return route.fulfill({ status: 403, json: { detail: 'Только для сотрудников' } })
    if (
      [
        '/api/me/history',
        '/api/lessons',
        '/api/materials',
        '/api/student/materials',
        '/api/homework',
        '/api/student/homework',
        '/api/assessments',
        '/api/exams/ru-2027/questions',
        '/api/test-issues',
        '/api/student/test-issues',
        '/api/students/' + card + '/reports',
        '/api/support/tickets',
      ].includes(path)
    )
      return reply([])
    errors.push('Неожиданный запрос ' + req.method() + ' ' + path)
    return route.fulfill({ status: 404, json: { detail: 'Неизвестный запрос' } })
  })
  const start = origin + '/' + role + '/'
  async function check(path, width, selector) {
    await page.setViewportSize({ width, height: width > 600 ? 885 : 800 })
    reads.length = 0
    await page.goto(start + path)
    await page.waitForLoadState('networkidle')
    await expect(page.locator(selector).first()).toBeVisible({ timeout: 3000 })
    const lessons = reads.filter((url) => url.pathname === '/api/lessons')
    if (path === 'bank') {
      expect(lessons).toHaveLength(0)
      expect(reads.some((url) => url.pathname === '/api/students')).toBe(false)
    }
    if (path === 'home') {
      const tests = reads.find((url) => url.pathname.endsWith('/test-issues'))
      expect(tests?.searchParams.get('attention_only')).toBe('true')
      if (tutor) {
        expect(lessons).toHaveLength(1)
        expect(lessons[0].searchParams.get('scope')).toBe('overview')
        expect(lessons[0].searchParams.has('start')).toBe(true)
      }
    }
    const excess = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (excess > 1)
      errors.push(role + ' ' + path + ' ' + width + ' переполнение на ' + excess + 'px')
    if (process.env.BOOK_PREVIEWS === '1')
      await page.screenshot({
        path: 'dist-designbook/' + role + '-' + path.replace(/[^a-z]/g, '-') + '-' + width + '.png',
      })
  }
  try {
    await page.goto(origin + '/cabinet')
    if (tutor) await page.getByRole('button', { name: 'Повторить загрузку', exact: true }).click()
    await expect(
      page.locator(tutor ? '[data-ui=attention]' : '[data-ui=study-tasks]'),
    ).toBeVisible()
    if (tutor) {
      const anotherWeek = page.waitForResponse((response) => {
        const url = new URL(response.url())
        return (
          url.pathname === '/api/lessons' &&
          url.searchParams.has('start') &&
          url.searchParams.has('end')
        )
      })
      await page.getByRole('button', { name: 'Прошлая неделя' }).click()
      await anotherWeek
    }
    await page.getByRole('link', { name: 'Прогресс', exact: false }).first().click()
    await expect(page.locator('[data-ui=progress-counts]')).toContainText('9')
    if (tutor) {
      await page.getByRole('button', { name: 'Создать отчёт' }).click()
      const editor = page.locator('[data-ui=report-editor]')
      const comment = editor.getByLabel('Комментарий для родителя')
      await editor.getByLabel('Имя для отчёта').fill(learner.name)
      const text = 'Повторили задачи на проценты'
      await comment.fill(text)
      failRefresh = true
      await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
      await expect(editor.getByRole('alert')).toContainText('Не удалось обновить результаты')
      await expect(comment).toHaveValue(text)
      await expect(editor.getByRole('button', { name: 'Предпросмотр' })).toBeDisabled()
      failRefresh = false
      await editor.getByRole('button', { name: 'Повторить загрузку' }).click()
      await expect(editor.getByRole('alert')).toHaveCount(0)
      await expect(comment).toHaveValue(text)
      await editor.getByRole('button', { name: 'Предпросмотр' }).click()
      await expect(editor).toContainText(text)
      await page.keyboard.press('Escape')
      await page.getByRole('alertdialog').getByRole('button', { name: 'Выйти' }).click()
      await expect(editor).toHaveCount(0)
    }
    await page.getByRole('link', { name: 'Уведомления' }).click()
    await expect(page.getByRole('heading', { name: 'Уведомления' })).toBeVisible()
    await expect(page.getByText('Непрочитанных уведомлений нет')).toBeVisible()
    inboxLimits.length = 0
    const refreshed = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/notifications' &&
        new URL(response.url()).searchParams.get('limit') === '26',
    )
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
    await refreshed
    expect(inboxLimits).toEqual([26])
    if (!tutor) {
      await page.getByRole('link', { name: 'Все', exact: true }).click()
      const row = page.locator('[data-ui=notice-row][data-entity="' + notice.id + '"]')
      await expect(row).toBeVisible()
      inboxLimits.length = 0
      await row.click()
      await expect(page).toHaveURL(start + 'materials?batch=' + notice.id)
      expect(inboxLimits).not.toContain(26)
    }
    await page.getByRole('button', { name: 'Настройки', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Фото профиля' })).toBeVisible()
    const settings = page.getByRole('dialog', { name: 'Настройки' })
    const section = (name) => settings.getByRole('button', { name, exact: true })
    await expect(section('Сохранить')).toBeDisabled()
    const field = settings.getByLabel('Имя', { exact: true })
    await field.fill('Другое имя')
    await section('Уведомления').click()
    await page.getByRole('button', { name: 'Остаться' }).click()
    await expect(field).toHaveValue('Другое имя')
    await field.fill(name)
    await section('Часовой пояс').click()
    await page
      .getByRole('combobox', { name: 'Поиск города или часового пояса' })
      .fill('Екатеринбург')
    await page.keyboard.press('Enter')
    await expect(section('Часовой пояс')).toHaveText('Екатеринбург')
    await section('Уведомления').click()
    await page.getByRole('button', { name: 'Перейти без сохранения' }).click()
    await expect(page.getByRole('heading', { name: 'Напоминания' })).toBeVisible()
    await expect(page.getByLabel('За сутки до занятия')).toBeChecked()
    await expect(page.getByLabel('За сутки до сдачи работы')).toHaveCount(tutor ? 0 : 1)
    await section('Безопасность').click()
    await section('Изменить пароль').click()
    await expect(settings.getByLabel('Новый пароль', { exact: true })).toBeVisible()
    await section('Отменить').click()
    await section('История связей').click()
    await expect(settings).toContainText('Закрытых связей пока нет')
    await section('Основные').click()
    await expect(field).toHaveValue(name)
    await expect(section('Часовой пояс')).toHaveText('Москва')
    await page.keyboard.press('Escape')
    if (tutor) {
      await page.getByRole('link', { name: 'Ученики', exact: true }).click()
      await page.locator('[data-ui=student-row]').click()
      await expect(page.locator('[data-ui=student-summary]')).toContainText('Выдано 7')
      await page.getByRole('button', { name: 'Работы за 30 дней' }).click()
      await expect(
        page.locator('[data-ui=student-summary] [data-ui=progress-counts]'),
      ).toContainText('9')
      await page.getByRole('link', { name: 'Прогресс и отчёты' }).click()
      await expect(page.locator('[data-ui=reports]')).toBeVisible()
      await expect(page).toHaveURL(start + 'progress?student=' + card)
    }
    const sections = {
      home: tutor ? '[data-ui=attention]' : '[data-ui=study-tasks]',
      schedule: 'main[data-ui=schedule]',
      work: 'main[data-ui=homework] .card',
      materials: 'main[data-ui=materials]',
      progress: '[data-ui=progress-counts]',
      support: '[data-ui=ticket-list]',
      admin: 'main[data-ui=admin] h1',
      notifications: 'main[data-ui=notifications]',
      ...(tutor
        ? {
            people: '[data-ui=student-row]',
            finance: '.fn-trend',
            bank: '[data-ui=assessments]',
            'bank?tab=exam': '.at-panel',
            'bank?create=test': '[data-ui=assessments]',
            attention: '[data-ui=attention]',
          }
        : { tests: '[data-ui=assessments]' }),
    }
    for (const width of [1920, 1366, 390, 320])
      for (const [path, selector] of Object.entries(sections)) await check(path, width, selector)
    expect(
      calls.has(
        tutor ? '/api/students/' + card + '/progress' : '/api/student/progress/' + connection,
      ),
    ).toBeTruthy()
    console.log(role, Object.keys(sections).length, 'экранов, 1920, 1366, 390, 320 px')
  } catch (e) {
    console.error(
      page.url(),
      (await page.locator('body').innerText()).slice(0, 320),
      errors.slice(0, 4),
    )
    throw e
  } finally {
    await page.close()
  }
}
try {
  await Promise.all([scenario('tutor'), scenario('student')])
  expect(errors).toEqual([])
} finally {
  await browser.close()
}
