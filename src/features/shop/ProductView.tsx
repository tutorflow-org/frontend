import { useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, BookOpen } from 'lucide-react'
import { demoCheckout, type Product } from './catalog'
import { BookArt } from './ProductCard'
import { purchasedSlugs, SampleDownload } from './demo'

function PreviewImage({ source, title }: { source: string; title: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <p role="status">Не удалось загрузить изображение страницы.</p>
  return (
    <a
      className="shop-preview-img"
      href={source}
      target="_blank"
      rel="noreferrer"
      aria-label="Открыть изображение в полном размере"
    >
      <img src={source} alt={title} onError={() => setFailed(true)} />
    </a>
  )
}

function Preview({ product }: { product: Product }) {
  const [index, setIndex] = useState(0)
  const pages = product.preview
  const page = pages[index]
  if (!page) return null
  return (
    <section className="shop-panel shop-preview" id="preview" aria-label="Пример материала">
      <div className="shop-preview-top">
        <h2>Превью материала</h2>
        {pages.length > 1 && (
          <div className="shop-pager">
            <button
              aria-label="Предыдущая страница"
              onClick={() => setIndex(index - 1)}
              disabled={index === 0}
            >
              <ChevronLeft />
            </button>
            <span>
              {index + 1} из {pages.length}
            </span>
            <button
              aria-label="Следующая страница"
              onClick={() => setIndex(index + 1)}
              disabled={index === pages.length - 1}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <article aria-live="polite" aria-atomic="true" className="shop-slide">
        <h3>{page.title}</h3>
        {page.image && <PreviewImage key={page.image} source={page.image} title={page.title} />}
        {page.text && <p>{page.text}</p>}
        {page.items && (
          <ol>
            {page.items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ol>
        )}
      </article>
    </section>
  )
}

export function ProductView({ product }: { product: Product }) {
  const purchased = purchasedSlugs().includes(product.slug)
  return (
    <div className="shop-shell shop-detail">
      <a className="shop-back" href={'/shop/' + product.subjectSlug}>
        <ArrowLeft size={20} />
        {product.subject}
      </a>
      <div className="shop-product-head">
        <BookArt product={product} />
        <div className="shop-info">
          <div className="shop-tags">
            {[product.kind, product.exam, product.grade, product.format].map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
          <h1>{product.title}</h1>
          <p>{product.description}</p>
          <div className="shop-order-buttons">
            <strong>{product.price.toLocaleString('ru-RU')} ₽</strong>
            {demoCheckout &&
              (purchased ? (
                <SampleDownload product={product} />
              ) : (
                <a className="shop-cta" href={'/checkout?product=' + product.slug}>
                  К оформлению <ArrowRight />
                </a>
              ))}
          </div>
          <p className="shop-muted">
            {demoCheckout
              ? purchased
                ? 'Уже в «Моих покупках» этой вкладки.'
                : 'Демо без регистрации. Оплата отключена.'
              : 'Продажи пока не открыты.'}
          </p>
        </div>
      </div>
      <div className="shop-pages">
        <Preview product={product} />
        <section className="shop-panel shop-contents">
          <h2>
            <BookOpen size={24} />
            Что внутри
          </h2>
          <ol>
            {product.lessons.map((lesson, i) => (
              <li key={i}>{lesson}</li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}
