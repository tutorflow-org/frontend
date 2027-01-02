import type { Product } from './catalog'
import '../../styles/shop-card.css'

const decor = { purple: 'paperclip', orange: 'pencil', green: 'flower' }
const nouns = new Intl.PluralRules('ru')

function productDetail(product: Product) {
  const count = product.lessons.length
  if (product.kind !== 'Набор' || !count) return product.kind
  const form = nouns.select(count)
  return count + ' ' + (form === 'one' ? 'урок' : form === 'few' ? 'урока' : 'уроков')
}

function Glint() {
  return (
    <path d="M20 5q0 12 13 14Q20 21 20 34 18 21 5 19 18 17 20 5M35 2q1 6 7 7-6 1-7 8-1-7-7-8 6-1 7-7" />
  )
}

function Motif({ cover }: Pick<Product, 'cover'>) {
  if (cover === 'purple')
    return (
      <>
        <path
          stroke="currentColor"
          opacity=".19"
          d="M15 5V128M35 5V128M55 5V128M75 5V128M95 5V128M115 5V128M135 5V128M3 19H148M3 39H148M3 59H148M3 79H148M3 99H148M3 119H148"
        />
        <g
          stroke="currentColor"
          fill="none"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 79H143l-7-5m7 5-7 5M75 122V8l-5 7m5-7 5 7" />
          <path stroke="var(--shop-foil)" strokeWidth="7" d="M13 21Q75 195 137 21" />
        </g>
        <g fill="var(--shop-foil)" stroke="var(--shop-edge)" strokeWidth="2">
          <circle cx="39" cy="79" r="7" />
          <circle cx="111" cy="79" r="7" />
        </g>
      </>
    )
  if (cover === 'orange')
    return (
      <>
        <path
          d="M18 115Q73 96 138 97M63 117Q111 106 124 107"
          stroke="white"
          fill="none"
          strokeLinecap="round"
          strokeWidth="4"
        />
        <g transform="translate(96 2) scale(1.022)" fill="white">
          <Glint />
        </g>
      </>
    )
  return (
    <g strokeLinejoin="round" strokeLinecap="round" strokeWidth="3" stroke="currentColor">
      <circle cx="88" cy="65" r="50" fill="#fffffa" stroke="none" />
      <path d="M89 15 15 108 132 108Z" fill="#9768ff" />
      <path d="m89 15 43 93H82Z" fill="#5725b3" />
      <path d="M89 15 82 108" stroke="#fff" strokeDasharray="4 5" />
      <path d="M89 15 15 108 132 108Z" fill="none" />
      <path d="M67 108 68 94 83 94" fill="none" stroke="white" strokeWidth="2" />
      <circle cx="89" cy="15" r="5" fill="#fff" />
      <circle cx="15" cy="108" r="5" fill="#fff" />
      <circle cx="132" cy="108" r="5" fill="#fff" />
    </g>
  )
}

// The shop and the landing page are separate documents. Keep the wordmark independent of SVG IDs.
function Wordmark() {
  return (
    <svg viewBox="0 0 179 45" className="shop-book-logo">
      <path d="M1 34V2h25v7H10v6h13v7H10v12Z" />
      <path
        fillRule="evenodd"
        d="M51.4 24.2H33.6Q34.5 29 39.5 29Q43.2 29 45.4 26.4L50.3 30.3Q46.2 35 39 35C30.4 35 25 29.6 25 22S30.4 9 38.6 9C47.6 9 52.3 15 51.4 24.2ZM33.6 19.5H43Q42.6 15 38.4 15Q34.5 15 33.6 19.5Z"
      />
      <path d="M54 34V10h8.5v3Q65.7 9 71 9C77.7 9 80.5 13.5 80.5 20V34H72V21C72 18 70.5 16.3 67.8 16.3C64.4 16.3 62.7 18.1 62.7 22V34ZM84 1h8.6V34H84Z" />
      <path
        fillRule="evenodd"
        d="M94.7 22C94.7 14 100.8 9 108.1 9C114.2 9 117.6 12 121.2 16.4C124.8 12 128.2 9 134.3 9C141.6 9 147.7 14 147.7 22S141.6 35 134.3 35C128.2 35 124.8 32 121.2 27.6C117.6 32 114.2 35 108.1 35C100.8 35 94.7 30 94.7 22ZM102.9 22C102.9 25.5 105.3 27.6 108.3 27.6Q111.5 27.6 116.1 22Q111.5 16.4 108.3 16.4C105.3 16.4 102.9 18.5 102.9 22ZM139.5 22C139.5 18.5 137.1 16.4 134.1 16.4Q130.9 16.4 126.3 22Q130.9 27.6 134.1 27.6C137.1 27.6 139.5 25.5 139.5 22Z"
      />
      <path
        fillRule="evenodd"
        d="M150 43V10h8.2v2.8Q161.2 9 166.7 9C173.5 9 178.2 14.5 178.2 22S173.5 35 166.7 35Q161.8 35 158.7 31.7V43ZM158.4 22C158.4 25.4 160.7 27.7 164 27.7S169.4 25.4 169.4 22S167.3 16.3 164 16.3S158.4 18.6 158.4 22Z"
      />
    </svg>
  )
}

export function BookArt({ product }: { product: Product }) {
  const { cover, coverTitle, exam, grade } = product
  return (
    <div className="shop-book-art" data-cover={cover}>
      <div className="shop-book" aria-hidden="true">
        <div className="shop-book-jacket">
          <Wordmark />
          <div className="shop-book-title">{coverTitle}</div>
          {cover === 'orange' && <div className="shop-book-letter">Аа</div>}
          <svg className="shop-book-motif" viewBox="0 0 150 130">
            <Motif cover={cover} />
          </svg>
        </div>
      </div>
      <img
        className="shop-book-prop"
        src={'/fenloop/' + decor[cover] + '.webp'}
        loading="lazy"
        decoding="async"
        alt=""
      />
      <svg className="shop-book-spark" viewBox="0 0 45 45" aria-hidden="true">
        <Glint />
      </svg>
      {(exam || grade) && <span className="shop-book-badge">{exam || grade}</span>}
    </div>
  )
}

export function ProductCard({ product }: { product: Product }) {
  const { title, slug, subject, price, description, kind } = product
  return (
    <article className="shop-product-card">
      <BookArt product={product} />
      <div className="shop-card-details">
        <div className="shop-card-subject">
          <span>{subject}</span>
          <span>{productDetail(product)}</span>
        </div>
        <h3 className="shop-card-title">{title}</h3>
        <p className="shop-card-description">{description}</p>
        <div className="shop-card-action">
          <span className="shop-card-price">{price.toLocaleString('ru-RU')} ₽</span>
          <a
            className="shop-card-link"
            href={'/shop/product/' + slug}
            aria-label={(kind === 'Набор' ? 'Посмотреть набор' : 'Посмотреть') + ' «' + title + '»'}
          >
            Посмотреть
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M4 12h16m-7-7 7 7-7 7" />
            </svg>
          </a>
        </div>
      </div>
    </article>
  )
}
