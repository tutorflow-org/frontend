import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { WorkText } from '../src/features/homework/WorkSummary'

async function condition(value: string) {
  const stream = await renderToReadableStream(<WorkText value={value} label="Условие" />)
  await stream.allReady
  return new Response(stream).text()
}

it('длинное условие даже без переносов видно целиком и можно свернуть', () => {
  const value = 'а'.repeat(20_000)
  const html = renderToStaticMarkup(<WorkText value={value} label="Условие" />)
  expect(html).toMatch(/<details[^>]* open[^>]*><summary>Условие/)
  expect(html).toContain('Свернуть')
  expect(html).toContain('Развернуть')
  expect(html).toContain(value)
})

it('набирает только явные формулы и сохраняет суммы и абзацы рядом с ними', async () => {
  const html = await condition(
    'Цены $10 и $20.\n2 < 3. $x^2$ и \\(x+2\\). $$\\frac{1}{2}$$ \\[y=1\\]',
  )
  expect(html).toContain('Цены $10 и $20.\n2 &lt; 3.')
  expect(html.match(/<math\b/g)).toHaveLength(4)
  expect(html.match(/class="katex-display"/g)).toHaveLength(2)
})

it('не вставляет исходный HTML, внешние изображения и опасные ссылки из TeX', async () => {
  const html = await condition(
    '<script>x</script> <img src="a"> $\\href{javascript:alert(1)}{текст}$ $\\htmlClass{injected}{x}$',
  )
  expect(html).toContain('&lt;script&gt;')
  expect(html).not.toMatch(/<(script|img|a)\b|href="javascript:|class="injected"/)
})
