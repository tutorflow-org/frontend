import { useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'
import { demoCheckout, grades, kinds, products } from './catalog'
import { EmptyCatalog, Highlight, ProductGrid, Subjects } from './Showcase'

const fold = (text: string) => text.toLowerCase().replaceAll('ё', 'е')
const exams = Object.keys(grades)
function Filter({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly string[]
  value: string
  onChange: (v: string) => void
}) {
  return (
    <label className="shop-filter">
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{label}</option>
        {options.map((key) => (
          <option key={key} value={key}>
            {Object.hasOwn(grades, key) ? key + ' / ' + grades[key as keyof typeof grades] : key}
          </option>
        ))}
      </select>
      <ChevronDown size={18} aria-hidden="true" />
    </label>
  )
}

export function Catalog({ subject }: { subject: string }) {
  const params = new URLSearchParams(location.search)
  const [filters, setFilters] = useState({
    subject,
    q: params.get('q') ?? '',
    kind: kinds.find((k) => k === params.get('kind')) ?? '',
    exam: exams.find((e) => e === params.get('exam')) ?? '',
  })
  if (!products.length)
    return (
      <div className="shop-shell shop-catalog">
        <h1 className="shop-poster">
          Магазин <Highlight>Fenloop</Highlight>
        </h1>
        <EmptyCatalog />
        <a className="shop-cta" href="/">
          Вернуться на главную
        </a>
      </div>
    )
  const update = (patch: Partial<typeof filters>) => {
    const next = { ...filters, ...patch }
    setFilters(next)
    const search = new URLSearchParams()
    if (next.q) search.set('q', next.q)
    if (next.kind) search.set('kind', next.kind)
    if (next.exam) search.set('exam', next.exam)
    history.replaceState(
      null,
      '',
      '/shop' + (next.subject ? '/' + next.subject : '') + (search.size ? '?' + search : ''),
    )
  }
  const terms = fold(filters.q.trim()).split(/\s+/)
  const matches = products.filter((p) => {
    if (filters.subject && p.subjectSlug !== filters.subject) return false
    if (filters.exam && p.exam !== filters.exam) return false
    if (filters.kind && p.kind !== filters.kind) return false
    const text = fold(
      [p.title, p.description, p.exam, p.grade, p.kind, p.format, p.subject, ...p.lessons].join(
        ' ',
      ),
    )
    return terms.every((term) => text.includes(term))
  })
  const filtered = filters.q || filters.kind || filters.exam || filters.subject
  return (
    <div className="shop-shell shop-catalog">
      <div className="shop-intro">
        <h1 className="shop-poster">
          Магазин <Highlight>материалов</Highlight>
        </h1>
        <Subjects active={filters.subject} onSelect={(subject) => update({ subject })} />
      </div>
      <p className="shop-lead">
        {demoCheckout
          ? 'Посмотрите примеры и попробуйте купить материал без регистрации. Оплата отключена.'
          : 'Посмотрите содержание и примеры страниц. Продажи пока не открыты.'}
      </p>
      <div className="shop-tools" role="search" aria-label="Поиск материалов">
        <label className="shop-search">
          <Search size={21} aria-hidden="true" />
          <input
            type="search"
            value={filters.q}
            aria-label="Тема или название"
            placeholder="Тема или название"
            maxLength={140}
            onChange={(event) => update({ q: event.target.value })}
          />
        </label>
        <Filter
          label="Все типы"
          options={kinds}
          value={filters.kind}
          onChange={(kind) => update({ kind })}
        />
        <Filter
          label="Все экзамены"
          options={exams}
          value={filters.exam}
          onChange={(exam) => update({ exam })}
        />
      </div>
      <div className="shop-result-count">
        <span role="status">
          Найдено {matches.length} из {products.length}
        </span>
        {filtered && (
          <button
            className="shop-text-action"
            onClick={() => update({ q: '', exam: '', kind: '', subject: '' })}
          >
            <X size={16} />
            Сбросить фильтры
          </button>
        )}
      </div>
      {matches.length ? (
        <ProductGrid items={matches} />
      ) : (
        <div className="shop-panel shop-no-results">
          <h2>Такого материала пока нет</h2>
          <p>Попробуйте другую тему или сбросьте фильтры.</p>
        </div>
      )}
    </div>
  )
}
