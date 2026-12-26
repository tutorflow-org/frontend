import { expect, test, type Page } from '@playwright/test'
import { Temporal } from '@js-temporal/polyfill'
import type { Lesson } from '../../src/api/client'
import { button, openWorkspace, workspaceGet } from './workspace'

async function readLesson(page: Page, id: string): Promise<Lesson> {
  const response = await workspaceGet(page, '/api/lessons/' + id)
  await expect(response).toBeOK()
  return response.json()
}

async function openLesson(page: Page, id: string, date: string) {
  await page.goto('/schedule?view=list&day=' + date)
  await page.locator('[data-ui="lesson-row"][data-entity="' + id + '"]').click()
  await expect(page.getByRole('dialog')).toBeVisible()
}

async function weeklyForm(page: Page, date: Temporal.PlainDate) {
  await button(page, 'Занятие').click()
  await page.locator('#student').selectOption({ label: 'Анна Орлова' })
  await page.locator('[name="date"]').fill(date.toString())
  await page.locator('[name="start"]').fill('17:00')
  await button(page, '60').click()
  await page.locator('[name="price"]').fill('1500')
  await page.getByLabel('Повторять каждую неделю').check()
}

test(
  'отмена, быстрый возврат и исправление проведённого урока сохраняют оплату',
  { tag: ['@BR-057', '@BR-064', '@UC-067'] },
  async ({ page }) => {
    await page.clock.install()
    await openWorkspace(page)
    await page.locator('[data-ui="lesson-row"]').first().click()
    const id = new URL(page.url()).searchParams.get('id')!
    await button(page, 'Отметить оплату').click()
    await expect(page.getByRole('dialog').getByText(/Оплачено/)).toBeVisible()
    const paid = await readLesson(page, id)
    await button(page, 'Отменить занятие').click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Отменить занятие' }).click()
    await expect(button(page, 'Вернуть')).toBeVisible()
    const cancelled = await readLesson(page, id)
    expect(cancelled.status).toBe('cancelled')
    await button(page, 'Закрыть').click()
    const restored = page.waitForRequest((request) => request.url().endsWith('/' + id + '/restore'))
    await button(page, 'Вернуть').click()
    expect((await restored).postDataJSON()).toEqual({
      status: 'cancelled',
      version: cancelled.version,
      confirmed_overlaps: [],
    })
    await expect(button(page, 'Вернуть')).toHaveCount(0)
    await page.locator('[data-ui="lesson-row"][data-entity="' + id + '"]').click()
    await button(page, 'Отметить проведённым').click()
    await button(page, 'Изменить').click()
    await page.locator('[name="start"]').fill('14:30')
    await page.locator('[name="price"]').fill('1900')
    await button(page, 'Сохранить').click()
    await expect(page.getByRole('dialog').getByText(/14:30/)).toBeVisible()
    expect(await readLesson(page, id)).toMatchObject({
      status: 'completed',
      paid_on: paid.paid_on,
      price: 1900,
    })
    await button(page, 'Снять проведение').click()
    await expect(button(page, 'Отметить проведённым')).toBeVisible()
    expect(await readLesson(page, id)).toMatchObject({ status: 'planned', paid_on: paid.paid_on })
    await button(page, 'Отменить занятие').click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Отменить занятие' }).click()
    await expect(button(page, 'Вернуть')).toBeVisible()
    await page.clock.fastForward(10_001)
    await expect(button(page, 'Вернуть')).toHaveCount(0)
    await button(page, 'Снять отмену').click()
    await expect(button(page, 'Отметить проведённым')).toBeVisible()
    expect(await readLesson(page, id)).toMatchObject({ status: 'planned', paid_on: paid.paid_on })
  },
)

test(
  'у бессрочной серии два дня, завершение сохраняет предоплату и удаление снимает её',
  { tag: ['@BR-060', '@BR-061', '@BR-062', '@UC-070', '@UC-071'] },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const today = Temporal.PlainDate.from(await openWorkspace(page))
    const date = today.add({ days: 8 - today.dayOfWeek })
    await weeklyForm(page, date)
    await expect(button(page, 'Пн')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Чт').click()
    await expect(page.locator('[data-ui="weekly-preview"]')).toContainText('Пн, Чт')
    await expect(page.locator('[data-ui="weekly-preview"]')).toContainText('без даты окончания')
    await button(page, 'Запланировать серию').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const lessons: Lesson[] = await (await workspaceGet(page, '/api/lessons')).json()
    const [first, second] = lessons.filter((lesson) => lesson.series_id)
    if (!first || !second) throw Error('Нет двух повторов')
    expect(first.series_date).toBe(date.toString())
    expect(second.series_date).toBe(date.add({ days: 3 }).toString())
    await openLesson(page, first.id, date.toString())
    await button(page, 'Отметить оплату').click()
    await expect(page.getByRole('dialog').getByText(/Оплачено/)).toBeVisible()
    await button(page, 'Ещё').click()
    await page.getByRole('menuitem', { name: 'Завершить повторы' }).click()
    await expect(page.locator('[data-ui="removal-preview"]')).toContainText(/1\s500/)
    await button(page, 'Завершить повторы').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const retained = await readLesson(page, first.id)
    expect(retained.status).toBe('cancelled')
    expect(retained.paid_on).toBeTruthy()
    expect((await workspaceGet(page, '/api/lessons/' + second.id)).status()).toBe(404)
    await openLesson(page, first.id, date.toString())
    await button(page, 'Ещё').click()
    await page.getByRole('menuitem', { name: 'Удалить' }).click()
    await expect(page.locator('[data-ui="removal-preview"]')).toContainText(
      /Из оплаченной суммы уйдёт 1\s500/,
    )
    await button(page, 'Удалить').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect((await workspaceGet(page, '/api/lessons/' + first.id)).status()).toBe(404)
  },
)

test(
  'смена дня открывает новый повтор, а новая оплата требует повторной проверки удаления',
  { tag: ['@BR-061', '@BR-062', '@UC-072'] },
  async ({ page }) => {
    const today = Temporal.PlainDate.from(await openWorkspace(page))
    const monday = today.add({ days: 8 - today.dayOfWeek })
    const tuesday = monday.add({ days: 1 })
    await weeklyForm(page, monday)
    await page.getByLabel('До какой даты включительно').fill(tuesday.add({ days: 7 }).toString())
    await button(page, 'Запланировать серию').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const lessons: Lesson[] = await (await workspaceGet(page, '/api/lessons')).json()
    const first = lessons.find((lesson) => lesson.series_id)
    if (!first) throw Error('Нет серии')
    await openLesson(page, first.id, monday.toString())
    await button(page, 'Изменить повторы').click()
    await button(page, 'Пн').click()
    await button(page, 'Вт').click()
    await button(page, 'Сохранить').click()
    await expect(page.getByRole('dialog').getByText(/Вторник,/)).toBeVisible()
    const replacement = new URL(page.url()).searchParams.get('id')!
    expect(replacement).not.toBe(first.id)
    expect((await readLesson(page, replacement)).series_date).toBe(tuesday.toString())
    await button(page, 'Ещё').click()
    await page.getByRole('menuitem', { name: 'Удалить' }).click()
    const scope = page.getByRole('dialog').getByRole('combobox')
    await expect(scope).toHaveValue('one')
    await scope.selectOption('following')
    const impact = page.locator('[data-ui="removal-preview"]')
    await expect(impact).toContainText('занятий 2')
    const other = await page.context().newPage()
    try {
      await openLesson(other, replacement, tuesday.toString())
      await button(other, 'Отметить оплату').click()
      await expect(other.getByRole('dialog').getByText(/Оплачено/)).toBeVisible()
    } finally {
      await other.close()
    }
    await button(page, 'Удалить').click()
    await button(page, 'Проверить заново').click()
    await expect(impact).toContainText(/Из оплаченной суммы уйдёт 1\s500/)
    expect((await readLesson(page, replacement)).paid_on).toBeTruthy()
    await button(page, 'Удалить').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const after: Lesson[] = await (await workspaceGet(page, '/api/lessons')).json()
    expect(after.filter((lesson) => lesson.series_id)).toHaveLength(0)
  },
)

test(
  'пересечения двух серий объединены и подтверждаются без передачи имени ученика',
  { tag: ['@BR-063', '@BR-015'] },
  async ({ page }) => {
    const today = Temporal.PlainDate.from(await openWorkspace(page))
    const monday = today.add({ days: 8 - today.dayOfWeek })
    const end = monday.add({ days: 14 }).toString()
    await weeklyForm(page, monday)
    await page.getByLabel('До какой даты включительно').fill(end)
    await button(page, 'Запланировать серию').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await weeklyForm(page, monday)
    await page.locator('[name="start"]').fill('17:30')
    await page.getByLabel('До какой даты включительно').fill(end)
    await button(page, 'Запланировать серию').click()
    const conflicts = page.locator('[data-ui="lesson-conflicts"] li')
    await expect(conflicts).toHaveCount(1)
    await expect(conflicts).toContainText('Анна Орлова')
    await expect(conflicts).toContainText('(3)')
    const request = page.waitForRequest(
      (req) => req.method() === 'POST' && req.url().endsWith('/api/lessons'),
    )
    await button(page, 'Сохранить с пересечением').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const confirmations = (await request).postDataJSON().confirmed_overlaps
    expect(confirmations).toHaveLength(3)
    expect(Object.keys(confirmations[0]).sort()).toEqual(['ends_at', 'id', 'starts_at'])
    const lessons: Lesson[] = await (await workspaceGet(page, '/api/lessons')).json()
    expect(lessons.filter((lesson) => lesson.series_id)).toHaveLength(6)
  },
)
