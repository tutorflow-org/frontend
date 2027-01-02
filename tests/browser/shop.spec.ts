import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const email = 'shop-preview@example.test'
const title = 'Квадратные уравнения'

// Примеры не зависят от того, какие товары уже добавлены в публикуемый каталог.
test.beforeEach(async ({ page }) => {
  await page.route(
    (url) => url.pathname.endsWith('/shop/products.json') && url.searchParams.has('raw'),
    (route) => route.fulfill({ contentType: 'text/javascript', body: 'export default "[]"' }),
  )
})

async function checkWidth(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
}

async function expectNoStoredEmail(page: Page) {
  const stored = await page.evaluate((address) => {
    const containsAddress = (storage: Storage) => {
      const text = JSON.stringify(storage).toLowerCase()
      return text.includes(address) || text.includes(encodeURIComponent(address).toLowerCase())
    }
    return { local: containsAddress(localStorage), session: containsAddress(sessionStorage) }
  }, email)
  expect(stored).toEqual({ local: false, session: false })
}

test('выбранный предмет сохраняется при переходе из витрины в магазин', async ({ page }) => {
  await page.goto('/#fennec-shop')
  const shop = page.locator('#shop')
  const cards = shop.locator('.shop-product-card')
  await expect(cards).toHaveCount(3)
  await shop.getByRole('button', { name: 'Русский язык', exact: true }).click()
  await expect(cards).toHaveCount(3)
  await expect(cards.filter({ hasText: 'Русский язык' })).toHaveCount(3)
  const link = shop.getByRole('link', { name: 'Перейти в магазин' })
  await expect(link).toHaveAttribute('href', '/shop/russian')
  await link.click()
  await expect(page).toHaveURL('/shop/russian')
  await expect(page.locator('.shop-product-card').first()).toContainText('Русский язык')
})

test('поиск по теме урока, просмотр и демо-покупка без отправки почты', async ({
  page,
  context,
}) => {
  const blocked: string[] = []
  await context.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (
      url.pathname.startsWith('/api/') ||
      !['GET', 'HEAD'].includes(request.method()) ||
      decodeURIComponent(url.search).toLowerCase().includes(email)
    ) {
      blocked.push(request.method() + ' ' + url.pathname)
      return route.abort()
    }
    return route.continue()
  })

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/shop')
  const cards = page.locator('.shop-product-card')
  await expect(cards.first()).toBeVisible()
  await checkWidth(page)
  await page.locator('input[type="search"]').fill('Дискриминант')
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText(title)
  await checkWidth(page)
  await cards.locator('.shop-card-link').click()
  await expect(page).toHaveURL('/shop/product/quadratic-equations')
  await page.getByRole('button', { name: 'Следующая страница' }).click()
  await expect(page.getByText('Разбор для репетитора', { exact: true })).toBeVisible()
  await checkWidth(page)

  const checkout = page.getByRole('link', { name: 'К оформлению' })
  await expect(checkout).toHaveAttribute('href', '/checkout?product=quadratic-equations')
  await checkout.click()
  await expect(page).toHaveURL('/checkout?product=quadratic-equations')
  const input = page.locator('input[type="email"]')
  await expect(input).toHaveJSProperty('required', true)
  await expect(input).toHaveValue('')
  expect(await input.evaluate((field: HTMLInputElement) => field.validity.valueMissing)).toBe(true)
  await checkWidth(page)
  await input.fill(email)
  await page.getByRole('button', { name: 'Завершить демо-покупку' }).click()
  await expect(page.getByText('Покупка оформлена', { exact: true })).toBeVisible()
  await expect(page.getByText('Скачать пример', { exact: true })).toBeVisible()
  const sampleDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать пример' }).click()
  const sample = await sampleDownload
  expect(sample.suggestedFilename()).toBe('fenloop-quadratic-equations-demo.html')
  const content = await readFile(await sample.path(), 'utf8')
  expect(content).toContain('Разбор для репетитора')
  expect(content).not.toContain(email)
  await checkWidth(page)
  await expectNoStoredEmail(page)

  await page.goto('/shop/purchases')
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
  await expectNoStoredEmail(page)
  // Вторая вкладка того же профиля разделяет localStorage, но не sessionStorage.
  const other = await context.newPage()
  await other.goto('/shop/purchases')
  await expect(other.locator('main')).toBeVisible()
  await expect(other.getByText(title, { exact: true })).toHaveCount(0)
  await other.close()
  expect(blocked).toEqual([])
})

test('редактор проверяет карточки и показывает черновик только в текущей вкладке', async ({
  page,
}) => {
  const dialogs: string[] = []
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.type())
    await dialog.accept()
  })
  await page.goto('/shop/editor')
  await page.getByRole('button', { name: 'Заполнить примером' }).click()
  const file = page.locator('input[type=file]')
  await file.setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('[{}]'),
  })
  await expect(page.getByRole('alert')).toContainText('Карточка 1')
  await page.getByLabel('Название', { exact: true }).fill('Пробный набор')
  await page.getByRole('button', { name: 'Посмотреть в магазине' }).click()
  await expect(page).toHaveURL('/shop')
  expect(dialogs).toEqual([])
  await expect(page.locator('.shop-product-card')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Пробный набор' })).toBeVisible()
  await page.getByRole('link', { name: 'В редактор' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать products.json' }).click()
  const json = await download
  expect(json.suggestedFilename()).toBe('products.json')
  await page.getByRole('button', { name: 'Вернуть исходный каталог' }).click()
  await expect(page.getByRole('heading', { name: 'Первый материал' })).toBeVisible()
  await file.setInputFiles(await json.path())
  await expect(page.getByLabel('Название', { exact: true })).toHaveValue('Пробный набор')
})

test('адрес фильтра можно открыть заново, отсутствующая карточка не ведёт к оформлению', async ({
  page,
}) => {
  await page.goto('/shop')
  await page.getByLabel('Все типы').selectOption('Презентация')
  await page.getByRole('button', { name: 'Математика' }).click()
  await page.reload()
  await expect(page.locator('.shop-product-card')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Линейная функция' })).toBeVisible()
  await page.getByRole('searchbox').fill('нет такого названия')
  await expect(page.getByRole('heading', { name: 'Такого материала пока нет' })).toBeVisible()
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click()
  await expect(page).toHaveURL('/shop')
  await expect(page.locator('.shop-product-card')).toHaveCount(7)
  await page.goto('/checkout?product=unknown')
  await expect(page.getByRole('heading', { name: 'Страница не найдена' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Завершить демо-покупку' })).toHaveCount(0)
})
