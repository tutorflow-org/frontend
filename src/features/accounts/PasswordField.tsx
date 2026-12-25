import { useId, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import type { UseFormRegisterReturn } from 'react-hook-form'

export function PasswordField({
  label,
  field,
  create = false,
}: {
  label: string
  field: UseFormRegisterReturn
  create?: boolean
}) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  const hint = create && field.name === 'password'
  const toggleLabel = field.name === 'password_confirmation' ? 'повтор пароля' : label.toLowerCase()
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="password">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={create ? 'new-password' : 'current-password'}
          required
          minLength={create ? 10 : 1}
          maxLength={128}
          aria-describedby={hint ? id + '-hint' : undefined}
          {...field}
        />
        <button
          type="button"
          aria-label={(visible ? 'Скрыть ' : 'Показать ') + toggleLabel}
          aria-controls={id}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {hint && <small id={id + '-hint'}>От 10 символов. Можно использовать несколько слов.</small>}
    </div>
  )
}
