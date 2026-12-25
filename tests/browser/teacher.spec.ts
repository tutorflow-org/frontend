import { test, expect, type Page } from '@playwright/test'
import { Temporal } from '@js-temporal/polyfill'
import type { Lesson } from '../../src/api/client'
import { randomUUID, randomBytes } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

async function localCode(id: string) {
  const directory = process.env.DEV_MAILDIR
  if (!directory)
    throw new Error(
      'Для тестовой регистрации нужен DEV_MAILDIR с письмами отдельного локального API.',
    )
  for (const file of await readdir(directory)) {
    const body = await readFile(join(directory, file), 'utf8')
    if (body.includes('X-Registration-ID: ' + id))
      return body.replace(/=\r?\n/g, '').match(/(?:=20|\s)(\d{6})\s*$/)?.[1]
  }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function registrationCode(id: string) {
  let code: string | undefined
  await expect
    .poll(async () => {
      code = await localCode(id)
      return !!code
    })
    .toBe(true)
  return code!
}

async function openWorkspace(page: Page, slot?: { timezone: string; start: string }) {
  const post = async (path: string, data: object) => {
    const response = await page.request.post('/api/' + path, {
      headers: { 'Idempotency-Key': randomUUID(), Origin: 'http://127.0.0.1:5173' },
      data,
    })
    await expect(response).toBeOK()
    return response.json()
  }
  const password = randomBytes(24).toString('hex')
  const { registration_id } = await post('registrations', {
    email: 'ui-' + randomUUID() + '@example.com',
    password,
    password_confirmation: password,
  })
  await post('registrations/confirm', {
    registration_id,
    code: await registrationCode(registration_id),
  })
  const profile = await page.request.patch('/api/me/profile', {
    headers: { Origin: 'http://127.0.0.1:5173' },
    data: { name: 'Инна Комарова', timezone: slot?.timezone ?? 'Asia/Krasnoyarsk' },
  })
  await expect(profile).toBeOK()
  const { id } = await post('students', { name: 'Анна Орлова' })
  const today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'))
  await post('lessons', {
    student_id: id,
    starts_at: slot?.start ?? today + 'T12:00:00+07:00',
    duration: 60,
    price: 1800,
  })
  await page.goto('/')
  await expect(page.locator('[data-ui="agenda"]')).toBeVisible()
  return today
}

test('регистрация, новый ученик, проведение и оплата через API', async ({ page }) => {
  const address = 'ui-' + randomUUID() + '@example.com'
  const password = randomBytes(24).toString('hex')
  await page.goto('/')
  await button(page, 'Зарегистрироваться').click()
  await page.getByLabel('Почта').fill(address)
  await page.locator('[name="password"]').fill(password)
  await page.locator('[name="password_confirmation"]').fill(password)
  const registration = page.waitForResponse((r) => r.url().endsWith('/api/registrations'))
  await button(page, 'Получить код').click()
  const id = (await (await registration).json()).registration_id
  await page.getByLabel('Код подтверждения').fill(await registrationCode(id))
  await button(page, 'Подтвердить почту').click()
  await page.getByLabel('Имя').fill('Инна Комарова')
  await button(page, 'Открыть кабинет').click()
  await button(page, 'Ученик').click()
  await page.getByLabel('Имя').fill('Юлия Демина')
  await button(page, '60').click()
  await page.getByLabel('Стоимость, ₽').fill('1450')
  await button(page, 'Добавить ученика').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Занятие').click()
  await page.locator('select#student').selectOption({ label: 'Юлия Демина' })
  const today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'))
  await page.locator('[name="date"]').fill(today)
  await page.locator('[name="start"]').fill('11:30')
  await expect(page.locator('[name="price"]')).toHaveValue('')
  await button(page, '60').click()
  await page.locator('.chips').last().getByRole('button').first().click()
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
  await button(page, 'Меню профиля').click()
  await page.getByRole('menuitem', { name: 'Выйти' }).click()
  await page.getByLabel('Почта').fill(address)
  await page.locator('[name="password"]').fill(password)
  await button(page, 'Войти').click()
  await expect(page.locator('[data-ui="lesson-row"]')).toContainText('Юлия Демина')
})

test('одно окно, фокус, прямой адрес и защита ввода при возврате', async ({ page }) => {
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
  await button(page, 'Занятие').click()
  await page.locator('[name="price"]').fill('2000')
  await page.goBack()
  await button(page, 'Остаться').click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.locator('[name="price"]')).toHaveValue('2000')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await button(page, 'Выйти').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('телефон открывает список и разворачивает карточку на весь экран', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openWorkspace(page)
  const nav = page.getByRole('navigation')
  expect(await nav.evaluate((el) => el.getBoundingClientRect().bottom)).toBe(844)
  await nav.getByRole('link', { name: 'Расписание' }).click()
  await expect(button(page, 'Список')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('[data-ui="lesson-row"]').first().click()
  await expect(page.getByRole('dialog')).toHaveCSS('width', '390px')
  await expect(page.getByRole('dialog')).toHaveCSS('height', '844px')
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('предупреждение о пересечении сохраняет выбранного ученика и время', async ({ page }) => {
  const today = await openWorkspace(page)
  await button(page, 'Занятие').click()
  await page.locator('#student').selectOption({ label: 'Анна Орлова' })
  await page.locator('[name="date"]').fill(today)
  await page.locator('[name="start"]').fill('12:00')
  await button(page, '60').click()
  await button(page, 'Бесплатно').click()
  await button(page, 'Запланировать').click()
  await expect(page.getByRole('alert')).toContainText('Пересечение в расписании')
  await expect(page.locator('[name="start"]')).toHaveValue('12:00')
  await expect(page.locator('#student option:checked')).toHaveText('Анна Орлова')
  await page.locator('[name="start"]').fill('05:30')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(button(page, 'Запланировать')).toBeVisible()
})

test('правка цены сохраняет выбранное второе 02:30 в ночь перевода часов', async ({ page }) => {
  await openWorkspace(page, { timezone: 'Europe/Berlin', start: '2027-10-31T02:30:00+01:00' })
  await page.goto('/schedule?day=2027-10-31&view=list')
  await page.locator('[data-ui="lesson-row"]').click()
  await button(page, 'Изменить').click()
  await expect(page.locator('[name="start"]')).toHaveValue('02:30')
  await expect(page.getByText('Начало · UTC+1', { exact: true })).toBeVisible()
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
  const lessons = await page.request.get('/api/lessons')
  expect(await lessons.json()).toMatchObject([{ starts_at: '2027-10-31T01:30:00Z', price: 2100 }])
})

test('разделы слева от рабочей области, все подписи видны', async ({ page }) => {
  await openWorkspace(page)
  const nav = page.getByRole('navigation', { name: 'Разделы' })
  for (const width of [1920, 1366, 1024, 761]) {
    await page.setViewportSize({ width, height: 768 })
    await expect(nav.getByRole('link')).toHaveText(['Главная', 'Расписание', 'Ученики', 'Финансы'])
    const main = await page.getByRole('main').boundingBox()
    const sections = await nav.boundingBox()
    expect(sections!.x + sections!.width).toBeLessThanOrEqual(main!.x)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(
      await page
        .locator('.day-picks button')
        .evaluateAll((days) => days.every((day) => day.scrollWidth <= day.clientWidth)),
    ).toBe(true)
  }
})

test('обрыв связи до и после записи сохраняет ввод и не дублирует ученика', async ({ page }) => {
  await openWorkspace(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Ученики' }).click()
  await button(page, 'Ученик').click()
  const name = page.getByLabel('Имя')
  await name.fill('Лидия Лукина')
  const keys: string[] = []
  await page.route('**/api/students', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    keys.push(route.request().headers()['idempotency-key'])
    if (keys.length === 2) await expect(await route.fetch()).toBeOK()
    await route.abort('failed')
  })
  const add = button(page, 'Добавить ученика')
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
})

test('из истории ученика можно исправить дату предоплаты, снять её и отменить занятие', async ({
  page,
}) => {
  const today = await openWorkspace(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Ученики' }).click()
  await page.locator('[data-ui="student-row"]').click()
  const card = page.getByRole('dialog')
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
})

test('еженедельная серия включает последнюю дату, правка от середины сохраняет начало', async ({
  page,
}) => {
  const today = Temporal.PlainDate.from(await openWorkspace(page))
  const dates = [1, 2, 3].map((weeks) => today.add({ weeks }).toString())
  await button(page, 'Занятие').click()
  await page.locator('#student').selectOption({ label: 'Анна Орлова' })
  await page.locator('[name="date"]').fill(dates[0])
  await page.locator('[name="start"]').fill('17:00')
  await button(page, '60').click()
  await page.locator('[name="price"]').fill('1500')
  await page.getByLabel('Повторять каждую неделю').check()
  await page.getByLabel('До какой даты включительно').fill(dates[2])
  await page.locator('[data-ui="save-lesson"]').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  async function series() {
    const rows: Lesson[] = await (await page.request.get('/api/lessons')).json()
    return rows.filter((row) => row.series_id)
  }
  const created = await series()
  expect(created.map((row) => row.starts_at)).toEqual(dates.map((date) => date + 'T10:00:00Z'))
  await page.goto('/schedule?view=list&day=' + dates[1])
  await page.locator('[data-ui="lesson-row"][data-entity="' + created[1].id + '"]').click()
  await button(page, 'Изменить').click()
  await page.locator('[name="scope"]').selectOption('following')
  await page.locator('[name="price"]').fill('1900')
  await button(page, 'Сохранить').click()
  await expect(page.getByRole('dialog').getByText(/1\s900/)).toBeVisible()
  expect((await series()).map((row) => row.price)).toEqual([1500, 1900, 1900])
})
