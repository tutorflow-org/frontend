import katex from 'katex'

// Layout in A4 points. Keep the baseline of a formula on the same line as the sentence.
type Box = { width: number; above: number; below: number; paint: (x: number, y: number) => void }
export type PaperBlock = { height: number; draw: (top: number) => void }
type TextStyle = { size?: number; bold?: boolean; color?: string; serif?: boolean; indent?: number }

function join(parts: Box[]): Box {
  return {
    width: parts.reduce((sum, p) => sum + p.width, 0),
    above: Math.max(0, ...parts.map((p) => p.above)),
    below: Math.max(0, ...parts.map((p) => p.below)),
    paint(x, y) {
      for (const p of parts) {
        p.paint(x, y)
        x += p.width
      }
    },
  }
}

export function printText(source: string) {
  return source
    .replaceAll('$', '')
    .replaceAll('{,}', ',')
    .replaceAll('\\%', '%')
    .replace(/\\frac{(\d+)}{(\d+)}/g, '$1/$2')
    .replace(/\\sqrt{([^}]+)}/g, '√($1)')
    .replaceAll('\\cdot', '×')
    .replaceAll('\\log_3', 'log₃')
    .replaceAll('\\log_2', 'log₂')
    .replaceAll('\\leq', '≤')
    .replaceAll('\\pi', 'π')
    .replaceAll('\\sin', 'sin')
    .replaceAll('\\vec ', '→')
    .replace(/\^{([^}]+)}/g, '^($1)')
    .replace(/\^(\d)/g, (_, n: string) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(n)]!)
}

export function paragraph(
  ctx: CanvasRenderingContext2D,
  value: string,
  measure: number,
  style: TextStyle = {},
): PaperBlock[] {
  const { size = 12.4, color = '#262421', bold = false, serif = false, indent = 0 } = style
  const body =
    (bold ? 'bold ' : '') + size + 'px ' + (serif ? 'Georgia, serif' : 'Arial, sans-serif')
  function glyph(text: string, font = body, em = size, pad = 0): Box {
    ctx.font = font
    const metrics = ctx.measureText(text)
    return {
      width: metrics.width + 2 * pad,
      above: Math.max(em * 0.77, metrics.actualBoundingBoxAscent),
      below: Math.max(em * 0.22, metrics.actualBoundingBoxDescent),
      paint(x, y) {
        ctx.font = font
        ctx.fillStyle = color
        ctx.fillText(text, x + pad, y)
      },
    }
  }
  function rule(...line: [number, number][]) {
    ctx.beginPath()
    for (const [x, y] of line) ctx.lineTo(x, y)
    ctx.lineWidth = 0.85
    ctx.strokeStyle = color
    ctx.stroke()
  }
  // KaTeX parses the same TeX as RichText. Only the MathML subtree is drawn, never the source annotation.
  function math(node: Element, em: number): Box {
    const tag = node.localName
    const [first, second] = node.children
    const text = node.textContent ?? ''
    if (tag === 'mfrac' && first && second) {
      const a = math(first, em * 0.82),
        b = math(second, em * 0.82)
      const width = Math.max(a.width, b.width) + 5
      const mid = 0.26 * em
      return {
        width,
        above: a.above + a.below + 2 + mid,
        below: b.above + b.below + 2 - mid,
        paint(x, y) {
          rule([x + 1, y - mid], [x + width - 1, y - mid])
          a.paint(x + (width - a.width) / 2, y - mid - 2 - a.below)
          b.paint(x + (width - b.width) / 2, y - mid + 2 + b.above)
        },
      }
    }
    if ((tag === 'msup' || tag === 'msub') && first && second) {
      const a = math(first, em),
        b = math(second, em * 0.72)
      const dy = tag === 'msup' ? -em * 0.47 : em * 0.24
      return {
        width: a.width + b.width + 1,
        above: Math.max(a.above, b.above - dy),
        below: Math.max(a.below, b.below + dy),
        paint(x, y) {
          a.paint(x, y)
          b.paint(x + a.width + 1, y + dy)
        },
      }
    }
    if (tag === 'mover' && first) {
      const a = math(first, em)
      const w = Math.max(a.width, em * 0.7)
      return {
        width: w,
        above: a.above + 4,
        below: a.below,
        paint(x, y) {
          a.paint(x + (w - a.width) / 2, y)
          const t = y - a.above - 1
          rule([x, t], [x + w, t], [x + w - 3, t - 2])
          rule([x + w, t], [x + w - 3, t + 2])
        },
      }
    }
    if (tag === 'msqrt') {
      const a = join(Array.from(node.children, (e) => math(e, em)))
      const offset = em * 0.77
      return {
        width: offset + a.width + 1,
        above: a.above + 2,
        below: a.below,
        paint(x, y) {
          const t = y - a.above - 1.6
          rule(
            [x, y - 4],
            [x + 2.7, y - 5.3],
            [x + 5, y + 0.65],
            [x + offset - 1, t],
            [x + offset + a.width + 1, t],
          )
          a.paint(x + offset, y)
        },
      }
    }
    if (node.children.length) return join(Array.from(node.children, (e) => math(e, em)))
    const italic = tag === 'mi' && text.length === 1
    const pad = tag === 'mo' && /^[=+−><≤≥⋅±]$/.test(text) ? em * 0.13 : 0
    return glyph(
      text === '\u2061'
        ? node.parentElement?.parentElement?.localName === 'msub'
          ? ''
          : '\u2009'
        : text,
      (italic ? 'italic ' : '') + em + 'px "Times New Roman",serif',
      em,
      pad,
    )
  }
  function formula(expr: string) {
    try {
      const markup = katex.renderToString(expr, {
        output: 'mathml',
        trust: false,
        maxExpand: 200,
        maxSize: 20,
      })
      const tree = new DOMParser().parseFromString(markup, 'application/xml')
      const root = tree.querySelector('semantics')?.firstElementChild
      if (root) return math(root, size * 1.14)
    } catch {
      /* Keep the exercise readable if a future example has incomplete markup. */
    }
    return glyph(printText(expr))
  }
  const space = glyph(' ')
  const lines: PaperBlock[] = []
  const maxWidth = measure - indent
  for (const part of value.split(/\n+/)) {
    let row: Box[] = []
    let used = 0
    function flush() {
      if (!row.length) return
      const line = join(row)
      const leading = size * 0.47
      lines.push({
        height: line.above + line.below + leading,
        draw(top) {
          line.paint(indent, top + line.above + leading / 2)
        },
      })
      row = []
      used = 0
    }
    const words: Box[][] = [[]]
    for (const token of part.match(/\$[^$]+\$|[^$\s]+|\s+|\$/gu) ?? []) {
      if (/^\s/.test(token)) {
        words.push([])
        continue
      }
      const box =
        token.startsWith('$') && token.length > 1 ? formula(token.slice(1, -1)) : glyph(token)
      if (box.width > maxWidth) {
        if (token.startsWith('$')) {
          const ratio = maxWidth / box.width
          words.at(-1)!.push({
            width: maxWidth,
            above: box.above * ratio,
            below: box.below * ratio,
            paint(x, y) {
              ctx.save()
              ctx.translate(x, y)
              ctx.scale(ratio, ratio)
              box.paint(0, 0)
              ctx.restore()
            },
          })
        } else {
          for (const c of token) {
            const next = glyph(c)
            if (join(words.at(-1)!).width + next.width > maxWidth) words.push([])
            words.at(-1)!.push(next)
          }
        }
      } else words.at(-1)!.push(box)
    }
    for (const word of words) {
      if (!word.length) continue
      const box = join(word)
      if (used + space.width + box.width > maxWidth) flush()
      if (row.length) {
        row.push(space)
        used += space.width
      }
      row.push(box)
      used += box.width
    }
    flush()
  }
  return lines
}
