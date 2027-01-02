import brandMark from '../assets/Fenloop-mark.svg?raw'
import { paragraph, type PaperBlock } from './paperText'
export { printText } from './paperText'
import { sourceReady } from './sourceMaterial'
import { paperFigures, tariffs } from './TaskMaterial'
import { sampleById } from './exam'
import type { Question } from '../study'

// A4 sheets for the offline example bank. Only the rendered page pixels are embedded.
// Answer pages have their own document, never a hidden layer in the pupil's copy.
function pdf(images: Uint8Array[]) {
  const chunks: BlobPart[] = [],
    offsets = [0]
  const enc = new TextEncoder()
  let size = 0
  function append(data: string | Uint8Array) {
    const bytes = typeof data === 'string' ? enc.encode(data) : data
    chunks.push(bytes.slice())
    size += bytes.length
  }
  function object(body: string, stream?: Uint8Array) {
    offsets.push(size)
    append(
      offsets.length -
        1 +
        ' 0 obj\n<< ' +
        body +
        (stream ? ' /Length ' + stream.length : '') +
        ' >>\n',
    )
    if (stream) {
      append('stream\n')
      append(stream)
      append('\nendstream\n')
    }
    append('endobj\n')
  }
  append('%PDF-1.4\n%Fenloop\n')
  object('/Type /Catalog /Pages 2 0 R')
  object(
    '/Type /Pages /Count ' +
      images.length +
      ' /Kids [' +
      images.map((_, i) => 3 + 3 * i + ' 0 R').join(' ') +
      ']',
  )
  images.forEach((img, i) => {
    const n = 3 + i * 3
    object(
      '/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Sheet ' +
        (n + 1) +
        ' 0 R >> >> /Contents ' +
        (n + 2) +
        ' 0 R',
    )
    object(
      '/Type /XObject /Subtype /Image /Width 1785 /Height 2526 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
      img,
    )
    object('', enc.encode('q 595 0 0 842 0 0 cm /Sheet Do Q\n'))
  })
  const xref = size
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n')
  for (const pos of offsets.slice(1)) append(String(pos).padStart(10, '0') + ' 00000 n \n')
  append(
    'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n',
  )
  return new Blob(chunks, { type: 'application/pdf' })
}
const width = 499,
  bottom = 786
const ink = '#24211e',
  muted = '#625c55',
  accent = '#933914',
  hairline = '#b9b5b1'
const letters = 'АБВГДЕ'
const gap = (height: number): PaperBlock => ({ height, draw() {} })
const total = (blocks: PaperBlock[]) => blocks.reduce((sum, b) => sum + b.height, 0)

export function answerPages(q: Pick<Question, 'written'>) {
  return q.written === 'Сочинение' ? 2 : q.written ? 1 : 0
}

function worksheet(
  title: string,
  questions: Question[],
  keys: boolean,
  figures: Map<string, HTMLImageElement>,
) {
  const logo = new DOMParser().parseFromString(brandMark, 'image/svg+xml')
  const mark = new Path2D(logo.querySelector('path')!.getAttribute('d')!)
  const canvas = document.createElement('canvas')
  canvas.width = 1785
  canvas.height = 2526
  const ctx = canvas.getContext('2d')!
  ctx.scale(3, 3)
  ctx.translate(48, 0)
  const pages: Uint8Array[] = []
  let y = 0
  function text(
    value: string,
    x: number,
    baseline: number,
    size = 11,
    color = ink,
    bold = false,
    maxWidth = width - x,
  ) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px Arial, sans-serif'
    ctx.fillStyle = color
    ctx.fillText(value, x, baseline, maxWidth)
  }
  function line(x: number, y: number, x2: number, y2: number, color = hairline) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x2, y2)
    ctx.strokeStyle = color
    ctx.lineWidth = 0.65
    ctx.stroke()
  }
  function panel(x: number, top: number, w: number, h: number, r: number, fill: string) {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.roundRect(x, top, w, h, r)
    ctx.fill()
  }
  function start(category = keys ? 'Ключи для репетитора' : 'Письменная работа') {
    ctx.fillStyle = '#fff'
    ctx.fillRect(-48, 0, 595, 842)
    ctx.save()
    ctx.translate(0, 27)
    ctx.scale(0.42, 0.42)
    ctx.fillStyle = '#ed501b'
    ctx.fill(mark, 'evenodd')
    ctx.restore()
    text('Fenloop', 29, 42, 16, ink, true)
    ctx.textAlign = 'right'
    text(category, width, 41, 11, muted, true, 225)
    text('Страница ' + (pages.length + 1), width, 816, 10.5, muted, false, 103)
    ctx.textAlign = 'left'
    line(0, 55, width, 55, '#d7cfc9')
    line(0, 797, width, 797, '#d7cfc9')
    line(0, 55, 47, 55, '#d15b24')
    text(pages.length ? title : 'Учебный вариант', 0, 816, 10.5, muted, false, width - 124)
    y = 72
  }
  function end() {
    const raw = atob(canvas.toDataURL('image/jpeg', 0.95).split(',')[1]!)
    pages.push(Uint8Array.from(raw, (c) => c.charCodeAt(0)))
  }
  function next() {
    end()
    start()
  }
  function reserve(h: number) {
    if (y + h > bottom && y > 72) next()
  }
  function place(blocks: PaperBlock[]) {
    for (const b of blocks) {
      reserve(b.height)
      b.draw(y)
      y += b.height
    }
  }
  function image(type: string): PaperBlock {
    const img = figures.get(type)!
    const w = type.startsWith('source-')
      ? Math.min(width, (610 * img.width) / img.height)
      : type === 'sketch'
        ? 315
        : type === 'plots'
          ? 306
          : type === 'axis'
            ? 274
            : 240
    const h = (w * img.height) / img.width
    return {
      height: h + 12,
      draw(top) {
        ctx.drawImage(img, (width - w) / 2, top + 6, w, h)
      },
    }
  }
  function table(): PaperBlock {
    const rows = [['Тариф', 'Взнос, ₽', 'Час, ₽'], ...tariffs]
    const xs = [78, 209, 319, 421]
    return {
      height: rows.length * 23 + 14,
      draw(top) {
        const start = top + 7
        ctx.fillStyle = '#f3f2ef'
        ctx.fillRect(xs[0]!, start, 343, 23)
        rows.forEach((row, i) => {
          const y = start + i * 23
          line(xs[0]!, y, xs[3]!, y)
          row.forEach((cell, j) => text(String(cell), xs[j]! + 10, y + 16, 11.5, ink, i === 0))
        })
        const last = start + 23 * rows.length
        line(xs[0]!, last, xs[3]!, last)
        for (const x of xs) line(x, start, x, last)
      },
    }
  }
  function answer(q: Question): PaperBlock {
    const count = q.pairs?.length ?? 0
    return {
      height: count ? 55 : 32,
      draw(top) {
        text('Ответ', 0, top + (count ? 36 : 20), 11, muted, true)
        if (!count) {
          line(46, top + 21, 295, top + 21)
          return
        }
        for (let i = 0; i < count; i++) {
          const x = 52 + i * 33
          text(letters[i]!, x + 12, top + 16, 11, ink, true)
          ctx.strokeStyle = muted
          ctx.lineWidth = 0.65
          ctx.strokeRect(x, top + 21, 33, 27)
        }
      },
    }
  }
  function section(i: number, q: Question, source: string): PaperBlock {
    const sample = q.original ? undefined : sampleById.get(q.id)
    const ref = sample ? sample.exam + ' № ' + sample.position : ''
    return {
      height: 31,
      draw(top) {
        const label = String(i + 1).padStart(2, '0')
        panel(0, top, 36, 22, 6, '#fae9db')
        ctx.textAlign = 'center'
        text(label, 18, top + 15.2, 12, accent, true, 30)
        ctx.textAlign = 'left'
        text(q.topic, 49, top + 15, 12.5, ink, true, source ? 237 : 348)
        if (source) text(source, 294, top + 15, 10.5, muted, false, 116)
        if (ref) text(ref, width - 83, top + 15, 10.5, muted)
      },
    }
  }
  function source(q: Question) {
    if (q.original) return undefined
    return q.passage ?? (q.visual === 'plan' ? 'plan' : undefined)
  }
  function content(q: Question) {
    if (keys) return paragraph(ctx, q.correct.join(', '), width)
    const blocks: PaperBlock[] = []
    if (q.original) {
      q.original.parts.forEach((_, i) => blocks.push(image('source-' + q.id + '-' + i)))
      blocks.push(...paragraph(ctx, q.original.attribution, width, { size: 10.5, color: muted }))
      if (!q.written) blocks.push(answer(q))
      return blocks
    }
    if (q.visual === 'audio')
      blocks.push(
        ...paragraph(ctx, 'Аудиозапись откройте в карточке задания на сайте.', width, {
          size: 11,
          bold: true,
          color: muted,
        }),
        gap(4),
      )
    blocks.push(...paragraph(ctx, q.stem, width))
    if (q.visual === 'table') blocks.push(table())
    else if (q.visual && q.visual !== 'plan' && q.visual !== 'audio') blocks.push(image(q.visual))
    for (const list of [q.themes, q.pairs, q.list ?? q.options]) {
      if (!list) continue
      blocks.push(gap(6))
      list.forEach((v, i) => {
        const label =
          list === q.themes ? '13.' + (i + 1) : list === q.pairs ? letters[i] + ')' : i + 1 + ')'
        const lines = paragraph(ctx, v, width, { indent: 35, size: 12 })
        const first = lines.shift()!
        blocks.push(
          {
            height: first.height,
            draw(top) {
              text(label, 5, top + 13, 11.5, muted, true)
              first.draw(top)
            },
          },
          ...lines,
        )
      })
    }
    if (q.sketch) blocks.push(image('sketch'))
    if (q.minWords)
      blocks.push(
        gap(5),
        ...paragraph(ctx, 'Объём работы — не менее ' + q.minWords + ' слов.', width, {
          size: 11.5,
          bold: true,
        }),
      )
    if (!q.written) blocks.push(answer(q))
    else
      blocks.push(
        gap(6),
        ...paragraph(
          ctx,
          q.written === 'Сочинение'
            ? 'Для сочинения отведены два листа в конце работы.'
            : 'Для ответа отведён отдельный лист в конце работы.',
          width,
          { size: 11, color: muted },
        ),
      )
    return blocks
  }
  function writing(i: number, q: Question, sourcePage: number) {
    const sheets = answerPages(q)
    for (let n = 1; n <= sheets; n++) {
      end()
      start('Лист ответа' + (sheets > 1 ? '   ' + n + ' из ' + sheets : ''))
      panel(0, 71, 42, 27, 7, '#fae9db')
      ctx.textAlign = 'center'
      text(String(i + 1).padStart(2, '0'), 21, 89, 14, accent, true, 34)
      ctx.textAlign = 'left'
      text(q.written!, 54, 90, 17, ink, true)
      ctx.textAlign = 'right'
      text('Условие на стр. ' + sourcePage, width, 89, 11, muted, false, 145)
      ctx.textAlign = 'left'
      if (q.written === 'Решение') {
        const unit = width / 35
        for (let x = 0; x <= 35; x++) line(x * unit, 113, x * unit, 113 + 47 * unit, '#d6d8dd')
        for (let j = 0; j <= 47; j++) line(0, 113 + j * unit, width, 113 + j * unit, '#d6d8dd')
      } else {
        for (let j = 0; j < 30; j++) line(0, 126 + j * 22.5, width, 126 + j * 22.5, '#c9cdd2')
      }
    }
  }
  const sources: number[] = []
  start()
  place(paragraph(ctx, title, width, { size: 20, bold: true }))
  if (!keys) {
    reserve(42)
    text('Имя', 0, y + 24, 11, muted)
    line(32, y + 26, 316, y + 26)
    text('Дата', 346, y + 24, 11, muted)
    line(381, y + 26, width, y + 26)
    y += 43
  } else y += 12

  let sourcePage = 0
  questions.forEach((q, i) => {
    const shared = keys ? undefined : source(q)
    const blocks = content(q)
    const keep = 31 + total(blocks)
    if (shared && (!i || shared !== source(questions[i - 1]!))) {
      let last = i
      while (last + 1 < questions.length && source(questions[last + 1]!) === shared) last++
      const range = String(i + 1) + (last > i ? '–' + (last + 1) : '')
      const title =
        (q.passage ? 'Текст' : 'План') + (last > i ? ' к заданиям ' : ' к заданию ') + range
      const preface: PaperBlock[] = [
        ...paragraph(ctx, title, width, { bold: true, color: accent, size: 12.5 }),
        gap(6),
      ]
      if (q.passage) {
        const story = q.passage.map((s, k) => '(' + (k + 1) + ') ' + s).join(' ')
        preface.push(...paragraph(ctx, story, width, { size: 12.5, serif: true }))
      } else preface.push(image('plan'))
      preface.push(gap(13))
      reserve(total(preface) + Math.min(keep, 200))
      sourcePage = pages.length + 1
      place(preface)
    }
    reserve(keep)
    const reference =
      shared && sourcePage !== pages.length + 1
        ? (q.passage ? 'Текст' : 'План') + ' на стр. ' + sourcePage
        : ''
    sources[i] = pages.length + 1
    place([section(i, q, reference), ...blocks])
    y += keys ? 12 : 17
  })
  if (!keys)
    questions.forEach((q, i) => {
      if (q.written) writing(i, q, sources[i]!)
    })
  end()
  return pdf(pages)
}

export async function downloadSheet(title: string, questions: Question[], keys = false) {
  if (
    questions.some(
      (q) =>
        !q ||
        (q.original &&
          (!sourceReady(q.original, 'print') || (keys && !sourceReady(q.original, 'keys')))),
    )
  )
    throw new Error('Печать недоступна.')
  const url = URL.createObjectURL(
    worksheet(title, questions, keys, keys ? new Map() : await paperFigures(questions)),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = title + (keys ? ' — ключи' : '') + '.pdf'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
}
