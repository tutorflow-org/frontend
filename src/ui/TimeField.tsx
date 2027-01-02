import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Timepiece } from './fenloop/Marks'
import { usePickerPosition } from './usePickerPosition'
import '../styles/date-field.css'
import '../styles/time-field.css'

const pattern = '([01][0-9]|2[0-3]):[0-5][0-9]'
const two = (n: number) => String(n).padStart(2, '0')

export function validTime(value: string) {
  return new RegExp('^' + pattern + '$').test(value)
}

function typedTime(input: string) {
  const text = input.trim().replace(/[.,]/, ':')
  if (/^\d{4}$/.test(text)) return text.slice(0, 2) + ':' + text.slice(2)
  if (/^\d:\d{2}$/.test(text)) return '0' + text
  return text
}

type Props = {
  label: string
  name?: string
  value: string
  initialTime: string
  onChange: (time: string) => void
  className?: string
  pickerLabel?: string
}

export function TimeField({
  label,
  name,
  value,
  initialTime,
  onChange,
  className,
  pickerLabel = 'Выбрать время начала',
}: Props) {
  const id = useId()
  const [open, toggle] = useState(false)
  const { anchor, bind } = usePickerPosition('end')
  return (
    <div className={className ?? 'date-field'}>
      <label htmlFor={id}>{label}</label>
      <div className="time-entry" ref={anchor}>
        <input
          id={id}
          name={name}
          value={value}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="чч:мм"
          required
          pattern={pattern}
          title="Укажите часы и минуты от 00:00 до 23:59"
          maxLength={5}
          onChange={(e) => onChange(typedTime(e.target.value))}
          onBlur={(e) => {
            const text = e.target.value
            if (/^\d{3}$/.test(text)) onChange(typedTime('0' + text))
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && e.altKey) {
              e.preventDefault()
              toggle(true)
            }
          }}
        />
        <Dialog.Root open={open} onOpenChange={toggle}>
          <Dialog.Trigger type="button" aria-label={pickerLabel} className="time-trigger">
            <Timepiece size={21} />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="picker-shade" />
            <Dialog.Content
              className="picker-pop time-pop"
              ref={bind}
              aria-describedby={undefined}
              onOpenAutoFocus={(event) => {
                event.preventDefault()
                ;(event.target as HTMLElement)
                  .querySelector<HTMLElement>('[role="spinbutton"]')
                  ?.focus({ preventScroll: true })
              }}
            >
              <Dialog.Title className="time-title">{label}</Dialog.Title>
              <TimePicker
                initial={validTime(value) ? value : initialTime}
                onApply={(time) => {
                  onChange(time)
                  toggle(false)
                }}
              />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </div>
  )
}

function TimePicker({ initial, onApply }: { initial: string; onApply: (value: string) => void }) {
  const [hours, setHours] = useState(Number(initial.slice(0, 2)))
  const [minutes, setMinutes] = useState(Number(initial.slice(3, 5)))
  const apply = () => onApply(two(hours) + ':' + two(minutes))
  return (
    <>
      <div
        className="time-wheels"
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            apply()
          }
          if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault()
            const index = event.key === 'ArrowLeft' ? 0 : 1
            const wheels = event.currentTarget.querySelectorAll<HTMLElement>('[role="spinbutton"]')
            wheels[index]?.focus({ preventScroll: true })
          }
        }}
      >
        <Wheel label="Часы" count={24} value={hours} onChange={setHours} />
        <span className="time-colon" aria-hidden="true">
          :
        </span>
        <Wheel label="Минуты" count={60} value={minutes} onChange={setMinutes} />
      </div>
      <div className="time-actions">
        <Dialog.Close type="button">Отмена</Dialog.Close>
        <button type="button" onClick={apply}>
          Готово
        </button>
      </div>
    </>
  )
}

function Wheel({
  label,
  count,
  value,
  onChange,
}: {
  label: string
  count: number
  value: number
  onChange: (n: number) => void
}) {
  const wheel = useRef<HTMLDivElement>(null)
  const [initial] = useState(value)
  // Keep the selected row in the middle copy so 00 and 59 are neighbours.
  useLayoutEffect(() => {
    const node = wheel.current!
    node.scrollTop = (count + initial) * node.firstElementChild!.clientHeight
  }, [initial, count])
  function choose(n: number) {
    const next = (n + count) % count
    const node = wheel.current!
    node.scrollTop = (count + next) * node.firstElementChild!.clientHeight
    onChange(next)
  }
  function step(event: KeyboardEvent) {
    switch (event.key) {
      case 'ArrowDown':
        choose(value + 1)
        break
      case 'ArrowUp':
        choose(value - 1)
        break
      case 'PageDown':
        choose(value + 5)
        break
      case 'PageUp':
        choose(value - 5)
        break
      case 'Home':
        choose(0)
        break
      case 'End':
        choose(count - 1)
        break
      default:
        return
    }
    event.preventDefault()
  }
  return (
    <div className="time-column">
      <span aria-hidden="true">{label}</span>
      <div
        className="time-wheel"
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={count - 1}
        ref={wheel}
        onKeyDown={step}
        onScroll={(event) => {
          const node = event.currentTarget
          const height = node.firstElementChild!.clientHeight
          const index = Math.round(node.scrollTop / height)
          const next = index % count
          if (index < count / 2 || index >= 2.5 * count) node.scrollTop = (count + next) * height
          onChange(next)
        }}
      >
        {Array.from({ length: count * 3 }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            data-current={i % count === value}
            onClick={() => choose(i % count)}
          >
            {two(i % count)}
          </span>
        ))}
      </div>
    </div>
  )
}
