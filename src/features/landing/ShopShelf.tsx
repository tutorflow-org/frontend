import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { ArrowRight } from 'lucide-react'
import { demoCheckout, products } from '../shop/catalog'
import { EmptyCatalog, Highlight, ProductGrid, Subjects } from '../shop/Showcase'

function ShopShelf() {
  const [subject, setSubject] = useState('')
  if (!products.length) return <EmptyCatalog />
  const featured = products
    .filter((p) => !subject || p.subjectSlug === subject)
    .sort((a, b) => Number(!!b.featured) - Number(!!a.featured))
    .slice(0, 3)
  return (
    <div className="shop-shell">
      <div className="shop-intro">
        <h2 className="shop-poster" id="shop-title">
          Готовые <Highlight>материалы</Highlight>
        </h2>
        <Subjects active={subject} onSelect={setSubject} />
      </div>
      <p className="shop-lead">
        Презентации, рабочие листы и наборы к урокам. Посмотрите примеры без регистрации.
      </p>
      {featured.length ? (
        <ProductGrid items={featured} />
      ) : (
        <p role="status">Материалов по этому предмету пока нет.</p>
      )}
      <div className="shop-shelf-tail">
        <span>
          {demoCheckout
            ? 'Демоверсия магазина. Деньги не списываются.'
            : 'Продажи пока не открыты.'}
        </span>
        <a className="shop-cta" href={subject ? '/shop/' + subject : '/shop'}>
          Перейти в магазин <ArrowRight size={21} />
        </a>
      </div>
    </div>
  )
}

// Размер витрины должен быть известен до перехода по ссылке на тарифы или регистрацию.
const shelf = createRoot(document.getElementById('shop')!)
flushSync(() => shelf.render(<ShopShelf />))
