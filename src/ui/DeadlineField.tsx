import { useState } from 'react'
import { shift } from '../shared/time'
import { useWorkspace } from '../shared/workspace'
import { DateField } from './DateField'
import { TimeField, validTime } from './TimeField'
import '../styles/deadline.css'

export function DeadlineField({
  value,
  onChange,
  disabled = false,
}: {
  value: string
  onChange: (due: string) => void
  disabled?: boolean
}) {
  const { today, zone } = useWorkspace()
  const [last, remember] = useState('')
  const [date = '', time = ''] = value.split('T')
  return (
    <fieldset className="fl-deadline" disabled={disabled}>
      <legend>Срок сдачи</legend>
      <label className="fl-deadline-none">
        <input
          type="checkbox"
          checked={!value}
          onChange={(event) => {
            if (event.currentTarget.checked) {
              remember(date && validTime(time) ? value : '')
              onChange('')
            } else onChange(last || shift(today, 1) + 'T18:00')
          }}
        />
        Без срока
      </label>
      {!!value && (
        <div className="fl-deadline-pair">
          <DateField
            required
            name="due-date"
            label="Дата сдачи"
            today={today}
            value={date}
            onChange={(next) => onChange(next + 'T' + time)}
          />
          <TimeField
            name="due-time"
            label={'Время, ' + zone}
            pickerLabel="Выбрать время сдачи"
            value={time}
            initialTime="18:00"
            onChange={(next) => onChange(date + 'T' + next)}
          />
        </div>
      )}
    </fieldset>
  )
}
