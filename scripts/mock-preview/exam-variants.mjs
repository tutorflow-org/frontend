// Local preview only. Reuse the design book's typed exercise data and figures.
// Never send pre-rendered question HTML or the solutions to the public catalog.
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport } from 'vite'

const {
  module: { variants },
} = await runnerImport('./src/designbook/demo/variants.ts', { configFile: false })
const {
  module: { Plot, tariffs },
} = await runnerImport('./src/designbook/demo/TaskMaterial.tsx', {
  configFile: false,
  resolve: { alias: [{ find: /\.css$/, replacement: '.css?raw' }] },
})
const audio = await readFile(
  new URL('../../src/designbook/assets/oge-listening.wav', import.meta.url),
  'base64',
)

function media(type) {
  if (!type) return
  if (type === 'audio') return [{ kind: 'audio', value: 'data:audio/wav;base64,' + audio }]
  if (type === 'table')
    return [
      {
        kind: 'table',
        value: JSON.stringify([
          ['Тариф', 'Взнос, ₽', 'Час, ₽'],
          ...tariffs.map((row) => row.map(String)),
        ]),
      },
    ]
  // The trusted local Plot component renders a standalone image for screen and print.
  const svg = renderToStaticMarkup(createElement(Plot, { type }))
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    .replace(
      '</svg>',
      `<style>
      svg{background:white;fill:none;stroke:#211e1a;stroke-width:1.9;stroke-linejoin:round;stroke-linecap:round;--surface:white}
      text{stroke:none;fill:#211e1a;text-anchor:middle;font:italic 18px serif}
      .qa-accent{stroke:#923212;stroke-width:2.7}.qa-shade{fill:#f4f3f1}.qa-dot{stroke:none;fill:#903716}
    </style></svg>`,
    )
  return [
    { kind: 'image', value: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') },
  ]
}

function mode(q) {
  if (q.written) return 'free'
  if (q.pairs) return 'pairs'
  if (q.list) return q.unordered ? 'multi' : 'single'
  if (q.digits) return 'seq'
  if (q.unordered) return 'digits'
  return q.subject === 'Русский язык' ? 'word' : 'number'
}

function variant(paperId, revision, minutes, groups = [], level = '') {
  const { exam, subject, tasks } = variants.find((p) => p.id === paperId)
  const russian = revision === 'ru-2027'
  const spec = {
    revision,
    exam,
    minutes,
    groups,
    year: russian ? 2027 : 0,
    specs_url: russian
      ? 'https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/ru_11_2027.zip'
      : '',
    subject: level ? 'Математика · ' + level : subject,
    written: tasks.filter((q) => q.written).map((q) => q.position),
    maxima: tasks.map((q) => {
      if (russian) return q.position === 27 ? 22 : [8, 22].includes(q.position) ? 2 : 1
      if (!q.written || revision === 'oge-ru') return 1
      if (revision === 'math-profile') return [2, 3, 2, 2, 3, 4, 4][q.position - 13]
      return 2
    }),
  }
  // Factor the common plan description out of #1 so a partial selection
  // (e.g. #3 alone) still carries the original context.
  const split = revision === 'oge-math' ? tasks[0].stem.indexOf('Укажите номера') : -1
  const plan = split > 0 ? tasks[0].stem.slice(0, split).trim() : null
  const items = tasks.map((q) => ({
    template: revision,
    code: 'ДЕМО-' + (russian ? q.position + 'А' : q.id),
    position: q.position,
    content: plan && q.position === 1 ? q.stem.slice(split) : q.stem,
    passage:
      plan && q.position <= 5
        ? plan
        : (q.passage?.map((t, i) => '(' + (i + 1) + ') ' + t).join(' ') ?? null),
    source: '',
    revision: 'demo',
    print_allowed: true,
    mode: mode(q),
    list: q.list,
    pairs: q.pairs,
    themes: q.themes,
    media: media(q.visual),
    // The tutor grades the whole Russian EGE paper in this preview.
    keys: russian || q.written ? [] : q.correct,
  }))
  if (russian) {
    items.push(
      {
        ...items[0],
        code: 'ДЕМО-1Б',
        content:
          'Вставьте на место пропуска в третьем предложении одно из слов «однако», «поэтому», «или».',
      },
      {
        ...items[3],
        code: 'ДЕМО-4Б',
        mode: 'word',
        list: undefined,
        content: 'Выпишите слово с неверным ударением. БАнты, шАрфы, дОговор, звонИт.',
      },
    )
  }
  return { spec, items }
}

const papers = [
  variant(-54, 'ru-2027', 210, [
    [1, 2, 3],
    [23, 24, 25, 26, 27],
  ]),
  variant(-51, 'math-profile', 235, [], 'Профиль'),
  variant(-52, 'math-basic', 180, [], 'База'),
  variant(-53, 'oge-math', 235, [[1, 2, 3, 4, 5]]),
  variant(-55, 'oge-ru', 235, [
    [2, 3],
    [10, 11, 12, 13],
  ]),
]
export const variantTemplates = papers.map((p) => p.spec)
export function variantQuestions() {
  const checked_on = new Date().toISOString().slice(0, 10)
  return papers.flatMap((p) => p.items.map((q) => ({ ...q, id: id(), checked_on })))
}
