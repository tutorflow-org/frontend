import { test, expect, type Page } from '@playwright/test'
import { randomUUID, randomBytes } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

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

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

export async function profileAction(page: Page, action: 'Выйти' | 'Настройки профиля') {
  await page.getByRole('button', { name: /Меню профиля/ }).click()
  await page
    .getByRole('dialog', { name: 'Профиль', exact: true })
    .getByRole('button', { name: action, exact: true })
    .click()
}

export async function planLesson(page: Page, name: string) {
  await button(page, 'Новое занятие').click()
  const form = page.locator('[data-ui="lesson-editor"]')
  const student = form.getByRole('combobox', { name: 'Ученик', exact: true })
  await student.click()
  await form.getByRole('option', { name }).click()
  await expect(student).toHaveValue(name)
}

export async function registrationCode(id: string) {
  let code: string | undefined
  await expect
    .poll(async () => {
      code = await localCode(id)
      return !!code
    })
    .toBe(true)
  return code!
}

export async function workspaceGet(page: Page, path: string) {
  const profile = await (await page.request.get('/api/me/profile')).json()
  return page.request.get(path, { headers: { 'X-Expected-Account': profile.id } })
}

type HttpResponse = { status(): number; headers(): Record<string, string> }

export async function withinRequestBudget<T extends HttpResponse>(send: () => Promise<T>) {
  const response = await send()
  if (response.status() !== 429) return response
  const seconds = Number(response.headers()['retry-after'])
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 60) return response
  test.setTimeout(test.info().timeout + seconds * 1000)
  await wait(seconds * 1000)
  return send()
}

export async function submitAuth(page: Page, name: string, path: string) {
  const response = await withinRequestBudget(async () => {
    const [result] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith('/api/' + path) && r.request().method() === 'POST',
      ),
      button(page, name).click(),
    ])
    return result
  })
  expect(response.ok(), path + ' · HTTP ' + response.status()).toBe(true)
  return response
}

type LessonSlot = { timezone: string; start: string }

export async function seedWorkspace(page: Page, slot?: LessonSlot) {
  const owner: Record<string, string> = {}
  const post = async (path: string, data: object) => {
    const headers = {
      ...owner,
      'Idempotency-Key': randomUUID(),
      Origin: test.info().project.use.baseURL!,
    }
    const send = () => page.request.post('/api/' + path, { headers, data })
    const response = path.startsWith('registrations')
      ? await withinRequestBudget(send)
      : await send()
    await expect(response).toBeOK()
    return response.json()
  }
  const password = randomBytes(24).toString('hex')
  const { registration_id } = await post('registrations', {
    email: 'ui-' + randomUUID() + '@example.com',
    password,
    password_confirmation: password,
  })
  const session = await post('registrations/confirm', {
    registration_id,
    code: await registrationCode(registration_id),
  })
  owner['X-Expected-Account'] = session.account_id
  const profile = await page.request.patch('/api/me/profile', {
    headers: { ...owner, Origin: test.info().project.use.baseURL! },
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
  return today
}

export async function openWorkspace(page: Page, slot?: LessonSlot) {
  const today = await seedWorkspace(page, slot)
  await page.goto('/cabinet')
  await expect(page.locator('[data-ui="agenda"]')).toBeVisible()
  return today
}
