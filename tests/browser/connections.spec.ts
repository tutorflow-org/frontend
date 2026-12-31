import { expect, test, type Page } from '@playwright/test'
import { button, submitAuth } from './workspace'
import { connectStudent, startInvitation, issueInvitation } from './invitations'

async function confirmAction(page: Page, title: string) {
  await button(page, title).click()
  await page.getByRole('alertdialog').getByRole('button', { name: title, exact: true }).click()
}
test(
  'Ученик видит расписание до отключения и не может открыть рабочие действия репетитора',
  { tag: ['@UC-002', '@UC-010', '@UC-040', '@UC-041', '@UC-050', '@BR-002', '@BR-036', '@BR-043'] },
  async ({ page, browser }) => {
    const student = await browser.newPage({
      baseURL: test.info().project.use.baseURL,
      viewport: { width: 390, height: 844 },
      timezoneId: 'Asia/Krasnoyarsk',
    })
    try {
      await connectStudent(page, student)
      await expect(student.locator('[data-ui="lesson-row"]')).toContainText('Инна Комарова')
      const menu = student.getByRole('navigation', { name: 'Разделы' })
      await button(student, 'Открыть боковое меню').click()
      await expect(menu).toBeVisible()
      await expect(menu.getByRole('link', { name: 'Финансы' })).toHaveCount(0)
      await button(student, 'Закрыть меню').click()
      for (const [width, height] of [
        [390, 844],
        [1366, 768],
        [1920, 1080],
      ] as const) {
        await student.setViewportSize({ width, height })
        await expect
          .poll(() => student.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width)
        if (process.env.CABINET_SHOTS && test.info().project.name === 'chromium')
          await student.screenshot({ path: process.env.CABINET_SHOTS + '/home-' + width + '.png' })
      }
      await student.setViewportSize({ width: 390, height: 844 })
      await student.locator('[data-ui="lesson-row"]').click()
      await expect(student.getByRole('dialog')).toContainText('Инна Комарова')
      await expect(student.getByRole('dialog')).not.toContainText('₽')
      const link = student.url()
      await student.keyboard.press('Escape')
      await button(student, 'Открыть боковое меню').click()
      await menu.getByRole('link', { name: 'Расписание' }).click()
      await expect(student).toHaveURL(/\/student\/schedule$/)
      await expect(student.locator('[data-ui="calendar"]')).toBeVisible()
      await expect(button(student, 'Занятие')).toHaveCount(0)
      await student.goto('/finance?panel=new-lesson')
      await expect(student).toHaveURL(/\/student\/home(?:\?|$)/)
      await expect(student.locator('[data-ui="student-home"]')).toBeVisible()
      await expect(student.locator('[data-ui="finance-list"]')).toHaveCount(0)
      await expect(student.getByRole('dialog')).toHaveCount(0)
      await page.reload()
      await expect(page.locator('[data-ui="student-connection"]')).toContainText('Подключён')
      await confirmAction(page, 'Отключить аккаунт')
      await expect(page.locator('[data-ui="student-connection"]')).toContainText('Не приглашён')
      await student.goto(link)
      await expect(student.getByRole('dialog')).toContainText('Занятие недоступно')
      await expect(student.locator('[data-ui="student-home"]')).toContainText(
        'Подключите репетитора',
      )
      const second = await issueInvitation(page)
      await student.goto(second)
      await expect(button(student, 'Подключиться')).toBeVisible()
      await page.reload()
      await expect(page.locator('[data-ui="student-connection"]')).toContainText(
        'Ожидает подключения',
      )
      await button(student, 'Подключиться').click()
      await expect(student.locator('[data-ui="lesson-row"]')).toHaveCount(1)
      await student.goto(second)
      await expect(student.getByRole('heading', { name: 'Вы уже подключены' })).toBeVisible()
      await expect(button(student, 'Подключиться')).toHaveCount(0)
    } finally {
      await student.close()
    }
  },
)
test(
  'Отзыв во время регистрации оставляет кабинет без связи',
  { tag: ['@UC-002', '@BR-001', '@BR-010'] },
  async ({ page, browser }) => {
    const student = await browser.newPage({ baseURL: test.info().project.use.baseURL })
    try {
      await startInvitation(page, student)
      await confirmAction(page, 'Отозвать ссылку')
      await expect(page.locator('[data-ui="student-connection"]')).toContainText('Не приглашён')
      await submitAuth(student, 'Подтвердить почту', 'registrations/confirm')
      await expect(
        student.getByText(/Аккаунт создан. Приглашение больше не действует/),
      ).toBeVisible()
      await button(student, 'Перейти в кабинет').click()
      await expect(student.locator('[data-ui="student-home"]')).toContainText(
        'Подключите репетитора',
      )
    } finally {
      await student.close()
    }
  },
)
