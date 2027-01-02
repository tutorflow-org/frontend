import { useId, useRef } from 'react'
import './decimal-field.css'

// Some mobile decimal keyboards have no minus key.
export function DecimalField({
  value,
  onChange,
  readOnly,
}: {
  value: string
  onChange: (value: string) => void
  readOnly?: boolean
}) {
  const field = useRef<HTMLInputElement>(null)
  const id = useId()
  function toggleSign() {
    const number = value.trimStart()
    const next = /^[−–—‑﹣－-]/u.test(number) ? number.slice(1) : '−' + number.replace(/^\+/, '')
    if (next.length <= field.current!.maxLength) onChange(next)
    field.current?.focus()
  }
  return (
    <div className="fl-decimal-field">
      <label htmlFor={id}>Краткий ответ</label>
      <div>
        <input
          id={id}
          ref={field}
          readOnly={readOnly}
          value={value}
          inputMode="decimal"
          autoComplete="off"
          maxLength={500}
          placeholder="Введите число"
          aria-describedby={id + '-hint'}
          onChange={(event) => onChange(event.target.value.replace(/^(\s*)[–—‑﹣－]/u, '$1−'))}
        />
        {!readOnly && (
          <button type="button" aria-label="Сменить знак числа" onClick={toggleSign}>
            ±
          </button>
        )}
      </div>
      <small id={id + '-hint'}>Целое число или десятичная дробь</small>
    </div>
  )
}
