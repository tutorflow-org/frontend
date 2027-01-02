import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer } from 'lucide-react'
import { Action } from '../../ui/fenloop/Controls'
import { ExamMaterial } from './ExamMaterial'
import type { Card, Entry } from './model'
import './exam-print.css'

type Original = NonNullable<Card['origin']>

function Header({ title }: { title: string }) {
  return (
    <div className="ep-heading">
      <strong>
        <img src="/fenloop/fenloop.svg" alt="" />
        Fenloop
      </strong>
      <span>{title}</span>
    </div>
  )
}

function Sheet({ origin, title }: { origin: Original; title: string }) {
  const { template, position, themes } = origin
  const essay =
    (template === 'ru-2027' && position === 27) || (template === 'oge-ru' && position === 13)
  const prose = essay || template === 'oge-ru' || template === 'ru-2027'
  const graph = template === 'oge-math' && position === 22
  const step = prose ? 8 : 5
  const height = prose ? 224 : 225
  const lines = Array.from({ length: height / step + 1 }, (_, i) => 'M0 ' + i * step + 'h175').join(
    '',
  )
  const grid = prose ? '' : Array.from({ length: 36 }, (_, i) => 'M' + i * 5 + ' 0v225').join('')
  return Array.from({ length: essay ? 2 : 1 }, (_, i) => (
    <section className="ep-sheet" key={i}>
      <Header title={title} />
      <div className="ep-caption">
        <b className="fl-exam-marker">№ {position}</b>
        <strong>
          {essay ? 'Сочинение · лист ' + (i + 1) + ' из 2' : prose ? 'Сжатое изложение' : 'Решение'}
        </strong>
        {!!themes?.length && <span>Тема ______</span>}
      </div>
      <svg viewBox={'0 0 175 ' + height}>
        <path stroke={prose ? '#b8b4ac' : '#cdcac6'} strokeWidth=".17" d={grid + lines} />
        {graph && (
          <g transform="translate(85 80)">
            <path
              stroke="#4b453f"
              strokeWidth=".34"
              fill="none"
              d="M-65 0H66l-2 -1m2 1 -2 1M0 30V-64l-1 2m1 -2 1 2M0 -10h1m9 10v1"
            />
            <g fill="#29241f" fontSize="3.9">
              <text x="-4" y="5">
                0
              </text>
              <text x="9" y="5">
                1
              </text>
              <text x="-4" y="-9">
                1
              </text>
              <text x="65" y="5">
                x
              </text>
              <text x="3" y="-63">
                y
              </text>
            </g>
          </g>
        )}
      </svg>
    </section>
  ))
}

// Only collapse a repeated source when both the text and the illustration match.
function printedOrigin(origin: Original, previous?: Card['origin']): Original {
  if (
    !origin.passage ||
    origin.passage !== previous?.passage ||
    /^[a-f0-9]{64}$/i.test(origin.passage)
  )
    return origin
  const sameImage =
    origin.media?.length === 1 &&
    previous.media?.length === 1 &&
    origin.media[0]?.kind === 'image' &&
    origin.media[0].value === previous.media[0]?.value
  return { ...origin, passage: null, media: sameImage ? [] : origin.media }
}

type State = 'ready' | 'printing' | 'failed'
function Paper({ entry, onDone }: { entry: Entry; onDone: (state: State) => void }) {
  const paper = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = paper.current!
    const finish = () => onDone('ready')
    let cancelled = false
    async function prepare() {
      try {
        await Promise.all([...node.querySelectorAll('img')].map((img) => img.decode()))
        await document.fonts.ready
        if (cancelled) return
        if (node.querySelector('[role="alert"],.katex-error')) return onDone('failed')
        window.addEventListener('afterprint', finish, { once: true })
        window.print()
      } catch {
        if (!cancelled) onDone('failed')
      }
    }
    void prepare()
    return () => {
      cancelled = true
      window.removeEventListener('afterprint', finish)
    }
  }, [onDone])
  return createPortal(
    <div ref={paper} className="fl-theme ep-paper" aria-hidden="true">
      <Header title={entry.title} />
      <div className="ep-identity">
        Имя и фамилия <span /> Дата <span />
      </div>
      {entry.cards.map((q, i) => {
        const origin = printedOrigin(q.origin!, entry.cards[i - 1]?.origin)
        return (
          <article className="ep-question" key={i}>
            <b className="fl-exam-marker">№ {origin.position}</b>
            <ExamMaterial origin={origin} content={q.blocks[0]!.value} print />
            <div className="ep-answer">
              {q.kind === 'free' ? (
                'Ответ запишите на отдельном бланке в конце варианта.'
              ) : (
                <>
                  Ответ{' '}
                  {origin.pairs?.length ? (
                    origin.pairs.map((_, j) => <span key={j}>{'АБВГДЕЖЗИ'[j]}</span>)
                  ) : (
                    <i />
                  )}
                </>
              )}
            </div>
          </article>
        )
      })}
      {entry.cards.map(
        (q, i) => q.kind === 'free' && <Sheet key={i} title={entry.title} origin={q.origin!} />,
      )}
    </div>,
    document.body,
  )
}

export function ExamPrint({ entry }: { entry: Entry }) {
  const [state, setState] = useState<State>('ready')
  if (!entry.exam_revision || entry.kind !== 'test') return null
  const allowed =
    entry.ready &&
    entry.cards.length > 0 &&
    entry.cards.every(
      (q) =>
        q.origin?.print_allowed === true &&
        q.origin.position &&
        q.blocks.length === 1 &&
        q.blocks[0]?.kind === 'text',
    )
  return (
    <>
      <span hidden className="ep-guard" />
      {allowed && (
        <Action variant="outline" busy={state === 'printing'} onClick={() => setState('printing')}>
          <Printer /> Печать / PDF
        </Action>
      )}
      {state === 'failed' && (
        <span role="alert" className="at-error">
          Не удалось подготовить вариант к печати. Проверьте материалы и попробуйте ещё раз.
        </span>
      )}
      {allowed && state === 'printing' && (
        <Paper key={entry.version_id} entry={entry} onDone={setState} />
      )}
    </>
  )
}
