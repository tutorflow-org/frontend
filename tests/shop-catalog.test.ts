import { existsSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseCatalog } from '../src/features/shop/catalog'
import source from '../src/features/shop/products.json?raw'
import { samples } from '../src/features/shop/samples'

const example = samples[0]!

it('проверяет публикуемый products.json, включая пустой каталог', () => {
  const published = JSON.parse(source)
  const cards = parseCatalog(published)
  expect(cards).toHaveLength(published.length)
  for (const card of cards) {
    for (const page of card.preview) {
      if (page.image)
        expect(existsSync('public' + page.image), 'Не найдено превью ' + page.image).toBe(true)
    }
  }
  expect(parseCatalog([])).toEqual([])
})

it('демо повторяет три набора из макета и даёт посмотреть страницы без оплаты', () => {
  const parsed = parseCatalog(samples)
  expect(
    parsed
      .filter((product) => product.featured)
      .map(({ title, price, cover, lessons }) => [title, price, cover, lessons.length]),
  ).toEqual([
    ['Квадратные уравнения', 590, 'purple', 5],
    ['Сочинение по тексту', 790, 'orange', 6],
    ['Планиметрия', 690, 'green', 5],
  ])
  for (const product of parsed) {
    expect([2, 3]).toContain(product.preview.length)
  }
  for (const subject of ['math', 'russian']) {
    const kinds = parsed.filter((p) => p.subjectSlug === subject).map((p) => p.kind)
    expect(kinds).toContain('Презентация')
    expect(kinds).toContain('Рабочие листы')
  }
})

it('ошибка указывает на поле и позицию товара, повтор адреса запрещён', () => {
  expect(() => parseCatalog({})).toThrow('products.json')
  expect(() => parseCatalog([example, example])).toThrow('products[1].slug')
  for (const [field, value] of Object.entries({
    slug: '../math',
    title: '  ',
    subjectSlug: 'russian',
    exam: 'Экзамен',
    grade: '11 класс',
    kind: 'Урок',
    format: 'ZIP',
    featured: 1,
    cover: 'pink',
    lessons: [],
    preview: [],
  })) {
    expect(() => parseCatalog([{ ...example, [field]: value }])).toThrow('products[0].')
  }
  expect(() =>
    parseCatalog([{ ...example, preview: [{ title: 'План', text: 'Урок', items: [' '] }] }]),
  ).toThrow('products[0].preview[0].items[0]')
})

it.each([0, -1, 0.3, NaN, Infinity, '150', Number.MAX_SAFE_INTEGER + 1])(
  'отклоняет цену %s',
  (price) => {
    expect(() => parseCatalog([{ ...example, price }])).toThrow('price')
  },
)

it('разрешает страницу с одним изображением и отклоняет обход локального каталога', () => {
  const imagePage = (image: string) =>
    parseCatalog([{ ...example, preview: [{ title: 'Урок', text: '', image }] }])
  for (const name of ['math/lesson-1.webp', 'first.png', 'page_1.jpg']) {
    const path = '/fenloop/shop/' + name
    expect(imagePage(path)[0]?.preview[0]?.image).toBe(path)
  }
  for (const path of [
    'https://example.org/a.png',
    '/fenloop/shop2/a.png',
    '/fenloop/shop/a.svg',
    '/fenloop/shop/../private.png',
    '/fenloop/shop/%2e%2e/private.png',
    '/fenloop/shop/lesson/..\\private.png',
    '/fenloop/shop/page.png?x=1',
    '/fenloop/shop/file.png#fragment',
    '/fenloop/shop//x.jpg',
    '/fenloop/shop/.hidden.png',
  ])
    expect(() => imagePage(path)).toThrow('image')
})

describe('выбор каталога', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.doUnmock('../src/features/shop/products.json?raw')
    vi.resetModules()
  })

  async function load(raw: string, dev = false, demo = 'false') {
    vi.resetModules()
    vi.stubEnv('DEV', dev)
    vi.stubEnv('VITE_SHOP_DEMO', demo)
    vi.doMock('../src/features/shop/products.json?raw', () => ({ default: raw }))
    return import('../src/features/shop/catalog')
  }

  it('пустая публикация не подставляет демоцены', async () => {
    const catalog = await load('[]')
    expect(catalog.demoCheckout).toBe(false)
    expect(catalog.demoMode).toBe(false)
    expect(catalog.products).toEqual([])
    expect(catalog.catalogError).toBeNull()
  })
  it('пустой каталог показывает примеры в dev или при явном включении', async () => {
    for (const dev of [true, false]) {
      const catalog = await load('[]', dev, dev ? 'false' : 'true')
      expect(catalog.demoCheckout).toBe(true)
      expect(catalog.demoMode).toBe(true)
      expect(catalog.products).toEqual(samples)
    }
  })
  it('демопокупка опубликованных товаров зависит от режима и не подменяет каталог', async () => {
    const published = [{ ...example, slug: 'other' }]
    for (const [dev, demo, allowed] of [
      [false, 'false', false],
      [true, 'false', true],
      [false, 'true', true],
    ] as const) {
      const catalog = await load(JSON.stringify(published), dev, demo)
      expect(catalog.demoCheckout).toBe(allowed)
      expect(catalog.demoMode).toBe(false)
      expect(catalog.products).toEqual(published)
    }
  })
  it.each(['[', '[{}]'])(
    'ошибка данных не ломает импорт лендинга и не включает примеры',
    async (raw) => {
      const catalog = await load(raw, true, 'true')
      expect(catalog.demoMode).toBe(false)
      expect(catalog.products).toEqual([])
      expect(catalog.catalogError).toBeTruthy()
    },
  )
})
