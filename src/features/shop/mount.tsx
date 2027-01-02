import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { FolderOpen, ArrowUpRight } from 'lucide-react'
import { demoCheckout, previewing, products, subjects } from './catalog'
import { Catalog } from './ShopCatalog'
import { ProductView } from './ProductView'
import { Checkout, Purchases } from './Checkout'
import '../../styles/shop.css'

const Editor = import.meta.env.DEV ? lazy(() => import('./Editor')) : null
const path = window.location.pathname.replace(/\/$/, '')
function route() {
  if (Editor && path === '/shop/editor') return { title: 'Редактор каталога', content: <Editor /> }
  if (demoCheckout && path === '/shop/purchases')
    return { title: 'Мои покупки', content: <Purchases /> }
  const checkout = path === '/checkout'
  const slug = checkout
    ? new URLSearchParams(location.search).get('product')
    : /^\/shop\/product\/([^/]+)$/.exec(path)?.[1]
  const product = products.find((item) => item.slug === slug)
  if (product) {
    if (checkout && demoCheckout)
      return { title: 'Оформление заказа', content: <Checkout product={product} /> }
    return { title: product.title, content: <ProductView product={product} /> }
  }
  if (path === '/shop') return { title: 'Магазин материалов', content: <Catalog subject="" /> }
  for (const [subject, name] of Object.entries(subjects)) {
    if (path === '/shop/' + subject) return { title: name, content: <Catalog subject={subject} /> }
  }
  return {
    title: 'Страница не найдена',
    content: (
      <div className="shop-shell shop-panel shop-no-results">
        <h1>Страница не найдена</h1>
        <p>Возможно, материал переместили или сняли с публикации.</p>
        <a href="/shop" className="shop-cta">
          В магазин
        </a>
      </div>
    ),
  }
}

const { title, content } = route()
document.title = title + ' — Fenloop'
createRoot(document.getElementById('root')!).render(
  <div className="shop-page">
    <header className="shop-shell shop-top">
      <a className="shop-brand" href="/" aria-label="Fenloop, на главную">
        <img alt="" src="/fenloop/fenloop.svg" width="38" height="33" />
        Fenloop
      </a>
      <nav aria-label="Магазин">
        <a
          href="/shop"
          aria-current={
            path === '/shop' || Object.keys(subjects).some((key) => path === '/shop/' + key)
              ? 'page'
              : undefined
          }
        >
          Магазин
        </a>
        {demoCheckout && (
          <a href="/shop/purchases" aria-current={path === '/shop/purchases' ? 'page' : undefined}>
            <FolderOpen size={19} />
            Мои покупки
          </a>
        )}
        <a href="/login">
          Войти <ArrowUpRight size={18} />
        </a>
      </nav>
    </header>
    {previewing && path !== '/shop/editor' && (
      <aside className="shop-shell shop-draft">
        <span>Предпросмотр черновика</span>
        <a href="/shop/editor">В редактор</a>
      </aside>
    )}
    <main>
      <Suspense
        fallback={
          <p role="status" className="shop-shell">
            Загружаем редактор…
          </p>
        }
      >
        {content}
      </Suspense>
    </main>
    <footer className="shop-shell shop-bottom">
      <a href="/#fennec-shop">На главную Fenloop</a>
      {import.meta.env.DEV && <a href="/shop/editor">Редактор каталога</a>}
    </footer>
  </div>,
)
