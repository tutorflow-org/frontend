import { expect, test } from '@playwright/test'
import { button } from './workspace'

test(
  'Лендинг и демо двух ролей работают без API',
  { tag: ['@UC-006', '@BR-065'] },
  async ({ page }) => {
    const api: string[] = []
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route(
      (url) => url.pathname.startsWith('/api/'),
      (route) => {
        api.push(route.request().method())
        return route.abort()
      },
    )
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /Меньше\s*рутины\s*Больше\s*времени/i,
    )
    const register = page.getByRole('link', { name: 'Начать бесплатно' })
    await expect(register).toHaveAttribute('href', '#fennec-signup')
    await expect(page.locator('header').getByRole('link', { name: 'Регистрация' })).toHaveAttribute(
      'href',
      '#fennec-signup',
    )
    await expect(page.locator('header').getByRole('link', { name: 'Войти' })).toHaveAttribute(
      'href',
      '/login',
    )
    await expect(page.locator('[data-switch], .dock, #objects, .night')).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText(/Лемур/i)
    await expect(page.locator('[data-feature]')).toHaveText([
      'Главная',
      'Расписание',
      'Ученики',
      'Задания',
      'Финансы',
      'Ученику',
    ])
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height })
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width)
      await expect(register).toBeInViewport()
      await expect(page.locator('.fox img')).toBeInViewport()
      if (process.env.CABINET_SHOTS && test.info().project.name === 'chromium') {
        await page.screenshot({ path: process.env.CABINET_SHOTS + '/fennec-' + width + '.png' })
      }
    }
    await button(page, 'Открыть демо').click()
    await expect(page).toHaveURL(/#fennec-demo$/)
    const demo = page.frameLocator('#workspace-view iframe')
    await expect(demo.getByText('Ближайшие занятия').first()).toBeVisible()
    await button(page, 'Ученик').click()
    await expect(
      demo.locator('[data-ui=student-home]').getByRole('button', {
        name: /Следующее занятие|Идёт занятие/,
      }),
    ).toBeVisible()
    await button(page, 'Закрыть демо').click()
    await expect(page).toHaveURL(/\/$/)
    await expect(register).toBeInViewport()
    expect(api).toEqual([])
    expect(errors).toEqual([])
  },
)

test('Навигация по возможностям поддерживает клавиатуру и возврат назад', async ({ page }) => {
  await page.goto('/#fennec-students')
  const roster = page
    .getByRole('button', { name: 'Ученики', exact: true })
    .and(page.locator('[data-feature]'))
  await expect(roster).toHaveAttribute('aria-current', 'location')
  await roster.press('ArrowRight')
  await expect(page).toHaveURL(/#fennec-homework$/)
  await page.goBack()
  await expect(roster).toHaveAttribute('aria-current', 'location')
  await roster.press('End')
  await expect(page).toHaveURL(/#fennec-student$/)
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/#fennec-home$/)
})

for (const [width, height] of [
  [1366, 768],
  [390, 844],
] as const) {
  test(`Прокрутка ведёт к витрине без смены вкладки при ширине ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/#fennec-schedule')
    const active = page.locator('#features .flow-stop.is-current')
    await expect(active.locator('[data-model=alarm]')).toBeInViewport()
    const before = await page.evaluate(() => window.scrollY)
    await page.locator('[data-feature=students]').click()
    await expect(active.locator('.folder')).toBeInViewport()
    await expect(active.locator('#students .flow-frame img')).toBeInViewport()
    await expect(active.locator('.folder')).toHaveCSS('animation-name', 'lift-folder')
    await expect(active.locator('.flow-frame img')).toHaveCSS('animation-name', 'none')
    await expect(page.locator('#features .flow-stop:visible')).toHaveCount(1)
    expect(await page.evaluate(() => window.scrollY)).toBe(before)
    await page.mouse.move(width / 2, height / 2)
    await page.mouse.wheel(0, height)
    await expect(page.locator('#shop-title')).toBeInViewport()
    await expect(page.locator('.flow-choices')).not.toBeInViewport()
    await expect(page.locator('[data-feature=students]')).toHaveAttribute(
      'aria-current',
      'location',
    )
    await page.mouse.wheel(0, -height)
    await expect(active.locator('.folder')).toBeInViewport()
    await expect(page).toHaveURL(/#fennec-students$/)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.locator('#students .folder')).toHaveCSS('animation-name', 'none')
    await expect(page.locator('#features .flow-stop:visible')).toHaveCount(1)
  })
}

test('Ученик видит инструкции по приглашению, реальная регистрация доступна репетитору', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#lemur')
  await expect(page.locator('.fox img')).toBeInViewport()
  await expect(page.locator('[data-switch], .night')).toHaveCount(0)
  const menu = button(page, 'Меню')
  await menu.press('Enter')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'О платформе' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await menu.click()
  await page.locator('header').getByRole('link', { name: 'Тарифы' }).click()
  await expect(page).toHaveURL(/#fennec-pricing$/)
  await expect(page.locator('#pricing')).toBeInViewport()
  await page.getByRole('tab', { name: 'Ученику' }).click()
  await expect(page.locator('#answers-student')).toContainText('личную ссылку')
  await page.getByRole('tab', { name: 'Ученику' }).press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Тарифы' })).toHaveAttribute('aria-selected', 'true')
  await button(page, 'Сколько стоит подписка?').click()
  await expect(page.locator('#answer-plans-1')).toContainText('4 900 ₽')
  await page.getByRole('tab', { name: 'Тарифы' }).press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Вход' })).toHaveAttribute('aria-selected', 'true')
  await button(page, 'Как восстановить пароль?').click()
  await expect(page.getByRole('link', { name: 'Перейти ко входу' })).toHaveAttribute(
    'href',
    '/login',
  )
})

test('Отдельное демо сохраняет работу между ролями и сбрасывает после перезагрузки', async ({
  page,
}) => {
  const requests: string[] = []
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => {
      requests.push(route.request().url())
      return route.abort()
    },
  )
  await page.goto('/')
  const tutor = button(page, 'Я репетитор')
  await tutor.click()
  await expect(page).toHaveURL(/#fennec-demo$/)
  const preview = page.frameLocator('#workspace-view iframe')
  const action = (name: string) => preview.getByRole('button', { name, exact: true })
  await expect(preview.locator('.ex-preview')).toContainText('Уравнения и степени')
  await action('Выдать работу').click()
  await preview.getByRole('button', { name: /Получатели/ }).click()
  await preview.getByRole('menuitemcheckbox', { name: /Анна Смирнова/ }).click()
  await preview.getByRole('menuitem', { name: /Готово/ }).click()
  await action('Выдать тест').click()
  await expect(preview.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Ученик').click()
  const assigned = preview.getByRole('button', { name: /Уравнения и степени/ })
  await assigned.click()
  await action('Начать тест').click()
  await preview.getByLabel('Краткий ответ').fill('21')
  await action('Сохранить ответ').click()
  await action('Сдать тест').click()
  await action('Подтвердить сдачу').click()
  await expect(preview.getByRole('dialog')).toContainText('1 из 4')
  await button(page, 'Репетитор').click()
  const row = preview.locator('[data-ui=issued-work]').filter({ hasText: 'Уравнения и степени' })
  await expect(row).toContainText('Анна Смирнова')
  await expect(row).toContainText(/1\s*(из|\/)\s*4/)
  await button(page, 'Закрыть демо').click()
  await expect(page).toHaveURL(/\/$/)
  await expect(tutor).toBeFocused()
  await expect(page.locator('#workspace-view')).toBeHidden()
  await page.reload()
  await tutor.click()
  await expect(preview.locator('.ex-preview')).toContainText('Уравнения и степени')
  await button(page, 'Ученик').click()
  await expect(preview.getByText('Графики и производная').first()).toBeVisible()
  await expect(assigned).toHaveCount(0)
  expect(requests).toEqual([])
})

for (const [width, height] of [
  [1366, 768],
  [390, 844],
] as const) {
  test(`Галерея содержит только снимки. Просмотр и клики не загружают демо при ширине ${width} px`, async ({
    page,
  }) => {
    const requests: string[] = []
    page.on('request', (req) => {
      const url = new URL(req.url())
      if (url.pathname === '/demo.html' || url.pathname.startsWith('/api/'))
        requests.push(url.pathname)
    })
    await page.setViewportSize({ width, height })
    await page.goto('/#fennec-features')
    const section = page.locator('#features')
    await expect(
      section.locator('iframe,dialog,[data-expand],.flow-frame :is(a,button,input,[tabindex])'),
    ).toHaveCount(0)
    await expect(button(page, 'На весь экран')).toHaveCount(0)
    // Дождаться перехода к разделу по ссылке до первого клика по вкладке.
    await expect(section.locator('#home picture img')).toBeInViewport()
    for (const id of ['home', 'schedule', 'students', 'homework', 'finance', 'student']) {
      const tab = section.locator('[data-feature=' + id + ']')
      await tab.click()
      await expect(tab).toHaveAttribute('aria-current', 'location')
      const shot = section.locator('#' + id + ' picture img')
      await expect(shot).toBeInViewport()
      await expect
        .poll(() =>
          shot.evaluate((img: HTMLImageElement) =>
            img.complete && img.naturalWidth > 0 ? img.currentSrc.split('/').pop() : null,
          ),
        )
        .toBe(id + (width === 390 ? '-mobile' : '') + '.webp')
      const box = await shot.boundingBox()
      if (!box) throw Error('Не виден снимок')
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.33)
      await expect(page).toHaveURL(new RegExp('#fennec-' + id + '$'))
      await expect(page.locator('#workspace-view')).toBeHidden()
    }
    expect(requests).toEqual([])
  })
}

test('Ученик открывает интерактивное демо отдельно от снимков', async ({ page }) => {
  await page.goto('/#fennec-student')
  const learner = button(page, 'Я ученик')
  await learner.click()
  await expect(page).toHaveURL(/#fennec-demo$/)
  const preview = page.frameLocator('#workspace-view iframe')
  await expect(preview.getByRole('heading', { name: 'Домашняя работа', exact: true })).toBeVisible()
  await preview.getByRole('link', { name: 'Материалы', exact: true }).click()
  await expect(preview.getByRole('heading', { name: 'Материалы', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#fennec-student$/)
  await expect(learner).toBeFocused()
  await expect(learner).toBeInViewport()
})

test('Тарифы, годовая скидка, сравнение и выбор в форме регистрации', async ({ page }) => {
  await page.goto('/#fennec-compare')
  const dialog = page.locator('#panel')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('switch').click()
  await expect(dialog.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  await expect(dialog.getByRole('row', { name: /Пробный период/ })).toContainText('14 дней')
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(page).toHaveURL(/#fennec-pricing$/)
  const prices = page.locator('#pricing .fare strong')
  await expect(prices).toHaveText(['1 900 ₽', '4 900 ₽'])
  await page
    .locator('#pricing')
    .getByRole('button', { name: /На год/ })
    .click()
  await expect(prices).toHaveText(['1 615 ₽', '4 165 ₽'])
  await button(page, 'Сравнить тарифы').click()
  await expect(dialog).toContainText('19 380 ₽')
  await expect(dialog).toContainText('49 980 ₽')
  await dialog.getByRole('button', { name: 'Выбрать тариф «Про»' }).click()
  await expect(page).toHaveURL(/#fennec-signup$/)
  const signup = page.locator('#signup')
  const summary = signup.getByRole('status')
  await expect(summary).toBeInViewport()
  await expect(summary).toHaveText('Расчёт для «Про», 4 165 ₽ в месяц, 49 980 ₽ за год')
  const email = signup.getByLabel('Почта', { exact: true })
  await email.fill('tutor@example.com')
  await page.goBack()
  await expect(page).toHaveURL(/#fennec-pricing$/)
  await button(page, 'На месяц').click()
  await button(page, 'Подробнее о «Старте»').click()
  await expect(dialog).toHaveAccessibleName('Тариф «Старт»')
  await button(page, 'Выбрать «Старт»').click()
  await expect(summary).toHaveText('Расчёт для «Старт», 1 900 ₽ в месяц')
  await expect(email).toHaveValue('tutor@example.com')
})

test('Демо приглашения остаётся внутри примера даже при запрете встраивания страниц', async ({
  page,
}) => {
  const api: string[] = []
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => {
      api.push(route.request().url())
      return route.abort()
    },
  )
  await page.route('**/demo.html', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(), 'x-frame-options': 'DENY' } })
  })
  await page.goto('/#fennec-demo')
  const demo = page.frameLocator('#workspace-view iframe')
  await demo.getByRole('link', { name: 'Ученики', exact: true }).click()
  await demo.getByRole('button', { name: 'Пригласить', exact: true }).click()
  await demo.locator('#invite-student').click()
  await demo.getByRole('option', { name: /Миша Орлов/ }).click()
  await demo.locator('[data-ui=issue-invitation]').click()
  await expect(demo.locator('[data-ui=copy-invitation]')).toHaveCount(0)
  await demo.locator('[data-ui=open-invitation]').click()
  await demo.getByRole('button', { name: 'Войти как Миша Орлов' }).click()
  await demo.getByRole('button', { name: 'Подключиться', exact: true }).click()
  await expect(demo.getByRole('button', { name: 'Вы подключены' })).toBeVisible()
  expect(api).toEqual([])
})

test('Реальные формы и приглашения используют HTTP-клиент независимо от демо', async ({ page }) => {
  const requests: string[] = []
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path === '/api/me/profile')
        return route.fulfill({ status: 401, json: { code: 'session_required', detail: 'Войдите' } })
      requests.push(request.method() + ' ' + path)
      if (path === '/api/registrations') {
        expect(request.headers()['idempotency-key']).toBeTruthy()
        expect(Object.keys(request.postDataJSON()).sort()).toEqual([
          'email',
          'password',
          'password_confirmation',
        ])
        return route.fulfill({
          status: 202,
          json: {
            registration_id: '00000000-0000-4000-8000-000000000001',
            message: 'Проверьте почту',
            expires_in: 600,
            retry_after: 30,
          },
        })
      }
      if (path === '/api/sessions')
        return route.fulfill({
          status: 401,
          json: { code: 'invalid_credentials', detail: 'Проверьте почту и пароль' },
        })
      if (path === '/api/invitations/preview') {
        expect(request.postDataJSON()).toEqual({ token: 'test-invitation' })
        return route.fulfill({
          json: { tutor_name: 'Тестовый репетитор', already_connected: false },
        })
      }
      return route.abort()
    },
  )
  await page.goto('/#fennec-demo')
  await expect(page.frameLocator('iframe').locator('.v-logo')).toBeVisible()
  await button(page, 'Закрыть демо').click()
  await page.getByRole('link', { name: 'Начать бесплатно' }).click()
  const signup = page.locator('#signup')
  const email = 'tutor@example.test'
  const password = 'DemoPassword-01'
  await signup.locator('[name=email]').fill(email)
  await signup.locator('[name=password]').fill(password)
  await signup.locator('[name=password_confirmation]').fill(password)
  await signup.getByRole('button', { name: 'Получить код' }).click()
  await expect(signup.getByLabel('Код подтверждения')).toBeVisible()
  await page.locator('header').getByRole('link', { name: 'Войти' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.locator('[name=email]').fill(email)
  await page.locator('[name=password]').fill(password)
  await button(page, 'Войти').click()
  await expect(page.getByText('Проверьте почту и пароль')).toBeVisible()
  await page.goto('/invite#test-invitation')
  await expect(page.locator('[data-ui=invitation]')).toContainText('Тестовый репетитор')
  // StrictMode can cancel and restart the invitation preview on mount.
  expect(requests.slice(0, 2)).toEqual(['POST /api/registrations', 'POST /api/sessions'])
  expect(requests.length).toBeGreaterThan(2)
  expect(new Set(requests.slice(2))).toEqual(new Set(['POST /api/invitations/preview']))
})

test('При недоступности демо можно повторить загрузку и вернуться на страницу', async ({
  page,
}) => {
  await page.route('**/demo.html', (route) => route.fulfill({ status: 503, body: 'Unavailable' }), {
    times: 1,
  })
  await page.goto('/#fennec-demo')
  await expect(page.getByText('Демо временно недоступно')).toBeVisible()
  await button(page, 'Попробовать снова').click()
  await expect(page.frameLocator('iframe').locator('.v-logo')).toBeVisible()
  await button(page, 'Закрыть демо').click()
  await expect(page).toHaveURL(/#fennec-features$/)
})
