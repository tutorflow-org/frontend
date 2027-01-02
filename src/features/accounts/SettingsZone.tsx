import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Check, ChevronDown, X } from 'lucide-react'
import { detectedZone } from '../../config'
import { clock, timezoneLabel } from '../../shared/time'
import { useWorkspace } from '../../shared/workspace'
import { usePickerPosition } from '../../ui/usePickerPosition'
import { cities, zoneName } from '../../shared/zoneNames'
import './settings-zone.css'

const zones = Intl.supportedValuesOf('timeZone')
const supported = Object.keys(cities).filter((key) => zones.includes(key))
const normalize = (text: string) =>
  text
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[\s/_-]/g, '')

function localTime(zone: string | null, now: number) {
  if (!zone) return 'Пояс не определён. Выберите город или UTC.'
  try {
    const instant = new Date(now).toISOString()
    return 'Местное время ' + clock(instant, zone) + ', ' + timezoneLabel(instant, zone)
  } catch {
    return 'Браузер не распознал этот пояс. Выберите город или UTC.'
  }
}

type Props = { value: string; onChange: (value: string) => void }

export function SettingsZone({ value, onChange }: Props) {
  const { now } = useWorkspace()
  const id = useId()
  const [initial] = useState(value)
  const [open, toggle] = useState(false)
  const { anchor, bind } = usePickerPosition('start')
  const [width, setWidth] = useState<number>()
  function show(next: boolean) {
    if (next) setWidth(anchor.current?.offsetWidth)
    toggle(next)
  }
  return (
    <div className="choice-field settings-zone">
      <label htmlFor={id}>Часовой пояс</label>
      <div ref={anchor}>
        <Dialog.Root open={open} onOpenChange={show}>
          <Dialog.Trigger
            id={id}
            className="choice-trigger"
            type="button"
            aria-describedby={id + '-value ' + id + '-time'}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                show(true)
              }
            }}
          >
            <span className="choice-text" id={id + '-value'}>
              {zoneName(value)}
              {!value && detectedZone && ', ' + zoneName(detectedZone)}
            </span>
            <ChevronDown size={18} />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="picker-shade" />
            <Dialog.Content
              className="picker-pop settings-zone-menu"
              ref={bind}
              style={{ width }}
              aria-describedby={undefined}
            >
              <Dialog.Title className="sr-only">Часовой пояс</Dialog.Title>
              <ZoneSearch
                initial={initial}
                value={value}
                onChange={(next) => {
                  onChange(next)
                  toggle(false)
                }}
              />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
      <small id={id + '-time'}>{localTime(value || detectedZone, now)}</small>
    </div>
  )
}

function ZoneSearch({ initial, value, onChange }: Props & { initial: string }) {
  const list = useId()
  const options = useRef<HTMLDivElement>(null)
  const [query, search] = useState('')
  const [ids] = useState(() =>
    Array.from(new Set(['', 'UTC', value, initial, detectedZone ?? '', ...supported, ...zones])),
  )
  const [index, highlight] = useState(() => ids.indexOf(value))
  const term = normalize(query)
  const matches = term
    ? ids.filter((zone) => normalize(zone + ',' + (cities[zone] ?? zoneName(zone))).includes(term))
    : ids
  const current = matches[index]
  useLayoutEffect(() => {
    options.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index, query])

  function keys(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return
    const last = matches.length - 1
    switch (e.key) {
      case 'ArrowUp':
        highlight(Math.max(0, index - 1))
        break
      case 'ArrowDown':
        highlight(Math.max(0, Math.min(last, index + 1)))
        break
      case 'PageUp':
        highlight(Math.max(0, index - 5))
        break
      case 'PageDown':
        highlight(Math.max(0, Math.min(last, index + 5)))
        break
      case 'Home':
        if (query) return
        highlight(0)
        break
      case 'End':
        if (query) return
        highlight(Math.max(0, last))
        break
      case 'Enter':
        if (current !== undefined) onChange(current)
        break
      default:
        return
    }
    e.preventDefault()
  }
  return (
    <>
      <div className="settings-zone-search">
        <input
          role="combobox"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Поиск города или часового пояса"
          placeholder="Город или часовой пояс"
          aria-expanded="true"
          aria-controls={list}
          aria-autocomplete="list"
          aria-activedescendant={current !== undefined ? list + '-' + index : undefined}
          value={query}
          onChange={(event) => {
            search(event.target.value)
            highlight(0)
          }}
          onKeyDown={keys}
        />
        <Dialog.Close type="button" aria-label="Закрыть выбор пояса">
          <X size={19} />
        </Dialog.Close>
      </div>
      <div
        id={list}
        ref={options}
        className="settings-zone-options"
        role="listbox"
        aria-label="Часовые пояса"
      >
        {matches.map((zone, i) => {
          const title = zoneName(zone)
          const alias =
            term && cities[zone]?.split(',').find((name) => normalize(name).includes(term))
          return (
            <div
              key={zone}
              className="choice-item"
              id={list + '-' + i}
              role="option"
              aria-selected={value === zone}
              data-highlighted={index === i ? '' : undefined}
              onClick={() => onChange(zone)}
            >
              <span className="choice-text">
                {alias && alias !== title ? alias + ', ' + title : title}
                {zone && zone !== title && <small>{zone}</small>}
              </span>
              {value === zone && <Check size={18} className="choice-check" />}
            </div>
          )
        })}
      </div>
      {!matches.length && (
        <p role="status">Такой пояс не найден. Попробуйте название города на английском.</p>
      )}
    </>
  )
}
