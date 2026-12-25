import { test, expect, type Page } from '@playwright/test'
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
  await page.goto(url)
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
  await page.getByRole('navigation').getByRole('link', { name: 'Расписание' }).click()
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
