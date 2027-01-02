import { useContext, useId } from 'react'
import { PortraitContext } from '../shared/portraits'
import { useWorkspace } from '../shared/workspace'
import { StudentPicker } from './fenloop/Picker'

export function RecipientPicker({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (id: string) => void
  disabled: boolean
}) {
  const inputId = useId()
  const { students } = useWorkspace()
  const images = useContext(PortraitContext)
  return (
    <div className="v-lesson-student mt-recipient">
      <label htmlFor={inputId}>Ученик</label>
      <StudentPicker
        inputId={inputId}
        required
        disabled={disabled}
        value={value}
        onChange={onChange}
        options={students.map(({ id, name }) => ({ id, name, portrait: images?.get(id) }))}
      />
    </div>
  )
}
