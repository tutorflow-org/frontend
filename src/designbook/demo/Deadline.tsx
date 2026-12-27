import { useState } from 'react'
import { Action } from '../../ui/fenloop/Controls'
import { DateField } from '../../ui/DateField'
import { shift, pretty } from '../../shared/time'
import { useBook } from '../state'
import { type TestSheet } from '../study'
import { zone } from '../model'
import { todayIn } from './store'

export function Deadline({ sheet }: { sheet: TestSheet }) {
  const { study, notify } = useBook()
  const [draft, change] = useState(sheet.due)
  const [edit, toggle] = useState(false)
  const today = todayIn(zone)
  if (!edit)
    return (
      <div className="bk-between">
        <small>{sheet.due ? 'До ' + pretty(sheet.due) + ', 23:59 МСК' : 'Без срока'}</small>
        <Action variant="plain" onClick={() => toggle(true)}>
          Изменить срок
        </Action>
      </div>
    )
  return (
    <form
      className="bk-flow"
      onSubmit={(e) => {
        e.preventDefault()
        study.setSheets((sheets) =>
          sheets.map((s) => (s.id === sheet.id ? { ...s, due: draft } : s)),
        )
        toggle(false)
        notify(draft ? 'Срок сдачи изменён' : 'Срок снят')
      }}
    >
      <DueField today={today} value={draft} onChange={change} />
      <div className="bk-row">
        <Action type="submit" disabled={sheet.due === draft}>
          Сохранить срок
        </Action>
        <Action
          variant="plain"
          onClick={() => {
            change(sheet.due)
            toggle(false)
          }}
        >
          Отмена
        </Action>
      </div>
    </form>
  )
}

export function DueField({
  today,
  value,
  onChange,
}: {
  today: string
  value: string
  onChange: (value: string) => void
}) {
  const [unlimited, toggle] = useState(!value)
  const [previous, remember] = useState(value || shift(today, 3))
  return (
    <div className="ex-due">
      {!unlimited && (
        <DateField
          label="Сдать до конца дня, МСК"
          today={today}
          min={today}
          max="2099-12-31"
          required
          value={value}
          onChange={onChange}
        />
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={unlimited}
          onChange={(e) => {
            const checked = e.currentTarget.checked
            if (checked && value) remember(value)
            onChange(checked ? '' : previous < today ? today : previous)
            toggle(checked)
          }}
        />
        Без срока сдачи
      </label>
    </div>
  )
}
