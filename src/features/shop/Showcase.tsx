import { subjects, catalogError, type Product } from './catalog'
import { ProductCard } from './ProductCard'
import '../../styles/shop-showcase.css'

export function Highlight({ children }: { children: string }) {
  return (
    <span className="shop-underline">
      {children}
      <svg viewBox="0 0 240 25" preserveAspectRatio="none" aria-hidden="true">
        <path d="M5 18Q111 1 235 9M65 22Q160 13 212 17" />
      </svg>
    </span>
  )
}

export function Subjects({
  active,
  onSelect,
}: {
  active: string
  onSelect: (key: string) => void
}) {
  return (
    <div className="shop-subjects" role="group" aria-label="Предмет">
      {Object.entries({ '': 'Все', ...subjects }).map(([slug, name]) => (
        <button
          key={slug}
          type="button"
          aria-pressed={slug === active}
          onClick={() => onSelect(slug)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

export function ProductGrid({ items }: { items: Product[] }) {
  return (
    <div className="shop-product-grid">
      {items.map((product) => (
        <ProductCard key={product.slug} product={product} />
      ))}
    </div>
  )
}

export function EmptyCatalog() {
  return (
    <div className="shop-shell shop-empty-shelf">
      <img alt="" src="/fenloop/fenloop.svg" width="56" height="48" />
      <div>
        <h2 id="shop-title">
          {catalogError ? 'Каталог временно недоступен' : 'Готовим материалы к урокам'}
        </h2>
        <p>
          {catalogError
            ? import.meta.env.DEV
              ? catalogError
              : 'Попробуйте открыть магазин позже.'
            : 'Здесь появятся презентации, рабочие листы и наборы для занятий.'}
        </p>
      </div>
    </div>
  )
}
