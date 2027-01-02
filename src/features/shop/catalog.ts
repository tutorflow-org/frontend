import source from './products.json?raw'
import { samples } from './samples'

export const subjects = { math: 'Математика', russian: 'Русский язык' } as const
export const grades = { ОГЭ: '9 класс', ЕГЭ: '11 класс' } as const
export const kinds = ['Набор', 'Презентация', 'Рабочие листы'] as const
export const formats = ['PDF', 'PPTX', 'PDF + PPTX'] as const
export const covers = ['purple', 'orange', 'green'] as const

export type Product = {
  slug: string
  title: string
  subject: string
  subjectSlug: string
  exam: string
  grade: string
  format: string
  kind: string
  description: string
  price: number
  lessons: string[]
  cover: (typeof covers)[number]
  coverTitle: string
  preview: { title: string; text: string; items?: string[]; image?: string }[]
  featured?: boolean
}

function invalid(field: string, message: string): never {
  throw new Error(field + ' — ' + message)
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(path, 'ожидается объект')
  return value as Record<string, unknown>
}

function text(value: unknown, path: string) {
  if (typeof value !== 'string' || !value.trim()) invalid(path, 'укажите текст')
  return value.trim()
}

function choice<T extends string>(value: unknown, path: string, options: readonly T[]): T {
  const match = options.find((option) => option === value)
  if (!match) invalid(path, 'допустимые значения ' + options.join(', '))
  return match
}

function lines(value: unknown, path: string): string[] {
  if (!Array.isArray(value) || !value.length) invalid(path, 'добавьте хотя бы один пункт')
  return value.map((line, i) => text(line, path + '[' + i + ']'))
}

function preview(value: unknown, path: string): Product['preview'] {
  if (!Array.isArray(value) || !value.length) invalid(path, 'добавьте хотя бы одну страницу')
  return value.map((entry, i) => {
    const field = path + '[' + i + ']'
    const page = record(entry, field)
    const title = text(page.title, field + '.title')
    const result: Product['preview'][number] = {
      title,
      text: page.image && page.text === '' ? '' : text(page.text, field + '.text'),
    }
    if (page.items !== undefined) result.items = lines(page.items, field + '.items')
    if (page.image !== undefined) {
      // Только открытые превью. Запрещены URL, кодированные символы и сегменты . или ..
      const image = page.image
      if (
        typeof image !== 'string' ||
        !/^\/fenloop\/shop\/[a-zA-Z0-9_-]+(?:[./][a-zA-Z0-9_-]+)*\.(?:png|jpg|webp)$/.test(image)
      ) {
        invalid(field + '.image', 'укажите путь к PNG, JPG или WebP внутри /fenloop/shop/')
      }
      result.image = image
    }
    return result
  })
}

export function parseCatalog(value: unknown): Product[] {
  if (!Array.isArray(value)) invalid('products.json', 'ожидается массив товаров')
  const seen = new Set<string>()
  return value.map((entry, index) => {
    const field = 'products[' + index + '].'
    const item = record(entry, 'products[' + index + ']')
    const slug = text(item.slug, field + 'slug')
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      invalid(field + 'slug', 'используйте строчные латинские буквы и цифры через дефис')
    }
    if (seen.has(slug)) invalid(field + 'slug', 'адрес товара повторяется')
    seen.add(slug)
    if (typeof item.price !== 'number' || !Number.isSafeInteger(item.price) || item.price < 1)
      invalid(field + 'price', 'укажите цену в целых рублях больше нуля')
    const subjectSlug = choice(
      item.subjectSlug,
      field + 'subjectSlug',
      Object.keys(subjects) as (keyof typeof subjects)[],
    )
    const exam = choice(item.exam, field + 'exam', Object.keys(grades) as (keyof typeof grades)[])
    const product: Product = {
      slug,
      title: text(item.title, field + 'title'),
      subjectSlug,
      subject: choice(item.subject, field + 'subject', [subjects[subjectSlug]]),
      exam,
      grade: choice(item.grade, field + 'grade', [grades[exam]]),
      kind: choice(item.kind, field + 'kind', kinds),
      format: choice(item.format, field + 'format', formats),
      description: text(item.description, field + 'description'),
      price: item.price,
      lessons: lines(item.lessons, field + 'lessons'),
      cover: choice(item.cover, field + 'cover', covers),
      coverTitle: text(item.coverTitle, field + 'coverTitle'),
      preview: preview(item.preview, field + 'preview'),
    }
    if (item.featured !== undefined) {
      if (typeof item.featured !== 'boolean')
        invalid(field + 'featured', 'ожидается true или false')
      product.featured = item.featured
    }
    return product
  })
}

export const demoCheckout = import.meta.env.DEV || import.meta.env.VITE_SHOP_DEMO === 'true'

// Предпросмотр собственных карточек только в текущей вкладке локального редактора.
export const draftKey = 'fenloop:shop:preview:v1'
function readDraft() {
  if (!import.meta.env.DEV || typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(draftKey)
    if (raw) return parseCatalog(JSON.parse(raw))
  } catch {
    // Если хранилище отключено или формат черновика устарел, открываем обычный каталог.
  }
  return null
}

const draft = readDraft()
export const previewing = draft !== null

function loadCatalog() {
  if (draft) return { products: draft, demoMode: false, catalogError: null }
  try {
    const published = parseCatalog(JSON.parse(source))
    if (demoCheckout && published.length === 0)
      return { products: parseCatalog(samples), demoMode: true, catalogError: null }
    return { products: published, demoMode: false, catalogError: null }
  } catch (error) {
    const catalogError =
      error instanceof Error && !(error instanceof SyntaxError)
        ? error.message
        : 'Проверьте синтаксис файла products.json.'
    return { products: [], demoMode: false, catalogError }
  }
}

export const { products, demoMode, catalogError } = loadCatalog()
