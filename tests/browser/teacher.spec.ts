import { test, expect } from '@playwright/test'
import { Temporal } from '@js-temporal/polyfill'
import type { Lesson } from '../../src/api/client'
import { randomUUID, randomBytes } from 'node:crypto'
import {
  button,
  openWorkspace,
  planLesson,
  profileAction,
  registrationCode,
  submitAuth,
  workspaceGet,
} from './workspace'

test(
  'регистрация, новый ученик, проведение и оплата через API',
  { tag: ['@UC-001', '@UC-009', '@UC-003', '@UC-015', '@UC-016', '@UC-056', '@BR-006', '@BR-012'] },
  async ({ page }) => {
    const address = 'ui-' + randomUUID() + '@example.com'
    const password = randomBytes(24).toString('hex')
    await page.goto('/')
    await page.getByRole('link', { name: 'Начать бесплатно' }).click()
    await expect(page).toHaveURL(/#fennec-signup$/)
    await expect(page.locator('#signup .entry-about')).toContainText('Регистрация репетитора')
    await page.getByLabel('Почта').fill(address)
    await page.locator('[name="password"]').fill(password)
    await page.locator('[name="password_confirmation"]').fill(password)
    const registration = await submitAuth(page, 'Получить код', 'registrations')
    const id = (await registration.json()).registration_id
    expect(registration.request().postDataJSON().invitation_token).toBeUndefined()
    await expect(page.getByText(/Код действует ещё/)).toBeVisible()
    await expect(page.getByRole('button', { name: /Новый код через/ })).toBeDisabled()
    await expect(button(page, 'Изменить почту')).toBeVisible()
    await expect(button(page, 'Войти в свой аккаунт')).toBeVisible()
    await page.getByLabel('Код подтверждения').fill(await registrationCode(id))
    await submitAuth(page, 'Подтвердить почту', 'registrations/confirm')
    await expect(page.getByText(/Ученики увидят ваше имя/)).toBeVisible()
    await page.getByLabel('Имя').fill('Инна Комарова')
    await button(page, 'Открыть кабинет').click()
    await expect(page).toHaveURL(/\/tutor\/home$/)
    const profile = await (await page.request.get('/api/me/profile')).json()
    expect(profile.role).toBe('tutor')
    await expect
      .poll(async () => (await (await page.request.get('/api/me/profile')).json()).timezone)
      .toBeNull()
    await page
      .locator('[data-ui="agenda"]')
      .getByRole('button', { name: 'Добавить ученика', exact: true })
      .click()
    await page.getByLabel('Имя').fill('Юлия Демина')
    await button(page, '60').click()
    await page.getByLabel('Стоимость, ₽').fill('1450')
    await page.locator('[data-ui="save-student"]').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await planLesson(page, 'Юлия Демина')
    const today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'))
    await page.locator('[name="date"]').fill(today)
    await page.locator('[name="start"]').fill('11:30')
    await expect(page.locator('[name="price"]')).toHaveValue('')
    await button(page, '60').click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /1\s450/ })
      .click()
    await expect(page.locator('[name="price"]')).toHaveValue('1450')
    await button(page, 'Запланировать').click()
    await page.locator('[data-ui="lesson-row"]').click()
    await button(page, 'Отметить проведённым').click()
    await expect(page.getByRole('dialog').getByText('Проведено')).toBeVisible()
    await button(page, 'Отметить оплату').click()
    await expect(page.getByRole('dialog').getByText(/Оплачено/)).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('link', { name: 'Финансы' }).click()
    await expect(page.locator('.ledger-row')).toContainText('Юлия Демина')
    await page.reload()
    await expect(page.locator('.ledger-row')).toContainText(/1\s450/)
    await profileAction(page, 'Выйти')
    await page.getByLabel('Почта').fill(address)
    await page.locator('[name="password"]').fill(password)
    await button(page, 'Войти').click()
    await expect(page.locator('[data-ui="lesson-row"]')).toContainText('Юлия Демина')
  },
)

test(
  'одно окно, фокус, прямой адрес и защита ввода при возврате',
  { tag: ['@BR-059'] },
  async ({ page }) => {
    await openWorkspace(page)
    const row = page.locator('[data-ui="lesson-row"]').first()
    await row.click()
    const url = page.url()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(row).toBeFocused()
    const lessonId = new URL(url).searchParams.get('id')
    const detail = page.waitForResponse((r) => r.url().endsWith('/api/lessons/' + lessonId))
    await page.goto(url)
    expect((await detail).status()).toBe(200)
    await expect(page.getByRole('dialog')).toBeVisible()
    await button(page, 'Закрыть').click()
    await button(page, 'Новое занятие').click()
    await page.locator('[name="price"]').fill('2000')
    await page.goBack()
    await button(page, 'Остаться').click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(page.locator('[name="price"]')).toHaveValue('2000')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await button(page, 'Выйти').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  },
)

test(
  'телефон открывает список и разворачивает карточку на весь экран',
  { tag: ['@UC-011'] },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openWorkspace(page)
    await button(page, 'Открыть боковое меню').click()
    const drawer = page.getByRole('dialog', { name: 'Меню кабинета' })
    await expect(drawer).toHaveCSS('height', '844px')
    const nav = drawer.getByRole('navigation', { name: 'Разделы' })
    await nav.getByRole('link', { name: 'Расписание' }).click()
    await expect(drawer).toHaveCount(0)
    await expect(page).toHaveURL(/\/tutor\/schedule$/)
    await expect(button(page, 'Список')).toHaveAttribute('aria-pressed', 'true')
    await page.locator('[data-ui="lesson-row"]').first().click()
    await expect(page.getByRole('dialog')).toHaveCSS('width', '390px')
    await expect(page.getByRole('dialog')).toHaveCSS('height', '844px')
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  },
)

test(
  'предупреждение о пересечении сохраняет выбранного ученика и время',
  { tag: ['@BR-015'] },
  async ({ page }) => {
    const today = await openWorkspace(page)
    await planLesson(page, 'Анна Орлова')
    await page.locator('[name="date"]').fill(today)
    await page.locator('[name="start"]').fill('12:00')
    await button(page, '60').click()
    await button(page, 'Бесплатно').click()
    await button(page, 'Запланировать').click()
    await expect(page.getByRole('alert')).toContainText('Пересечение в расписании')
    await expect(page.locator('[name="start"]')).toHaveValue('12:00')
    await expect(page.getByRole('combobox', { name: 'Ученик', exact: true })).toHaveValue(
      'Анна Орлова',
    )
    await page.locator('[name="start"]').fill('05:30')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(button(page, 'Запланировать')).toBeVisible()
  },
)

test(
  'правка цены сохраняет выбранное второе 02:30 в ночь перевода часов',
  { tag: ['@BR-052'] },
  async ({ page }) => {
    await openWorkspace(page, { timezone: 'Europe/Berlin', start: '2027-10-31T02:30:00+01:00' })
    await page.goto('/tutor/schedule?day=2027-10-31&view=list')
    await page.locator('[data-ui="lesson-row"]').click()
    await button(page, 'Изменить').click()
    await expect(page.locator('[name="start"]')).toHaveValue('02:30')
    await expect(page.getByText('Начало, UTC+1', { exact: true })).toBeVisible()
    await page.locator('[name="price"]').fill('2100')
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PATCH' && r.url().includes('/api/lessons/'),
    )
    await button(page, 'Сохранить').click()
    const response = await saved
    expect(response.status()).toBe(200)
    expect(response.request().postDataJSON()).toEqual({
      scope: 'one',
      price: 2100,
      confirmed_overlaps: [],
    })
    const lessons = await workspaceGet(page, '/api/lessons')
    expect(await lessons.json()).toMatchObject([{ starts_at: '2027-10-31T01:30:00Z', price: 2100 }])
  },
)

test(
  'разделы слева от рабочей области или в боковом меню, все подписи видны',
  { tag: ['@UC-065'] },
  async ({ page }) => {
    await openWorkspace(page)
    const nav = page.getByRole('navigation', { name: 'Разделы' })
    for (const width of [1920, 1366, 1024, 981, 761]) {
      await page.setViewportSize({ width, height: 768 })
      if (width <= 980) await button(page, 'Открыть боковое меню').click()
      await expect(nav.getByRole('link')).toHaveText([
        'Главная',
        'Расписание',
        'Ученики',
        'Задания',
        'Банк заданий',
        'Финансы',
        'Материалы',
        'Прогресс',
      ])
      await expect(nav).toBeVisible()
      if (width > 980) {
        const main = await page.getByRole('main').boundingBox()
        const sections = await nav.boundingBox()
        expect(sections!.x + sections!.width).toBeLessThanOrEqual(main!.x)
      } else {
        await expect(page.getByRole('dialog', { name: 'Меню кабинета' })).toBeVisible()
        await button(page, 'Закрыть меню').click()
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      const days = page.locator('.v-graph a')
      await expect(days).toHaveCount(7)
      expect(
        await days.evaluateAll((days) => days.every((day) => day.scrollWidth <= day.clientWidth)),
      ).toBe(true)
    }
  },
)

test(
  'обрыв связи до и после записи сохраняет ввод и не дублирует ученика',
  { tag: ['@BR-056', '@UC-009'] },
  async ({ page }) => {
    await openWorkspace(page)
    await page.getByRole('navigation').getByRole('link', { name: 'Ученики' }).click()
    await button(page, 'Добавить ученика').click()
    const name = page.getByLabel('Имя')
    await name.fill('Лидия Лукина')
    const keys: string[] = []
    await page.route('**/api/students', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      const key = route.request().headers()['idempotency-key']
      if (!key) throw Error('Нет ключа сохранения')
      keys.push(key)
      if (keys.length === 2) await expect(await route.fetch()).toBeOK()
      await route.abort('failed')
    })
    const add = page.locator('[data-ui="save-student"]')
    await add.click()
    await expect(page.getByText(/Проверьте соединение/)).toBeVisible()
    await expect(name).toHaveValue('Лидия Лукина')
    const receipt = page.waitForResponse((r) => r.url().endsWith('/api/actions/' + keys[0]))
    await add.click()
    expect(await (await receipt).json()).toMatchObject({ action: 'createStudent' })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.reload()
    await expect(
      page.locator('[data-ui="student-row"]').filter({ hasText: 'Лидия Лукина' }),
    ).toHaveCount(1)
    expect(keys).toEqual([keys[0], keys[0]])
  },
)

test(
  'из истории ученика можно исправить дату предоплаты, снять её и отменить занятие',
  { tag: ['@UC-016', '@UC-068', '@UC-014'] },
  async ({ page }) => {
    const today = await openWorkspace(page)
    await page.getByRole('navigation').getByRole('link', { name: 'Ученики' }).click()
    await page.locator('[data-ui="student-row"]').click()
    const card = page.getByRole('dialog')
    await card.getByRole('tab', { name: /Занятия|Уроки/ }).click()
    await card.locator('[data-ui="lesson-row"]').click()
    await button(page, 'Отметить оплату').click()
    const payment = card.getByRole('button', { name: /^Оплачено/ })
    await payment.click()
    const yesterday = Temporal.PlainDate.from(today).subtract({ days: 1 }).toString()
    await page.getByLabel('Дата оплаты').fill(yesterday)
    await button(page, 'Сохранить').click()
    await expect(page.getByLabel('Дата оплаты')).toHaveCount(0)
    await payment.click()
    await expect(page.getByLabel('Дата оплаты')).toHaveValue(yesterday)
    const confirm = page.getByRole('alertdialog')
    for (const name of ['Снять оплату', 'Отменить занятие']) {
      await button(page, name).click()
      await confirm.getByRole('button', { name, exact: true }).click()
      await expect(confirm).toHaveCount(0)
    }
    await expect(card.getByText('Отменено', { exact: true })).toBeVisible()
    await expect(card.getByText('Не оплачено', { exact: true })).toBeVisible()
  },
)

test(
  'еженедельная серия включает последнюю дату, правка от середины сохраняет начало',
  { tag: ['@BR-013', '@UC-012', '@UC-070'] },
  async ({ page }) => {
    const today = Temporal.PlainDate.from(await openWorkspace(page))
    const date = (weeks: number) => today.add({ weeks }).toString()
    const dates = [date(1), date(2), date(3)] as const
    await planLesson(page, 'Анна Орлова')
    await page.locator('[name="date"]').fill(dates[0])
    await page.locator('[name="start"]').fill('17:00')
    await button(page, '60').click()
    await page.locator('[name="price"]').fill('1500')
    await page.getByLabel('Повторять каждую неделю').check()
    await page.getByLabel('До какой даты включительно').fill(dates[2])
    await page.locator('[data-ui="save-lesson"]').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    async function series() {
      const rows: Lesson[] = await (await workspaceGet(page, '/api/lessons')).json()
      return rows.filter((row) => row.series_id)
    }
    const created = await series()
    if (!created[1]) throw Error('Нет второго занятия серии')
    expect(created.map((row) => row.starts_at)).toEqual(dates.map((date) => date + 'T10:00:00Z'))
    await page.goto('/tutor/schedule?view=list&day=' + dates[1])
    await page.locator('[data-ui="lesson-row"][data-entity="' + created[1].id + '"]').click()
    await button(page, 'Изменить повторы').click()
    await page.locator('[name="price"]').fill('1900')
    await button(page, 'Сохранить').click()
    await expect(page.getByRole('dialog').getByText(/1\s900/)).toBeVisible()
    expect((await series()).map((row) => row.price)).toEqual([1500, 1900, 1900])
  },
)

test(
  'ссылка на урок другого репетитора не открывает чужую карточку даже у тёзок',
  { tag: ['@BR-012'] },
  async ({ page, browser, baseURL }) => {
    await openWorkspace(page)
    await page.locator('[data-ui="lesson-row"]').first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    const url = page.url()
    const id = new URL(url).searchParams.get('id')
    expect(id).toBeTruthy()
    const other = await browser.newContext({
      baseURL,
      timezoneId: 'Asia/Krasnoyarsk',
      locale: 'ru-RU',
    })
    try {
      const second = await other.newPage()
      await openWorkspace(second)
      const result = second.waitForResponse((r) => r.url().endsWith('/api/lessons/' + id))
      await second.goto(url)
      expect((await result).status()).toBe(404)
      await expect(second.getByRole('alert')).toContainText('Занятие недоступно')
      await expect(second.getByRole('dialog')).toHaveCount(0)
      await second.getByRole('alert').getByRole('button', { name: 'Закрыть' }).click()
      await second.locator('[data-ui="lesson-row"]').first().click()
      await expect(second.getByRole('dialog')).toBeVisible()
      expect(new URL(second.url()).searchParams.get('id')).not.toBe(id)
    } finally {
      await other.close()
    }
  },
)

test(
  'пересечение создаёт ровно один новый урок только после явного подтверждения',
  { tag: ['@BR-015'] },
  async ({ page }) => {
    const today = await openWorkspace(page)
    const lessons = async (): Promise<Lesson[]> => (await workspaceGet(page, '/api/lessons')).json()
    const before = await lessons()
    expect(before).toHaveLength(1)
    await planLesson(page, 'Анна Орлова')
    await page.locator('[name="date"]').fill(today)
    await page.locator('[name="start"]').fill('12:45')
    await button(page, '60').click()
    await button(page, 'Бесплатно').click()
    await button(page, 'Запланировать').click()
    await expect(page.getByRole('alert')).toContainText('12:00–13:00')
    expect(await lessons()).toEqual(before)
    await button(page, 'Сохранить с пересечением').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const after = await lessons()
    expect(after).toHaveLength(2)
    expect(after).toContainEqual(before[0])
    expect(after.find((row) => row.id !== before[0]?.id)).toMatchObject({
      starts_at: today + 'T05:45:00Z',
      price: 0,
    })
  },
)
