// The production build and the real HTTP client, with an isolated in-memory transport.
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { catalog } from './export-questions.mjs'

const origin = 'https://fenloop.test'
const owner = crypto.randomUUID(),
  recipient = crypto.randomUUID(),
  card = crypto.randomUUID()
const work = {
  id: crypto.randomUUID(),
  title: 'Проверка уравнений',
  items: [2],
  exam: 'ЕГЭ',
  subject: 'Математика',
  format: 'test',
  ready: true,
  reveal: 'end',
}
const member = { card, owner, recipient, archived: false, expires: null, portrait: 1 }
const deliveries = []
const errors = []
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
async function scenario(role) {
  const tutor = role === 'tutor'
  const profile = {
    id: tutor ? owner : recipient,
    role,
    timezone: 'Europe/Moscow',
    display_name: tutor ? 'Вера' : 'Миша',
    name: tutor ? 'Вера' : 'Миша',
  }
  const view = {
    revision: 0,
    settings: { portrait: null, templates: tutor ? [work] : [] },
    attempts: {},
    members: [{ ...member, name: tutor ? 'Миша Тестов' : 'Вера' }],
    deliveries,
  }
  const page = await browser.newPage({ locale: 'ru-RU', reducedMotion: 'reduce' })
  page.setDefaultTimeout(4500)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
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
    const reply = (json) => route.fulfill({ json })
    if (path === '/api/me/profile') return reply(profile)
    if (req.headers()['x-expected-account'] !== profile.id) errors.push('Account header ' + path)
    if (path === '/api/learning/catalog')
      return reply(
        tutor
          ? catalog
          : {
              ...catalog,
              questions: catalog.questions.map((q) => ({
                ...q,
                correct: [],
                multiple: !!q.options && q.correct.length > 1,
              })),
            },
      )
    if (path === '/api/learning') {
      if (req.method() === 'PATCH') {
        const body = req.postDataJSON()
        if (!req.headers()['idempotency-key'] || body.revision !== view.revision)
          errors.push('Command headers or revision')
        if (body.settings) {
          view.settings = body.settings
          view.revision++
        }
        for (const row of body.changes) {
          if (tutor) {
            if (
              row.source !== work.id ||
              row.recipient !== recipient ||
              row.card !== card ||
              row.revision !== 0
            )
              errors.push('Incorrect recipient or source')
            deliveries.push({
              ...row,
              owner,
              title: work.title,
              items: work.items,
              format: work.format,
              sent: '2026-12-01',
              revision: 1,
              started: false,
              done: false,
              saved: {},
              marks: [],
              cursor: 0,
              reviews: {},
              scores: {},
              corrections: {},
            })
          } else {
            const sheet = deliveries.find((d) => d.id === row.id)
            if (!sheet || row.revision !== sheet.revision || !row.progress)
              errors.push('Stale progress')
            else {
              Object.assign(sheet, row.progress)
              sheet.revision++
              if (sheet.done) {
                sheet.scores = { 2: Number(sheet.saved[2]?.[0] === '3') }
                sheet.corrections = { 2: ['3'] }
                sheet.submittedOn = '2026-12-01'
              }
            }
          }
        }
      }
      return reply(view)
    }
    if (path === '/api/students')
      return reply(
        url.searchParams.get('archived')
          ? []
          : [{ id: card, name: 'Миша Тестов', duration: 60, price: 1500 }],
      )
    if (path === '/api/lessons') return reply([])
    if (path === '/api/student/calendar')
      return reply({ lessons: [], tutors: [{ id: owner, name: 'Вера' }], next_lesson: null })
    if (path === '/api/finances/report')
      return reply({
        months: [],
        month: '2026-12-01',
        previous: '2026-11-01',
        last_day: '2026-12-31',
        amount: 0,
        compare: 0,
        received: 0,
        waiting: 0,
        planned: 0,
        unpaid: [],
        upcoming: [],
        expected: 0,
        forecast: 0,
      })
    if (path.startsWith('/api/finances/')) return reply({ total: 0, count: 0, items: [] })
    errors.push('Unexpected request ' + path)
    return route.fulfill({ status: 404, json: {} })
  })
  const click = (name) =>
    page.getByRole('button', { name, exact: typeof name === 'string' }).click()
  try {
    for (const section of [
      'home',
      'schedule',
      ...(tutor ? ['people', 'finance', 'attention', 'work', 'bank'] : ['materials', 'work']),
    ]) {
      await page.goto(origin + (section === 'home' ? '/cabinet' : '/' + role + '/' + section))
      await expect(page.locator('.main')).toBeVisible()
      await expect(page).toHaveURL(origin + '/' + role + '/' + section)
      await expect(page.locator('.main')).not.toContainText('Анна Смирнова')
      await expect(page.getByText('Вид ученика', { exact: true })).toHaveCount(0)
      if (section === 'finance')
        await expect(
          page.getByRole('group', { name: 'Поступления за шесть месяцев' }),
        ).toBeVisible()
      if (process.env.WORKSPACE_PREVIEWS)
        await page.screenshot({
          path: process.env.WORKSPACE_PREVIEWS + '/' + role + '-' + section + '.png',
        })
      console.log(role, section)
    }
    if (tutor) {
      await click('Выдать работу')
      await click(/Получатели/)
      await page.getByRole('menuitemcheckbox', { name: /Миша Тестов/ }).click()
      await page.getByRole('menuitem', { name: /Готово/ }).click()
      await click('Выдать тест')
      await expect.poll(() => deliveries.length).toBe(1)
      await expect(page.getByRole('dialog')).toHaveCount(0)
    } else {
      await click(/Проверка уравнений/)
      await click('Начать тест')
      await page.getByLabel('Краткий ответ').fill('3')
      await click('Сохранить ответ')
      await expect.poll(() => deliveries[0].saved['2']).toEqual(['3'])
      await page.reload()
      await click(/Проверка уравнений/)
      await expect(page.getByLabel('Краткий ответ')).toHaveValue('3')
      await click('Сдать тест')
      await click('Подтвердить сдачу')
      await expect.poll(() => deliveries[0].done).toBe(true)
      await expect(page.getByRole('dialog')).toContainText('1 из 1')
    }
    expect(errors).toEqual([])
  } catch (error) {
    console.error(page.url(), (await page.locator('body').innerText()).slice(0, 1200), errors)
    throw error
  } finally {
    await page.close()
  }
}
try {
  await scenario('tutor')
  await scenario('student')
  console.log('Выдача, сохранение, продолжение и сдача работы')
} finally {
  await browser.close()
}
