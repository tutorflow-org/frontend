import { useState, type ComponentProps } from 'react'
import { browserZone, detectedZone } from '../../config'
import { clock, timezoneLabel } from '../../shared/time'

const zones = Array.from(new Set([browserZone, 'UTC', ...Intl.supportedValuesOf('timeZone')]))

export function TimeZoneField({
  automatic = false,
  initial = '',
  ...props
}: ComponentProps<'select'> & {
  automatic?: boolean
  initial?: string
}) {
  const [picked, select] = useState(initial)
  const zone = picked || (automatic ? detectedZone : null)
  const [instant] = useState(() => new Date().toISOString())
  return (
    <div>
      <label>
        Часовой пояс
        <select
          {...props}
          defaultValue={initial}
          onChange={(event) => {
            select(event.currentTarget.value)
            props.onChange?.(event)
          }}
        >
          <option value="" disabled={!automatic}>
            {automatic
              ? 'Автоматически · ' + (detectedZone || 'пояс не определён')
              : 'Выберите город или UTC'}
          </option>
          {initial && !zones.includes(initial) && <option value={initial}>{initial}</option>}
          {zones.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      {zone && (
        <small aria-live="polite">
          Местное время · {clock(instant, zone)} · {timezoneLabel(instant, zone)}
        </small>
      )}
    </div>
  )
}
