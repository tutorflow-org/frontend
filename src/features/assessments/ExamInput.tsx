import { useRef } from 'react'
import type { Models } from '../../api/client'
import { AnswerGrid } from '../../ui/fenloop/AnswerGrid'
import { DecimalField } from '../../ui/fenloop/DecimalField'
import { quantity } from './model'

type Props = {
  origin: Models['PublicCard']['origin']
  value: string
  change: (value: string) => void
}

export function ShortInput({ origin, value, change }: Props) {
  const mode = origin?.mode
  if (origin?.list?.length && (mode === 'single' || mode === 'multi' || mode === 'pairs')) {
    const rows = mode === 'pairs' ? (origin.pairs?.length ?? 0) : 0
    return (
      <>
        <strong>{rows ? 'Таблица ответов' : 'Краткий ответ'}</strong>
        <AnswerGrid
          rows={rows}
          columns={origin.list.length}
          value={value}
          onChange={change}
          multiple={mode === 'multi'}
        />
        <small>
          {rows
            ? 'Выберите номер для каждой буквы'
            : mode === 'multi'
              ? 'Выберите все подходящие варианты'
              : 'Выберите один вариант'}
        </small>
      </>
    )
  }
  if (mode === 'number') return <DecimalField value={value} onChange={change} />
  const digits = mode === 'seq' || mode === 'digits'
  return (
    <>
      <label>
        Краткий ответ
        <input
          value={value}
          autoComplete="off"
          maxLength={500}
          placeholder={
            digits ? 'Запишите цифры подряд' : mode === 'word' ? 'Введите ответ' : undefined
          }
          inputMode={digits ? 'numeric' : undefined}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {digits && <small>Без пробелов и других разделителей</small>}
    </>
  )
}
export function WrittenInput({ origin, value, change }: Props) {
  const field = useRef<HTMLTextAreaElement>(null)
  const math = origin?.template?.includes('math')
  const essay = origin?.template === 'oge-ru' || origin?.template === 'ru-2027'
  function insert(symbol: string) {
    const input = field.current
    if (!input || value.length >= 50000) return
    const start = input.selectionStart
    change(value.slice(0, start) + symbol + value.slice(input.selectionEnd))
    input.focus()
    requestAnimationFrame(() =>
      input.setSelectionRange(start + symbol.length, start + symbol.length),
    )
  }
  return (
    <>
      <label>
        Ваше решение
        <textarea
          ref={field}
          rows={essay ? 12 : 6}
          value={value}
          maxLength={50000}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {math && (
        <div className="ex-symbols" role="group" aria-label="Математические символы">
          {[...'−±×÷√²³π≤≥≠∞∈∪'].map((s) => (
            <button type="button" key={s} onClick={() => insert(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      {essay && (
        <small>
          {quantity(
            value.match(/[\p{L}\d]+(?:[-‑][\p{L}\d]+)*/gu)?.length ?? 0,
            'слово',
            'слова',
            'слов',
          )}
        </small>
      )}
    </>
  )
}
