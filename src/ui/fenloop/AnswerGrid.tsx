import './answer-grid.css'

// Each column represents one digit. Unanswered matches keep their position as spaces.
export function AnswerGrid({
  rows,
  columns,
  value,
  onChange,
  disabled,
  multiple,
}: {
  rows: number
  columns: number
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  multiple?: boolean
}) {
  const digits = Array.from({ length: columns }, (_, i) => String(i + 1))
  const letters = rows ? [...'АБВГДЕЖЗИ'].slice(0, rows) : ['']
  function choose(row: number, digit: string) {
    if (rows) {
      const answer = [...value.padEnd(rows)]
      answer[row] = answer[row] === digit ? ' ' : digit
      onChange(answer.join(''))
    } else if (multiple) {
      onChange(digits.filter((d) => value.includes(d) !== (d === digit)).join(''))
    } else {
      onChange(value === digit ? '' : digit)
    }
  }
  return (
    <div className="fl-answer-grid">
      {letters.map((letter, row) => (
        <div key={letter} role="group" aria-label={letter ? 'Ответ для ' + letter : 'Выбор ответа'}>
          {letter && <b>{letter}</b>}
          {digits.map((digit) => (
            <button
              type="button"
              key={digit}
              disabled={disabled}
              aria-label={letter ? letter + ' — ' + digit : 'Вариант ' + digit}
              aria-pressed={letter ? value[row] === digit : value.includes(digit)}
              onClick={() => choose(row, digit)}
            >
              {digit}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
