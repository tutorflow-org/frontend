import { useId, useState, type KeyboardEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { cap, day, monthStep, pretty, shift } from '../shared/time'
import { usePickerPosition } from './usePickerPosition'
import '../styles/date-field.css'

type Props = {
  label: string
  name?: string
  today: string
  value: string
  min?: string
  max?: string
  required?: boolean
  readOnly?: boolean
  onChange: (value: string) => void
}

export function DateField({
  label,
  today,
  value,
  onChange,
  min = '0001-01-01',
  max = '9999-12-31',
  ...attrs
}: Props) {
  const id = useId()
  const [open, toggle] = useState(false)
  const { anchor, popup, bind } = usePickerPosition('start')
  const clamp = (s: string) => (s < min ? min : s > max ? max : s)
  const [cursor, move] = useState(clamp(value || today))
  const first = day(cursor).with({ day: 1 })
  const gridStart = first.subtract({ days: first.dayOfWeek - 1 })
  const month = first.toString().slice(0, 7)
  const last = first.with({ day: first.daysInMonth }).toString()
  function choose(date: string) {
    onChange(date)
    toggle(false)
  }
  function step(n: number) {
    move(clamp(monthStep(cursor, n)))
  }
  function keys(e: KeyboardEvent) {
    const arrows: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: 7,
      ArrowUp: -7,
      Home: 1 - day(cursor).dayOfWeek,
      End: 7 - day(cursor).dayOfWeek,
    }
    if (e.key === 'PageUp' || e.key === 'PageDown')
      step((e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1))
    else if (e.key in arrows) move(clamp(shift(cursor, arrows[e.key]!)))
    else return
    e.preventDefault()
    requestAnimationFrame(() =>
      popup.current?.querySelector<HTMLButtonElement>('[tabindex="0"][data-date]')?.focus(),
    )
  }
  return (
    <div className="date-field">
      <label htmlFor={id}>{label}</label>
      <div ref={anchor} className="date-entry">
        <input
          id={id}
          type="date"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...attrs}
        />
        {!attrs.readOnly && (
          <Dialog.Root
            open={open}
            onOpenChange={(v) => {
              if (v) move(clamp(value || today))
              toggle(v)
            }}
          >
            <Dialog.Trigger
              type="button"
              className="date-trigger"
              aria-label={'Открыть календарь, ' + label}
            >
              <span data-blank={!value}>
                {value ? value.split('-').reverse().join('.') : 'дд.мм.гггг'}
              </span>
              <CalendarDays size={20} />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="picker-shade" />
              <Dialog.Content
                className="picker-pop date-pop"
                ref={bind}
                aria-describedby={undefined}
                onOpenAutoFocus={(e) => {
                  e.preventDefault()
                  ;(e.target as HTMLElement)
                    .querySelector<HTMLButtonElement>('[data-date][tabindex="0"]')
                    ?.focus({ preventScroll: true })
                }}
              >
                <div className="date-head">
                  <button
                    type="button"
                    disabled={first.toString() <= min}
                    aria-label="Предыдущий месяц"
                    onClick={() => step(-1)}
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <Dialog.Title aria-live="polite">
                    {cap(
                      pretty(first.toString(), { month: 'long', year: 'numeric' }).replace(
                        ' г.',
                        '',
                      ),
                    )}
                  </Dialog.Title>
                  <button
                    type="button"
                    disabled={last >= max}
                    aria-label="Следующий месяц"
                    onClick={() => step(1)}
                  >
                    <ChevronRight size={20} />
                  </button>
                </div>
                <div className="date-days" onKeyDown={keys}>
                  {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                  {Array.from({ length: 42 }, (_, i) => {
                    const d = gridStart.add({ days: i }),
                      key = d.toString()
                    return (
                      <button
                        key={key}
                        type="button"
                        data-date={key}
                        tabIndex={key === cursor ? 0 : -1}
                        data-other={key.slice(0, 7) !== month}
                        aria-label={pretty(key, { day: 'numeric', month: 'long', year: 'numeric' })}
                        aria-pressed={key === value}
                        aria-current={key === today ? 'date' : undefined}
                        disabled={d.year < 1 || d.year > 9999 || key < min || key > max}
                        onClick={() => choose(key)}
                      >
                        {d.day}
                      </button>
                    )
                  })}
                </div>
                <div className="date-foot">
                  <button
                    type="button"
                    disabled={today < min || today > max}
                    onClick={() => choose(today)}
                  >
                    Сегодня
                  </button>
                  <button type="button" onClick={() => toggle(false)}>
                    Закрыть
                  </button>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </div>
    </div>
  )
}
