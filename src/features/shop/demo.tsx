import { useState } from 'react'
import { Download } from 'lucide-react'
import { demoCheckout, previewing, type Product } from './catalog'

// Только список открытых примеров для одной вкладки. Не используется для проверки прав.
const storageKey = previewing ? 'fenloop:shop:preview-purchases:v1' : 'fenloop:shop:demo:v1'
export function purchasedSlugs(): string[] {
  if (!demoCheckout) return []
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function rememberDemo(product: Product) {
  if (!demoCheckout) return false
  try {
    sessionStorage.setItem(
      storageKey,
      JSON.stringify([...new Set([...purchasedSlugs(), product.slug])]),
    )
    return true
  } catch {
    return false
  }
}

async function embedImage(path: string) {
  const response = await fetch(path, { mode: 'same-origin', redirect: 'error' })
  if (!response.ok) throw Error()
  const file = await response.blob()
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw Error()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

// Сохраняем только публичные страницы в автономном HTML с разрывами для печати в PDF.
async function download(product: Product) {
  const doc = document.implementation.createHTMLDocument(product.title)
  doc.documentElement.lang = 'ru'
  const meta = doc.createElement('meta')
  meta.setAttribute('charset', 'utf-8')
  doc.head.prepend(meta)
  function append(parent: HTMLElement, tag: string, text: string) {
    const node = doc.createElement(tag)
    node.textContent = text
    parent.append(node)
    return node
  }
  append(
    doc.head,
    'style',
    `
    body{background:#fff8e9;font:20px/1.5 system-ui;color:#1d1716;margin:0;overflow-wrap:anywhere}
    section{max-width:780px;padding:5%;margin:4% auto;border-radius:26px;background:white;break-after:page}
    section:last-child{break-after:auto} img{max-width:100%;max-height:60vh} h1{line-height:1.2}
    strong{color:#c13a05} p,li{white-space:pre-wrap} @media print{body{background:white} section{margin:0;padding:0}}
  `,
  )
  for (const [index, page] of product.preview.entries()) {
    const section = append(doc.body, 'section', '')
    append(section, 'strong', 'Fenloop / Пример / ' + product.title + ' / ' + (index + 1))
    append(section, 'h1', page.title)
    if (page.image) {
      const image = doc.createElement('img')
      image.src = await embedImage(page.image)
      image.alt = page.title
      section.append(image)
    }
    if (page.text) append(section, 'p', page.text)
    if (page.items) {
      const list = append(section, 'ol', '')
      for (const item of page.items) append(list, 'li', item)
    }
  }
  const file = new Blob(['<!doctype html>', doc.documentElement.outerHTML], {
    type: 'text/html;charset=utf-8',
  })
  const link = document.createElement('a')
  link.download = 'fenloop-' + product.slug + '-demo.html'
  link.href = URL.createObjectURL(file)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

export function SampleDownload({ product }: { product: Product }) {
  const [state, setState] = useState<'ready' | 'pending' | 'error'>('ready')
  if (!demoCheckout) return null
  return (
    <div className="shop-download">
      <button
        className="shop-cta"
        type="button"
        disabled={state === 'pending'}
        onClick={async () => {
          setState('pending')
          try {
            await download(product)
            setState('ready')
          } catch {
            setState('error')
          }
        }}
      >
        <Download />
        {state === 'pending' ? 'Готовим файл…' : 'Скачать пример'}
      </button>
      {state === 'error' && (
        <p role="alert">
          Не удалось сохранить пример. Проверьте доступность изображений и повторите.
        </p>
      )}
    </div>
  )
}
