import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cap, day, monthStep, pretty, shift } from '../shared/time'
import { Almanac } from './fenloop/Marks'
import { usePickerPosition } from './usePickerPosition'
import '../styles/date-field.css'

type DateProps = {
  today: string
  value: string
  min?: string
  max?: string
  align?: 'start' | 'end'
  onChange: (value: string) => void
}

type FieldProps = DateProps & {
  label: string
  name?: string
  required?: boolean
  readOnly?: boolean
  hideLabel?: boolean
}

export function DateField({ label, hideLabel, name, required, readOnly, ...date }: FieldProps) {
  const id = useId()
  const { value, min, max, onChange } = date
  return (
    <div className="date-field">
      <label className={hideLabel ? 'sr-only' : undefined} htmlFor={id}>
        {label}
      </label>
      <div className="date-entry">
        <input
          id={id}
          type="date"
          name={name}
          min={min ?? '0001-01-01'}
          max={max ?? '9999-12-31'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          readOnly={readOnly}
        />
        {!readOnly && (
          <DatePicker {...date} className="date-trigger" label={'Открыть календарь, ' + label}>
            <span data-blank={!value}>
              {value ? value.split('-').reverse().join('.') : 'дд.мм.гггг'}
            </span>
            <Almanac size={20} />
          </DatePicker>
        )}
      </div>
    </div>
  )
}

export function DatePicker({
  label,
  className,
  children,
  today,
  value,
  onChange,
  align = 'start',
  min = '0001-01-01',
  max = '9999-12-31',
}: DateProps & { label: string; className: string; children: ReactNode }) {
  const [open, toggle] = useState(false)
  const { anchor, popup, bind } = usePickerPosition<HTMLButtonElement>(align)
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
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (v) move(clamp(value || today))
        toggle(v)
      }}
    >
      <Dialog.Trigger ref={anchor} type="button" className={className} aria-label={label}>
        {children}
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
              {cap(pretty(first.toString(), { month: 'long', year: 'numeric' }).replace(' г.', ''))}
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
  )
}
