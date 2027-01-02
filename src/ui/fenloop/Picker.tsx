import { useId, useState, useRef, type ReactNode } from 'react'
import { Loupe as Search, Pair } from './Marks'
import { Check, ChevronDown, X } from 'lucide-react'
import { Face } from './Controls'
import './learning.css'

const allStudents = { id: '', name: 'Все ученики' }

export function StudentPicker({
  options,
  value,
  onChange,
  required = false,
  disabled = false,
  inspect,
  initial = false,
  label = 'Ученик',
  inputId,
}: {
  options: { id: string; name: string; portrait?: number; hint?: string }[]
  value: string
  onChange: (id: string) => void
  required?: boolean
  disabled?: boolean
  inspect?: (id: string) => void
  initial?: boolean
  label?: string
  inputId?: string
}) {
  const key = useId()
  const [open, expand] = useState(false)
  const [query, update] = useState('')
  const [index, focus] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const selected = options.find((s) => s.id === value)
  const pattern = query.trim().toLowerCase().replaceAll('ё', 'е')
  const found: typeof options = pattern
    ? options.filter((s) => s.name.toLowerCase().replaceAll('ё', 'е').includes(pattern))
    : required
      ? options
      : [allStudents, ...options]
  function close() {
    expand(false)
    update('')
    focus(0)
  }
  function pick(id: string) {
    onChange(id)
    close()
    input.current?.focus()
  }
  function move(i: number) {
    focus(i)
    requestAnimationFrame(() =>
      document.getElementById(key + '-' + i)?.scrollIntoView({ block: 'nearest' }),
    )
  }
  function showOptions() {
    if (open) return
    expand(true)
    move(
      Math.max(
        0,
        found.findIndex((s) => s.id === value),
      ),
    )
  }
  return (
    <div
      className="fl-field fl-picker"
      data-ui="student-picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close()
      }}
    >
      {!inputId && <label htmlFor={key}>{label}</label>}
      <div className="fl-choice">
        {inputId && selected && !open ? (
          <Face name={selected.name} portrait={selected.portrait} />
        ) : (
          <Search size={16} />
        )}
        <input
          id={inputId ?? key}
          role="combobox"
          data-initial-focus={initial || undefined}
          required={required}
          disabled={disabled}
          ref={input}
          autoComplete="off"
          title={open ? undefined : selected?.name}
          aria-controls={key + '-rows'}
          aria-expanded={open}
          aria-autocomplete="list"
          aria-activedescendant={open && found[index] ? key + '-' + index : undefined}
          placeholder={open ? 'Поиск по имени' : required ? 'Выберите ученика' : allStudents.name}
          value={open ? query : (selected?.name ?? '')}
          onClick={showOptions}
          onFocus={(e) => {
            if (!open && selected) e.currentTarget.select()
          }}
          onChange={(e) => {
            update(e.target.value)
            expand(true)
            focus(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && open) {
              e.preventDefault()
              e.stopPropagation()
              close()
              return
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              if (!open) return showOptions()
              if (found.length)
                move((index + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length)
            } else if (open && e.key === 'Enter') {
              e.preventDefault()
              if (found[index]) pick(found[index].id)
            } else if (e.key === 'Tab') close()
          }}
        />
        {!disabled &&
          (value && !open ? (
            <button aria-label="Очистить выбор" type="button" onClick={() => pick('')}>
              <X size={17} />
            </button>
          ) : (
            <ChevronDown size={18} aria-hidden />
          ))}
      </div>
      {open && (
        <div role="listbox" aria-label="Список учеников" id={key + '-rows'} className="fl-choices">
          {found.map((s, i) => (
            <div
              id={key + '-' + i}
              key={s.id}
              role="option"
              className={s === allStudents ? 'fl-all-students' : undefined}
              aria-selected={value === s.id}
              data-active={index === i}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => focus(i)}
              onClick={() => pick(s.id)}
            >
              {s === allStudents ? (
                <span className="fl-group-icon">
                  <Pair size={21} />
                </span>
              ) : (
                <Face name={s.name} portrait={s.portrait} />
              )}
              <span>
                {s.name}
                {s.hint && <small>{s.hint}</small>}
              </span>
              {value === s.id && <Check className="fl-choice-check" size={18} aria-hidden />}
            </div>
          ))}
          {!found.length && (
            <p role="status">
              {options.length ? 'Такого ученика нет. Проверьте имя.' : 'Список учеников пока пуст.'}
            </p>
          )}
        </div>
      )}
      {inspect && selected && (
        <button type="button" className="fl-open-id" onClick={() => inspect(selected.id)}>
          Проверить карточку
        </button>
      )}
    </div>
  )
}
type Item<T> = { id: T; label: ReactNode; count?: number }
export function Tabs<T extends string>({
  items,
  label,
  value,
  choose,
  children,
}: {
  items: readonly Item<T>[]
  label: string
  value: T
  choose: (id: T) => void
  children: ReactNode
}) {
  const key = useId()
  return (
    <div className="fl-tabs">
      <div role="tablist" aria-label={label}>
        {items.map(({ id, label, count }, i) => (
          <button
            type="button"
            id={key + id}
            role="tab"
            key={id}
            aria-controls={key}
            tabIndex={value === id ? 0 : -1}
            aria-selected={value === id}
            onClick={() => choose(id)}
            onKeyDown={(e) => {
              const next =
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? items.length - 1
                    : e.key === 'ArrowLeft'
                      ? (i + items.length - 1) % items.length
                      : e.key === 'ArrowRight'
                        ? (i + 1) % items.length
                        : -1
              if (next < 0) return
              e.preventDefault()
              const pick = items[next]!.id
              choose(pick)
              document.getElementById(key + pick)?.focus()
            }}
          >
            {label}
            {count != null && <b>{count}</b>}
          </button>
        ))}
      </div>
      <div role="tabpanel" tabIndex={0} id={key} aria-labelledby={key + value}>
        {children}
      </div>
    </div>
  )
}
