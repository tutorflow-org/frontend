import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { sourceReady, type SourceMaterial } from '../src/designbook/demo/sourceMaterial'
import { TaskMaterial } from '../src/designbook/demo/TaskMaterial'
import { downloadSheet } from '../src/designbook/demo/worksheet'
import type { Question } from '../src/designbook/study'

// A transparent test pixel. This fixture is not part of the student's question bank.
const image =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const original: SourceMaterial = {
  id: 'fixture',
  version: '1',
  attribution: 'Тестовый материал',
  allowed: ['view', 'assign'],
  expectedParts: 2,
  parts: [
    { image, alt: 'Первый фрагмент' },
    { image, alt: 'Второй фрагмент' },
  ],
}
const question: Question = {
  id: 0,
  topic: 'Тест',
  stem: '',
  correct: [],
  visual: 'triangle',
  original,
}
describe('Отображение материалов из источника', () => {
  it('Берёт только исходные изображения в переданном порядке', () => {
    const html = renderToStaticMarkup(<TaskMaterial q={question} />)
    expect(html.indexOf('Первый фрагмент')).toBeGreaterThan(-1)
    expect(html.indexOf('Второй фрагмент')).toBeGreaterThan(html.indexOf('Первый фрагмент'))
    expect(html).not.toContain('qa-plot')
    expect(html).toContain(original.attribution)
  })
  it('Не подменяет неполный оригинал рисунком и не открывает выдачу', () => {
    const missing = { ...original, parts: original.parts.slice(1) }
    expect(sourceReady(missing, 'assign')).toBe(false)
    const html = renderToStaticMarkup(<TaskMaterial q={{ ...question, original: missing }} />)
    expect(html).toContain('Оригинал недоступен')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('qa-plot')
  })
  it('Проверяет разрешения на печать и ключи по отдельности', async () => {
    expect(sourceReady(original, 'assign')).toBe(true)
    await expect(downloadSheet('Тест', [question])).rejects.toThrow('Печать недоступна')
    await expect(
      downloadSheet(
        'Тест',
        [{ ...question, original: { ...original, allowed: ['view', 'print'] } }],
        true,
      ),
    ).rejects.toThrow('Печать недоступна')
  })
})
