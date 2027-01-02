import { test, expect } from '@playwright/test'
import { button, openWorkspace, profileAction, seedWorkspace, workspaceGet } from './workspace'
import type { Lesson, Student } from '../../src/api/client'

test(
  'фоновые данные из другой вкладки не становятся правками формы',
  { tag: ['@BR-056'] },
  async ({ page, context }) => {
    await openWorkspace(page)
    const other = await context.newPage()
    await other.goto('/cabinet')
    for (const tab of [page, other]) {
      await tab.locator('[data-ui="lesson-row"]').first().click()
      await button(tab, 'Изменить').click()
      await expect(tab.locator('[name=price]')).toHaveValue('1800')
    }
    await page.locator('[name=duration]').fill('90')
    await other.locator('[name=price]').fill('2100')
    await button(other, 'Сохранить').click()
    await expect(other.locator('[name=price]')).toHaveCount(0)

    await page.clock.setFixedTime(new Date(Date.now() + 25000))
    const refresh = page.waitForResponse((r) => r.url().includes('/api/lessons?'))
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
    expect((await (await refresh).json())[0].price).toBe(2100)
    const patch = page.waitForResponse((r) => r.request().method() === 'PATCH')
    await button(page, 'Сохранить').click()
    expect((await patch).request().postDataJSON()).toEqual({
      duration: 90,
      scope: 'one',
      confirmed_overlaps: [],
    })
    const [lesson]: Lesson[] = await (await workspaceGet(page, '/api/lessons')).json()
    if (!lesson) throw Error('Занятие не найдено')
    expect(lesson.price).toBe(2100)
    expect(Date.parse(lesson.ends_at) - Date.parse(lesson.starts_at)).toBe(90 * 60000)
  },
)

test(
  'квитанция прежнего создания не закрывает исправленный ввод',
  { tag: ['@BR-056'] },
  async ({ page }) => {
    await openWorkspace(page)
    await page.goto('/tutor/people')
    await button(page, 'Добавить ученика').click()
    const name = page.locator('[name=name]')
    const first = 'Первая версия',
      second = 'Уточнённая версия'
    await name.fill(first)
    let posts = 0
    await page.route('**/api/students', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      posts++
      await expect(await route.fetch()).toBeOK()
      await route.abort('failed')
    })
    await page.route('**/api/actions/*', (route) => route.abort('failed'), { times: 1 })
    await page.locator('[data-ui="save-student"]').click()
    await page.getByRole('alert').waitFor()
    await name.fill(second)
    await page.locator('[data-ui="save-student"]').click()
    await expect(page.getByRole('alert')).toContainText('Первая карточка уже создана')
    await expect(name).toHaveValue(second)
    await expect(button(page, 'Добавить отдельно')).toBeVisible()
    expect(posts).toBe(1)
    const students: Student[] = await (await workspaceGet(page, '/api/students')).json()
    expect(students.map((s) => s.name)).toEqual(expect.arrayContaining([first]))
    expect(students.some((s) => s.name === second)).toBe(false)
  },
)

test(
  'смена владельца в другом окне закрывает прежний черновик',
  { tag: ['@BR-048'] },
  async ({ page, context }) => {
    await openWorkspace(page)
    const other = await context.newPage()
    await other.goto('/cabinet')
    await page.goto('/tutor/people')
    await button(page, 'Добавить ученика').click()
    await page.locator('[name=name]').fill('Черновик первого репетитора')
    await profileAction(other, 'Выйти')
    await expect(page.locator('.renew [name=email]')).toBeVisible()
    await openWorkspace(other)
    await page.bringToFront()
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
    await expect(page.locator('[name=name]')).toHaveCount(0)
    await expect(page.locator('[data-ui=agenda]')).toBeVisible()
    const students: Student[] = await (await workspaceGet(other, '/api/students')).json()
    expect(students.map((s) => s.name)).toEqual(['Анна Орлова'])
  },
)

test(
  'пауза входа учитывает возврат во вкладку и не отправляет повтор',
  { tag: ['@BR-048'] },
  async ({ page }) => {
    const now = Date.now()
    await page.clock.setFixedTime(new Date(now))
    let requests = 0
    await page.route('**/api/sessions', async (route) => {
      requests++
      await route.fulfill({
        status: 429,
        headers: { 'Retry-After': '30' },
        json: { code: 'retry_later', detail: 'Подождите' },
      })
    })
    await page.goto('/login')
    await page.locator('[name=email]').fill('retry@example.com')
    await page.locator('[name=password]').fill('local-preview')
    await button(page, 'Войти').click()
    await expect(button(page, 'Повтор через 30 с')).toBeDisabled()
    await page.clock.setFixedTime(new Date(now + 31000))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(button(page, 'Войти')).toBeEnabled()
    expect(requests).toBe(1)
  },
)

test(
  'фоновый запрос требует входа и сохраняет черновик того же владельца',
  { tag: ['@BR-048'] },
  async ({ page }) => {
    await openWorkspace(page)
    const profile = await (await page.request.get('/api/me/profile')).json()
    await page.goto('/tutor/people')
    await button(page, 'Добавить ученика').click()
    const name = page.locator('[name=name]')
    await name.fill('Несохранённая карточка')
    await page.route(
      /\/api\/students\?(?!.*archived=true)/,
      (route) =>
        route.fulfill({
          status: 401,
          json: { code: 'session_required', detail: 'Войдите снова' },
        }),
      { times: 1 },
    )
    await page.route(
      '**/api/sessions',
      (route) => route.fulfill({ json: { account_id: profile.id, remember: false } }),
      { times: 1 },
    )
    await page.clock.setFixedTime(new Date(Date.now() + 25000))
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
    await page.locator('.renew [name=email]').fill('renew@example.com')
    await page.locator('.renew [name=password]').fill('local-preview')
    await button(page, 'Войти').click()
    await expect(page.locator('.renew')).toHaveCount(0)
    await expect(name).toHaveValue('Несохранённая карточка')
    const rows: Student[] = await (await workspaceGet(page, '/api/students')).json()
    expect(rows).toHaveLength(1)
  },
)

test(
  'запоздалый ответ не закрывает новую форму и не снимает защиту её ввода',
  { tag: ['@BR-059'] },
  async ({ page }) => {
    await openWorkspace(page)
    await page.goto('/tutor/people')
    await button(page, 'Добавить ученика').click()
    await page.locator('[name=name]').fill('Сохранённая карточка')
    let resume = () => {}
    const resumed = new Promise<void>((resolve) => {
      resume = resolve
    })
    await page.route(
      '**/api/students',
      async (route) => {
        const response = await route.fetch()
        await resumed
        await route.fulfill({ response })
      },
      { times: 1 },
    )
    const request = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/students'),
    )
    await page.locator('[data-ui="save-student"]').click()
    await request
    await expect(page.locator('[name=name]')).toBeDisabled()
    await page.keyboard.press('Escape')
    await button(page, 'Выйти').click()
    await page.getByRole('navigation').getByText('Главная').click()
    await button(page, 'Новое занятие').click()
    const price = page.locator('[name=price]')
    await price.fill('2400')
    const refresh = page.waitForResponse((r) => r.url().includes('/api/students?'))
    resume()
    await refresh
    await expect(price).toHaveValue('2400')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alertdialog')).toBeVisible()
  },
)

test('При обрыве загрузки кабинета доступны безопасное сообщение и повтор', async ({ page }) => {
  await seedWorkspace(page)
  const chunk = /\/(src\/learning\/Workspace\.tsx|assets\/Workspace-[^/?]+\.js)(\?.*)?$/
  await page.route(chunk, (route) => route.abort())
  await page.goto('/cabinet')
  await expect(page.getByRole('alert')).toContainText('Не удалось открыть кабинет')
  await expect(page.locator('body')).not.toContainText('TypeError')
  await page.unroute(chunk)
  await button(page, 'Обновить страницу').click()
  await expect(page.locator('[data-ui="agenda"]')).toBeVisible()
})
