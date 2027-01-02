import { decodeSource, sourceReady, type SourceMaterial } from './sourceMaterial'
import { useState } from 'react'
import { BookOpen, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react'
import { DialogPanel } from '../../ui/fenloop/Controls'
import { GraphPad } from './GraphPad'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import type { Question } from '../study'
import listening from '../assets/oge-listening.wav'

const letters = 'АБВГДЕ'
export function TaskList({ q, preview = false }: { q: Question; preview?: boolean }) {
  return (
    <>
      {q.pairs && !(preview && q.visual === 'plots') && (
        <ul className="qa-lines">
          {q.pairs.map((v, i) => (
            <li key={v}>
              <b>{letters[i]}</b>
              {v}
            </li>
          ))}
        </ul>
      )}
      {q.list && (
        <ol className="qa-lines">
          {q.list.map((v, i) => (
            <li key={v}>
              <b>{i + 1}</b>
              {v}
            </li>
          ))}
        </ol>
      )}
      {!preview && q.themes && (
        <ul className="qa-lines">
          {q.themes.map((v, i) => (
            <li key={v}>
              <b>13.{i + 1}</b>
              {v}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export const tariffs = [
  ['Старт', 0, 100],
  ['Прогулка', 20, 80],
  ['Спорт', 140, 60],
] as const
export function Plot({ type }: { type: Question['visual'] }) {
  if (type === 'audio')
    return (
      <div className="qa-audio">
        <strong>Текст для изложения</strong>
        <audio aria-label="Текст для изложения" controls preload="metadata" src={listening} />
        <small>Учебная запись с синтезированной речью</small>
      </div>
    )
  if (type === 'table')
    return (
      <table className="qa-table">
        <thead>
          <tr>
            <th>Тариф</th>
            <th>Взнос, ₽</th>
            <th>Час, ₽</th>
          </tr>
        </thead>
        <tbody>
          {tariffs.map((row) => (
            <tr key={row[0]}>
              {row.map((v) => (
                <td key={v}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    )
  if (!type) return null
  const descriptions = {
    triangle: 'Прямой угол при С. Катеты AC = 12 и BC = 5.',
    cube: 'Куб ABCD с верхней гранью A₁B₁C₁D₁',
    axis: 'Точка между минус единицей и нулём.',
    linearFunction: 'Прямая через точки (−2, 0) и (2, 2).',
    line: 'Прямая через точки (0, −2) и (2, 0).',
    plan: 'Сетка 6 на 4. Слева области 3 и 1 размером 2 на 2, справа 2 и 4 размером 4 на 2.',
    bars: 'Посетители по дням с понедельника по пятницу — 20, 30, 40, 20, 50.',
    plots:
      'На первом рисунке прямая идёт вверх, на втором вниз. Обе проходят через начало координат под углом 45 градусов к осям. На третьем парабола с вершиной в начале координат и ветвями вверх.',
  }
  return (
    <svg
      className="qa-plot"
      viewBox={type === 'axis' ? '0 55 360 95' : '0 0 360 220'}
      role="img"
      aria-label={descriptions[type]}
    >
      {type === 'triangle' && (
        <>
          <path d="M43 57V172H319Z" className="qa-shade" />
          <path d="M43 156h16v16" className="qa-accent" />
          <text x="43" y="46">
            B
          </text>
          <text x="327" y="191">
            A
          </text>
          <text x="34" y="192">
            C
          </text>
          <text x="25" y="118">
            5
          </text>
          <text x="181" y="196">
            12
          </text>
        </>
      )}
      {type === 'cube' && (
        <>
          <path d="M88 72l68 -45h118l-68 45Z" className="qa-shade" />
          <path d="M88 72v118h118V72M206 190l68 -45V27" />
          <path d="M88 190l68 -45V27m0 118h118" strokeDasharray="5 5" />
          <text x="76" y="208">
            A
          </text>
          <text x="214" y="208">
            B
          </text>
          <text x="289" y="151">
            C
          </text>
          <text x="147" y="136">
            D
          </text>
          <text x="72" y="71">
            A₁
          </text>
          <text x="221" y="81">
            B₁
          </text>
          <text x="287" y="25">
            C₁
          </text>
          <text x="144" y="22">
            D₁
          </text>
        </>
      )}
      {type === 'axis' && (
        <>
          <path d="M18 98H342l-9 -5m9 5 -9 5" />
          {[-2, -1, 0, 1, 2].map((n) => (
            <g key={n} transform={'translate(' + (180 + 69 * n) + ' 98)'}>
              <path d="M0 -5v10" />
              <text y="26">{n}</text>
            </g>
          ))}
          <circle cx="152.4" cy="98" r="5" className="qa-dot" />
          <text x="152" y="83">
            M
          </text>
        </>
      )}
      {type === 'plan' && (
        <>
          <path d="M54 26h252v168H54Z" className="qa-shade" />
          <path
            d="M96 26v168m84 0V26m42 0v168m42 0V26M54 68h252M54 152h252"
            strokeOpacity=".35"
            strokeWidth="1"
          />
          <path d="M54 110h252M138 26v168" />
          {[
            [3, 96, 68],
            [2, 222, 68],
            [1, 96, 152],
            [4, 222, 152],
          ].map(([n, x, y]) => (
            <g key={n}>
              <circle cx={x} cy={y} r="15" fill="var(--surface)" stroke="none" />
              <text x={x} y={y! + 6}>
                {n}
              </text>
            </g>
          ))}
        </>
      )}
      {(type === 'line' || type === 'linearFunction') && (
        <>
          {Array.from({ length: 11 }, (_, i) => (
            <path
              key={i}
              d={'M' + (54 + 24 * i) + ' 14v192' + (i < 9 ? ' M54 ' + (14 + i * 24) + 'h240' : '')}
              strokeOpacity=".23"
              strokeWidth="1"
            />
          ))}
          <path d="M54 110h255l-8 -4m8 4 -8 4M150 206V5l-4 8m4 -8 4 8" />
          {type === 'line' ? (
            <>
              <path d="M102 206L294 14" className="qa-accent" />
              <circle cx="198" cy="110" r="4" className="qa-dot" />
              <circle cx="150" cy="158" r="4" className="qa-dot" />
            </>
          ) : (
            <>
              <path d="M54 134L294 14" className="qa-accent" />
              <circle cx="102" cy="110" r="4" className="qa-dot" />
              <circle cx="198" cy="62" r="4" className="qa-dot" />
            </>
          )}
          <path d="M174 106v8M146 86h8" strokeWidth="1.5" />
          <text x="325" y="117">
            x
          </text>
          <text x="134" y="17">
            y
          </text>
          <text x="137" y="129">
            0
          </text>
          <text x="170" y="127">
            1
          </text>
          <text x="136" y={type === 'line' ? 91 : 84}>
            1
          </text>
        </>
      )}
      {type === 'bars' && (
        <>
          <path d="M44 30H324" opacity=".3" strokeWidth="1" />
          <text x="26" y="35">
            50
          </text>
          <path d="M44 24V180H324" strokeWidth="1.5" />
        </>
      )}
      {type === 'bars' &&
        [20, 30, 40, 20, 50].map((n, i) => (
          <g key={i}>
            <path d={'M44 ' + (180 - 30 * i) + 'h280'} strokeWidth="1" opacity=".3" />
            <text x="26" y={185 - 30 * i}>
              {10 * i}
            </text>
            <rect
              x={59 + 56 * i}
              y={180 - 3 * n}
              height={3 * n}
              width="30"
              rx="3"
              className="qa-dot"
            />
            <text x={74 + 56 * i} y="204">
              {['Пн', 'Вт', 'Ср', 'Чт', 'Пт'][i]}
            </text>
          </g>
        ))}
      {type === 'plots' &&
        ['M-42 42L42 -42', 'M-42 -42L42 42', 'M-36 -48Q0 48 36 -48'].map((d, i) => (
          <g transform={'translate(' + (60 + i * 120) + ' 105)'} key={d}>
            <path d="M-50 0H50l-6 -3m6 3 -6 3M0 50v-100l-3 6m3 -6 3 6" strokeWidth="1.25" />
            <path d={d} className="qa-accent" />
            <text x="45" y="18">
              x
            </text>
            <text x="-11" y="-49">
              y
            </text>
            <text y="78">{letters[i]}</text>
          </g>
        ))}
    </svg>
  )
}

function Figure({ type }: { type: Question['visual'] }) {
  const [scale, zoom] = useState(0)
  // The dialog portal mounts after the first render. Centre the SVG when its viewport mounts.
  function center(element: HTMLDivElement | null) {
    if (!element) return
    element.scrollLeft = (element.scrollWidth - element.clientWidth) / 2
    element.scrollTop = (element.scrollHeight - element.clientHeight) / 2
  }
  if (!type || type === 'table' || type === 'audio') return <Plot type={type} />
  return (
    <div className="qa-picture">
      <button
        className="qa-expand"
        aria-label="Увеличить рисунок"
        onClick={() => zoom(window.matchMedia('(max-width: 720px)').matches ? 1.5 : 1)}
        type="button"
      >
        <Plot type={type} />
        <span>
          <Maximize2 size={17} />
        </span>
      </button>
      {scale > 0 && (
        <DialogPanel title="Рисунок к заданию" onClose={() => zoom(0)}>
          <div className="qa-magnify">
            <div className="qa-scale">
              <button
                className="qa-download"
                aria-label="Уменьшить"
                onClick={() => zoom(scale - 0.5)}
                disabled={scale === 1}
              >
                <ZoomOut size={20} />
              </button>
              <button onClick={() => zoom(1)} aria-label="Исходный размер">
                {scale * 100}%
              </button>
              <button
                className="qa-download"
                aria-label="Увеличить"
                onClick={() => zoom(scale + 0.5)}
                disabled={scale === 3}
              >
                <ZoomIn size={20} />
              </button>
            </div>
            <div className="qa-scroll" ref={center} tabIndex={0}>
              <div style={{ width: scale * 100 + '%' }}>
                <Plot type={type} />
              </div>
            </div>
          </div>
        </DialogPanel>
      )}
    </div>
  )
}

function Original({ material }: { material: SourceMaterial }) {
  const [failed, fail] = useState(false)
  const [expanded, show] = useState(false)
  if (failed || !sourceReady(material, 'view'))
    return (
      <p role="alert">Оригинал недоступен. Проверьте комплектность материалов и условия показа.</p>
    )
  const images = material.parts.map((part, i) => (
    <img key={i} src={part.image} alt={part.alt} onError={() => fail(true)} />
  ))
  return (
    <div className="qa-original">
      <button
        className="qa-source-images"
        type="button"
        onClick={() => show(true)}
        aria-label="Увеличить оригинал"
      >
        {images}
      </button>
      <small>{material.attribution}</small>
      {expanded && (
        <DialogPanel title="Оригинал задания" onClose={() => show(false)}>
          <div className="qa-source-zoom">{images}</div>
        </DialogPanel>
      )}
    </div>
  )
}

function Passage({ lines, title }: { lines: string[]; title?: string }) {
  const [expanded, show] = useState(false)
  const text = lines.map((line, i) => (
    <span key={i}>
      {' '}
      <sup>({i + 1})</sup>
      {line}
    </span>
  ))
  return (
    <div className="qa-source">
      <h4>
        <BookOpen size={18} />
        {title || 'Прочитайте текст'}
        {title && (
          <button type="button" aria-label="Развернуть текст" onClick={() => show(true)}>
            <Maximize2 size={17} />
          </button>
        )}
      </h4>
      {text}
      {expanded && title && (
        <DialogPanel title={title} onClose={() => show(false)}>
          <div className="qa-source qa-magnify-text">{text}</div>
        </DialogPanel>
      )}
    </div>
  )
}

export function TaskMaterial({
  q,
  compact = false,
  textTitle,
}: {
  q: Question
  compact?: boolean
  textTitle?: string
}) {
  if (q.original) return <Original key={q.original.id + q.original.version} material={q.original} />
  if (!q.passage && !q.visual) return null
  const source = (
    <>
      {q.passage && <Passage lines={q.passage} title={textTitle} />}
      {q.visual && <Figure type={q.visual} />}
    </>
  )
  return compact ? (
    <details className="qa-fold">
      <summary>
        {q.passage
          ? 'Исходный текст'
          : q.visual === 'audio'
            ? 'Аудиозапись'
            : q.visual === 'table'
              ? 'Таблица'
              : 'Рисунок'}
      </summary>
      {source}
    </details>
  ) : (
    source
  )
}

// Print the same geometry as the interactive card, independent of the current theme.
export async function paperFigures(questions: Question[]) {
  const figures = new Map<string, HTMLImageElement>()
  const requested = new Set<NonNullable<Question['visual']> | 'sketch'>()
  for (const q of questions) {
    if (q.original) {
      const parts = await decodeSource(q.original, 'print')
      parts.forEach((image, i) => figures.set('source-' + q.id + '-' + i, image))
      continue
    }
    if (q.sketch) requested.add('sketch')
    if (q.visual && q.visual !== 'table' && q.visual !== 'audio') requested.add(q.visual)
  }
  for (const type of requested) {
    const mount = document.createElement('div')
    const root = createRoot(mount)
    flushSync(() => root.render(type === 'sketch' ? <GraphPad paths={[]} /> : <Plot type={type} />))
    const svg = mount.querySelector('svg')!
    svg.setAttribute('width', '1080')
    svg.setAttribute('height', type === 'axis' ? '285' : type === 'sketch' ? '720' : '660')
    const style = document.createElementNS(svg.namespaceURI, 'style')
    style.textContent =
      type === 'sketch'
        ? 'svg{--line:#c8c8c8;--ink:#221e1b;--hot:#221e1b;}text{font-family:serif}'
        : 'svg{fill:none;stroke:#211e1a;stroke-width:1.9;stroke-linejoin:round;stroke-linecap:round;--surface:white}text{stroke:none;fill:#211e1a;text-anchor:middle;font:italic 18px serif}.qa-accent{stroke:#923212;stroke-width:2.7}.qa-shade{fill:#f4f3f1}.qa-dot{stroke:none;fill:#903716}'
    svg.append(style)
    const data = new XMLSerializer().serializeToString(svg)
    root.unmount()
    const image = new Image()
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data)
    await image.decode()
    figures.set(type, image)
  }
  return figures
}
