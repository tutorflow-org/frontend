import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Download, FileUp, Eye, Plus, Trash2 } from 'lucide-react'
import {
  catalogError,
  covers,
  demoMode,
  draftKey,
  previewing,
  formats,
  grades,
  kinds,
  parseCatalog,
  products,
  subjects,
  type Product,
} from './catalog'
import { BookArt } from './ProductCard'
import { samples } from './samples'
import '../../styles/shop-editor.css'

const colors = { purple: 'Фиолетовый', orange: 'Оранжевый', green: 'Зелёный' }
const blankPage = () => ({ title: '', text: '' })
const blank = (): Product => ({
  title: '',
  slug: '',
  subject: subjects.math,
  subjectSlug: 'math',
  exam: 'ЕГЭ',
  grade: grades.ЕГЭ,
  kind: 'Набор',
  format: 'PDF',
  description: '',
  lessons: [],
  price: 0,
  cover: 'purple',
  coverTitle: '',
  preview: [blankPage()],
})

const lines = (values: string[]) => values.map((value) => value.trim()).filter(Boolean)

function prepare(card: Product) {
  return {
    ...card,
    lessons: lines(card.lessons),
    preview: card.preview.map((page) => {
      const items = lines(page.items ?? [])
      return {
        ...page,
        text: page.text.trim(),
        image: page.image?.trim() || undefined,
        items: items.length ? items : undefined,
      }
    }),
  }
}

function field(
  label: string,
  value: string,
  set: (text: string) => void,
  rows?: number,
  placeholder?: string,
) {
  const props = {
    value,
    placeholder,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      set(event.target.value),
  }
  return (
    <label>
      {label}
      {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
    </label>
  )
}

function problem(reason: unknown) {
  if (reason instanceof SyntaxError) return 'Проверьте синтаксис файла JSON.'
  if (!(reason instanceof Error)) return 'Проверьте данные карточек.'
  const labels: Record<string, string> = {
    slug: 'адрес карточки',
    price: 'цена',
    title: 'название',
    coverTitle: 'текст на обложке',
    description: 'описание',
    lessons: 'содержание',
    image: 'путь к изображению',
    text: 'текст страницы',
    items: 'пункты списка',
  }
  return reason.message.replace(
    /^products\[(\d+)\](?:\.preview\[(\d+)\])?\.(\w+)/,
    (_, i, page, key) =>
      'Карточка ' +
      (Number(i) + 1) +
      (page ? ', страница ' + (Number(page) + 1) : '') +
      ', ' +
      (labels[key] ?? key),
  )
}

const warn = (event: BeforeUnloadEvent) => event.preventDefault()

function CatalogEditor() {
  const file = useRef<HTMLInputElement>(null)
  const [cards, setCards] = useState<Product[]>(demoMode || catalogError ? [] : products)
  const [index, select] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState(catalogError)
  const card = cards[index]
  const example = samples[0]

  useEffect(() => {
    if (!dirty) return
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function change(next: Product[], at = index) {
    setCards(next)
    select(at)
    setDirty(true)
    setError(null)
  }
  function edit(fields: Partial<Product>) {
    change(cards.map((entry, i) => (i === index ? { ...entry, ...fields } : entry)))
  }
  function editPage(at: number, fields: Partial<Product['preview'][number]>) {
    if (card)
      edit({ preview: card.preview.map((page, i) => (at === i ? { ...page, ...fields } : page)) })
  }
  function remove() {
    if (
      !card ||
      !window.confirm('Удалить карточку «' + (card.title || 'Без названия') + '» из этого списка?')
    )
      return
    change(
      cards.filter((_, i) => i !== index),
      Math.max(0, index - 1),
    )
  }
  async function load(source: File) {
    try {
      const next = parseCatalog(JSON.parse(await source.text()))
      if (
        dirty &&
        !window.confirm(
          'Заменить карточки данными из файла? Все изменения в этой вкладке пропадут.',
        )
      )
        return
      setCards(next)
      select(0)
      setDirty(false)
      setError(null)
    } catch (reason) {
      setError(problem(reason))
    }
  }
  function showDraft() {
    try {
      const next = parseCatalog(cards.map(prepare))
      sessionStorage.setItem(draftKey, JSON.stringify(next))
      window.removeEventListener('beforeunload', warn)
      setDirty(false)
      window.location.assign('/shop')
    } catch (reason) {
      setError(
        reason instanceof DOMException
          ? 'Недоступно хранилище вкладки. Скачайте каталог в JSON.'
          : problem(reason),
      )
    }
  }

  function discardDraft() {
    if (
      !window.confirm(
        'Удалить предпросмотр из этой вкладки и открыть исходный каталог? Нескачанные изменения пропадут.',
      )
    )
      return
    sessionStorage.removeItem(draftKey)
    window.removeEventListener('beforeunload', warn)
    setDirty(false)
    window.location.reload()
  }

  function download() {
    try {
      const next = parseCatalog(cards.map(prepare))
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(next, null, 2) + '\n'], { type: 'application/json' }),
      )
      const link = document.createElement('a')
      link.href = url
      link.download = 'products.json'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setCards(next)
      setDirty(false)
      setError(null)
    } catch (reason) {
      setError(problem(reason))
    }
  }

  const add = (
    <button type="button" onClick={() => change([...cards, blank()], cards.length)}>
      <Plus /> Новая карточка
    </button>
  )
  return (
    <div className="shop-editor" data-ui="shop-editor">
      <div className="se-heading">
        <h1>Редактор каталога</h1>
        <input
          hidden
          ref={file}
          type="file"
          accept=".json,application/json"
          aria-label="Выберите каталог"
          onChange={(event) => {
            const source = event.target.files?.[0]
            event.target.value = ''
            if (source) void load(source)
          }}
        />
        <button type="button" onClick={() => file.current?.click()}>
          <FileUp /> Открыть JSON
        </button>
        {card && (
          <button type="button" onClick={showDraft}>
            <Eye /> Посмотреть в магазине
          </button>
        )}
        <button
          type="button"
          className="se-primary"
          onClick={download}
          disabled={!cards.length && !dirty}
        >
          <Download /> Скачать products.json
        </button>
      </div>
      <p>
        Чтобы сохранить карточки, скачайте каталог. Для публикации замените в проекте файл{' '}
        <code>src/features/shop/products.json</code> скачанным файлом.
      </p>
      {previewing && (
        <div className="se-actions se-preview">
          <p>Сейчас в этой вкладке открыт черновик. Скачайте его до закрытия вкладки.</p>
          <button type="button" onClick={discardDraft}>
            Вернуть исходный каталог
          </button>
        </div>
      )}
      {error && (
        <p className="se-error" role="alert">
          {error}
        </p>
      )}
      {!card ? (
        <section className="se-box se-start">
          {example && <BookArt product={example} />}
          <div>
            <h2>Первый материал</h2>
            <p>Создайте карточку с нуля или отредактируйте готовый пример.</p>
            <div className="se-actions">
              {add}
              {example && (
                <button type="button" onClick={() => change([{ ...example }], 0)}>
                  Заполнить примером
                </button>
              )}
            </div>
          </div>
        </section>
      ) : (
        <div className="se-layout">
          <aside className="se-box se-rail">
            <label>
              Карточка {index + 1} из {cards.length}
              <select value={index} onChange={(event) => select(Number(event.target.value))}>
                {cards.map((entry, i) => (
                  <option key={i} value={i}>
                    {i + 1}. {entry.title || 'Без названия'}
                  </option>
                ))}
              </select>
            </label>
            <BookArt product={card} />
            {add}
            <button type="button" className="se-remove" onClick={remove}>
              <Trash2 /> Удалить карточку
            </button>
            {dirty && <p role="status">Изменения ещё не скачаны</p>}
          </aside>
          <div className="se-fields">
            <section className="se-box se-fields">
              <h2>О материале</h2>
              {field('Название', card.title, (title) => edit({ title }))}
              <label>
                Адрес карточки в магазине
                <input
                  value={card.slug}
                  placeholder="kvadratnye-uravneniya"
                  onChange={(e) => edit({ slug: e.target.value })}
                />
                <small>Только строчные латинские буквы, цифры и дефисы.</small>
              </label>
              <div className="se-pair">
                <label>
                  Предмет
                  <select
                    value={card.subjectSlug}
                    onChange={(e) =>
                      edit({
                        subjectSlug: e.target.value,
                        subject: subjects[e.target.value as keyof typeof subjects],
                      })
                    }
                  >
                    {Object.entries(subjects).map(([id, title]) => (
                      <option key={id} value={id}>
                        {title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Экзамен и класс
                  <select
                    value={card.exam}
                    onChange={(e) =>
                      edit({
                        exam: e.target.value,
                        grade: grades[e.target.value as keyof typeof grades],
                      })
                    }
                  >
                    {Object.entries(grades).map(([exam, grade]) => (
                      <option key={exam} value={exam}>
                        {exam}, {grade}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Вид материала
                  <select value={card.kind} onChange={(e) => edit({ kind: e.target.value })}>
                    {kinds.map((kind) => (
                      <option key={kind}>{kind}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Формат
                  <select value={card.format} onChange={(e) => edit({ format: e.target.value })}>
                    {formats.map((format) => (
                      <option key={format}>{format}</option>
                    ))}
                  </select>
                </label>
              </div>
              {field('Описание', card.description, (description) => edit({ description }), 3)}
              {field(
                'Содержание',
                card.lessons.join('\n'),
                (text) => edit({ lessons: text.split('\n') }),
                4,
                'Каждый урок или раздел с новой строки',
              )}
              <label className="se-check">
                <input
                  type="checkbox"
                  checked={!!card.featured}
                  onChange={(e) => edit({ featured: e.target.checked })}
                />{' '}
                Показывать в подборке
              </label>
            </section>
            <section className="se-box se-fields">
              <h2>Обложка</h2>
              {field('Текст на обложке', card.coverTitle, (coverTitle) => edit({ coverTitle }), 2)}
              <div className="se-actions" role="group" aria-label="Цвет обложки">
                {covers.map((cover) => (
                  <button
                    type="button"
                    key={cover}
                    aria-pressed={card.cover === cover}
                    onClick={() => edit({ cover })}
                  >
                    <span data-color={cover} />
                    {colors[cover]}
                  </button>
                ))}
              </div>
            </section>
            <section className="se-box se-fields">
              <h2>Открытые страницы</h2>
              <p>
                Добавьте текст или путь к изображению для просмотра до покупки. Эти страницы будут
                доступны всем.
              </p>
              {card.preview.map((page, i) => (
                <div className="se-fields se-page" key={i}>
                  <div className="se-actions">
                    <h3>Страница {i + 1}</h3>
                    {card.preview.length > 1 && (
                      <button
                        type="button"
                        className="se-remove"
                        onClick={() => {
                          if (window.confirm('Удалить страницу ' + (i + 1) + ' из примера?'))
                            edit({ preview: card.preview.filter((_, j) => i !== j) })
                        }}
                      >
                        <Trash2 /> Удалить страницу
                      </button>
                    )}
                  </div>
                  {field('Заголовок страницы', page.title, (title) => editPage(i, { title }))}
                  {field('Текст страницы', page.text, (text) => editPage(i, { text }), 3)}
                  {field(
                    'Пункты списка, если нужны',
                    page.items?.join('\n') ?? '',
                    (text) => editPage(i, { items: text.split('\n') }),
                    2,
                    'По одному на строке',
                  )}
                  <label>
                    Путь к изображению
                    <input
                      value={page.image ?? ''}
                      placeholder="/fenloop/shop/primer.webp"
                      onChange={(e) => editPage(i, { image: e.target.value })}
                    />
                    <small>
                      Для открытых изображений используйте PNG, JPG или WebP в папке
                      public/fenloop/shop.
                    </small>
                  </label>
                </div>
              ))}
              <button
                type="button"
                onClick={() => edit({ preview: [...card.preview, blankPage()] })}
              >
                <Plus /> Добавить страницу
              </button>
            </section>
            <section className="se-box se-fields">
              <h2>Цена</h2>
              <label>
                Цена в рублях
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={card.price || ''}
                  onChange={(e) => edit({ price: Number(e.target.value) })}
                />
              </label>
              <p>
                Локально можно попробовать покупку без списания денег. На сайте покупатели увидят
                «Продажи пока не открыты». Не кладите платные материалы в папку public.
              </p>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Editor() {
  return import.meta.env.DEV ? <CatalogEditor /> : null
}
