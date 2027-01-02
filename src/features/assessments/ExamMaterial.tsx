import { useState, type ReactNode } from 'react'
import { Maximize2 } from 'lucide-react'
import type { Models } from '../../api/client'
import RichText from '../../ui/fenloop/RichText'
import { DialogPanel } from '../../ui/fenloop/Controls'
import '../../ui/fenloop/exam-marker.css'
import './exam.css'

function Text({ value }: { value: string }) {
  // Plain exam text can contain numbering, underscores and angle brackets.
  return value.includes('$') || value.includes('**') ? (
    <RichText value={value} />
  ) : (
    <span className="at-text">{value}</span>
  )
}
function Expand({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="ex-source">
      {children}
      <button
        type="button"
        className="ex-expand"
        aria-label={'Увеличить — ' + title}
        onClick={() => setOpen(true)}
      >
        <Maximize2 size={16} />
      </button>
      {open && (
        <DialogPanel title={title} onClose={() => setOpen(false)}>
          <div className="ex-large">{children}</div>
        </DialogPanel>
      )}
    </div>
  )
}
function Table({ value }: { value: string }) {
  let rows: unknown
  try {
    rows = JSON.parse(value)
  } catch {
    return <p>Не удалось открыть таблицу.</p>
  }
  if (
    !Array.isArray(rows) ||
    !rows.every((r) => Array.isArray(r) && r.every((c) => typeof c === 'string'))
  )
    return <p>Не удалось открыть таблицу.</p>
  return (
    <div className="ex-table">
      <table>
        <tbody>
          {(rows as string[][]).map((row, i) => {
            const Cell = i ? 'td' : 'th'
            return (
              <tr key={i}>
                {row.map((c, j) => (
                  <Cell key={j}>
                    <Text value={c} />
                  </Cell>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
function Media({ item, print }: { item: Models['ExamMedia']; print: boolean }) {
  const { kind, value } = item
  if (kind === 'table') return <Table value={value} />
  if (kind === 'formula') return <RichText value={'$$\n' + value + '\n$$'} />
  if (kind === 'audio' && value.startsWith('data:audio/wav;base64,'))
    return print ? (
      <p>Аудиозапись к заданию воспроизводится отдельно.</p>
    ) : (
      <audio src={value} controls preload="metadata" aria-label="Запись к заданию" />
    )
  if (kind === 'image' && /^data:image\/(?:jpeg|png|svg\+xml);base64,/.test(value)) {
    const image = <img src={value} alt="Рисунок к заданию" />
    return print ? image : <Expand title="Рисунок к заданию">{image}</Expand>
  }
  return <p role="alert">Этот материал не удалось показать.</p>
}
function List({ items, letters }: { items?: string[]; letters?: boolean }) {
  if (!items?.length) return null
  return (
    <ol className="ex-items">
      {items.map((s, i) => (
        <li key={i}>
          <b>{letters ? 'АБВГДЕЖЗИ'[i] : i + 1}</b>
          <Text value={s} />
        </li>
      ))}
    </ol>
  )
}

export function ExamMaterial({
  origin,
  content,
  children,
  print = false,
}: {
  origin: Models['Original'] | Models['ExamItem']
  content: string
  children?: ReactNode
  print?: boolean
}) {
  let passage = origin.passage
  let prompt = content
  if (passage && /^[a-f0-9]{64}$/i.test(passage)) {
    // Legacy issues contain the passage digest and a combined text block.
    const cut = content.indexOf('\n\n')
    passage = cut > 0 ? content.slice(0, cut) : null
    if (cut > 0) prompt = content.slice(cut + 2)
  }
  const hasSource = !!(passage || origin.media?.length)
  const reading = passage && (
    <div className="ex-reading">
      <Text value={passage} />
    </div>
  )
  const body = (
    <>
      <div className="ex-prompt">
        <Text value={prompt} />
      </div>
      <List items={origin.pairs} letters />
      <List items={origin.list} />
      {!children && <List items={origin.themes} />}
    </>
  )
  return (
    <div className={'ex-layout' + (children ? ' ex-interactive' : '')}>
      <div className="ex-column">
        {reading && (print ? reading : <Expand title="Текст к заданию">{reading}</Expand>)}
        {origin.media?.map((item, i) => (
          <Media item={item} print={print} key={i} />
        ))}
        {(!hasSource || !children) && body}
      </div>
      {children && (
        <div className="ex-column">
          {hasSource && body}
          {children}
        </div>
      )}
    </div>
  )
}
