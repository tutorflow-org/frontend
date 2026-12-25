import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { LogOut } from 'lucide-react'
import { api, type Models } from '../../api/client'
import { browserZone, productName } from '../../config'
import { useCommand, useWorkspace } from '../../shared/workspace'
import { Notice, Sheet } from '../../ui/primitives'

export function ProfileForm({
  close,
  welcome,
  defaults,
  onDirty,
}: {
  close: () => void
  welcome?: boolean
  defaults?: Models['ProfileView']
  onDirty?: (v: boolean) => void
}) {
  const {
    register,
    handleSubmit,
    formState: { isDirty },
  } = useForm({
    defaultValues: { name: defaults?.name || '', timezone: defaults?.timezone || browserZone },
  })
  const cmd = useCommand()
  useEffect(() => onDirty?.(isDirty), [isDirty, onDirty])
  const zones = Array.from(new Set([browserZone, 'UTC', ...Intl.supportedValuesOf('timeZone')]))
  return (
    <form
      className="stack"
      onSubmit={handleSubmit(
        (v) =>
          void cmd.run(
            () => api.updateProfile({ name: v.name.trim() || null, timezone: v.timezone }),
            () => {
              onDirty?.(false)
              close()
            },
          ),
      )}
    >
      <label>
        Имя
        <input placeholder="Ваше имя" maxLength={100} autoComplete="name" {...register('name')} />
      </label>
      <label>
        Часовой пояс
        <select {...register('timezone')}>
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </label>
      <Notice error={cmd.error} />
      <div className="actions">
        {welcome && (
          <button type="button" className="btn" onClick={close}>
            Пропустить
          </button>
        )}
        <button disabled={cmd.pending} className="btn dark">
          {welcome ? 'Открыть кабинет' : 'Сохранить'}
        </button>
      </div>
    </form>
  )
}
export function Settings() {
  const { profile, logout, close, saved } = useWorkspace()
  const [dirty, setDirty] = useState(false)
  return (
    <Sheet title="Настройки" id="settings" close={close} dirty={dirty}>
      <div className="sheet-body">
        <ProfileForm
          defaults={profile}
          onDirty={setDirty}
          close={() => {
            saved.current = true
            close()
          }}
        />
        <hr />
        <button className="link" onClick={logout}>
          <LogOut size={17} />
          Выйти из {productName}
        </button>
      </div>
    </Sheet>
  )
}
