import { useState } from 'react'
import { ArrowLeft, ArrowRight, Check, FolderOpen } from 'lucide-react'
import { products, type Product } from './catalog'
import { purchasedSlugs, rememberDemo, SampleDownload } from './demo'
import { BookArt } from './ProductCard'
import { Highlight } from './Showcase'

function OrderItem({ product }: { product: Product }) {
  return (
    <a className="shop-order-item" href={'/shop/product/' + product.slug}>
      <BookArt product={product} />
      <div>
        <span className="shop-muted">
          {product.subject}, {product.grade}
        </span>
        <h2>{product.title}</h2>
        <p>
          {product.kind}, {product.format}
        </p>
      </div>
    </a>
  )
}

export function Checkout({ product }: { product: Product }) {
  const [status, setStatus] = useState<'new' | 'saved' | 'temporary'>(() =>
    purchasedSlugs().includes(product.slug) ? 'saved' : 'new',
  )
  if (status !== 'new')
    return (
      <div className="shop-shell shop-checkout">
        <div className="shop-panel shop-success" role="status">
          <Check size={36} />
          <h1>Покупка оформлена</h1>
          <p>Это демо. Деньги не списаны, письмо не отправлено.</p>
          <OrderItem product={product} />
          <SampleDownload product={product} />
          <p className="shop-muted">
            В примере только открытые страницы. Файл HTML можно распечатать или сохранить в PDF
            через браузер.
          </p>
          {status === 'temporary' ? (
            <p>Хранилище браузера недоступно. Скачайте пример до закрытия страницы.</p>
          ) : (
            <a className="shop-text-action" href="/shop/purchases">
              <FolderOpen size={20} />
              Мои покупки
            </a>
          )}
        </div>
        <a className="shop-back" href="/shop">
          Вернуться в магазин <ArrowRight size={20} />
        </a>
      </div>
    )
  return (
    <div className="shop-shell shop-checkout">
      <a className="shop-back" href={'/shop/product/' + product.slug}>
        <ArrowLeft size={20} />К материалу
      </a>
      <form
        className="shop-panel shop-order"
        onSubmit={(event) => {
          event.preventDefault()
          setStatus(rememberDemo(product) ? 'saved' : 'temporary')
          window.scrollTo(0, 0)
        }}
      >
        <h1>Оформление заказа</h1>
        <OrderItem product={product} />
        <div className="shop-total">
          Сумма заказа <strong>{product.price.toLocaleString('ru-RU')} ₽</strong>
        </div>
        <label htmlFor="shop-email">Электронная почта</label>
        <input
          id="shop-email"
          type="email"
          placeholder="teacher@example.test"
          autoComplete="off"
          maxLength={254}
          aria-describedby="shop-hint"
          required
        />
        <p id="shop-hint" className="shop-muted">
          Введите любой тестовый адрес. Мы его не сохраняем и не отправляем письма.
        </p>
        <button className="shop-cta" type="submit">
          Завершить демо-покупку <ArrowRight />
        </button>
        <p className="shop-muted">
          Без регистрации и списания денег. После покупки можно скачать пример материала.
        </p>
      </form>
    </div>
  )
}

export function Purchases() {
  const purchased = new Set(purchasedSlugs())
  const orders = products.filter((p) => purchased.has(p.slug))
  return (
    <div className="shop-shell shop-library">
      <h1 className="shop-poster">
        Мои <Highlight>покупки</Highlight>
      </h1>
      <p className="shop-lead">
        Демо-покупки доступны до закрытия вкладки. Скачать можно открытые страницы в формате HTML.
      </p>
      {orders.length ? (
        <ul className="shop-panel">
          {orders.map((product) => (
            <li key={product.slug}>
              <OrderItem product={product} />
              <SampleDownload product={product} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="shop-panel shop-no-results">
          <FolderOpen size={42} />
          <h2>Покупок пока нет</h2>
          <p>Откройте любой материал в магазине и попробуйте оформить заказ.</p>
        </div>
      )}
      <a className="shop-back" href="/shop">
        <ArrowLeft size={20} />В магазин
      </a>
    </div>
  )
}
