import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { LogOut } from 'lucide-react'
import { workspaceApi, type Models } from '../../api/client'
import { browserZone, productName } from '../../config'
import { useCommand } from '../../shared/useCommand'
import { useWorkspace } from '../../shared/workspace'
import { Notice, Sheet, useEditorExit } from '../../ui/primitives'

export function ProfileForm({
  close,
  accountId,
  welcome,
  defaults,
  onDirty,
}: {
  accountId: string
  close: () => void
  welcome?: boolean
  defaults?: Models['ProfileView']
  onDirty?: (v: boolean) => void
}) {
  const {
    register,
    handleSubmit,
    formState: { isDirty, dirtyFields },
  } = useForm({
    defaultValues: { name: defaults?.name || '', timezone: defaults?.timezone || browserZone },
  })
  const cmd = useCommand()
  const cache = useQueryClient()
  useEffect(() => onDirty?.(isDirty), [isDirty, onDirty])
  const zones = Array.from(new Set([browserZone, 'UTC', ...Intl.supportedValuesOf('timeZone')]))
  return (
    <form
      className="stack"
      onSubmit={handleSubmit(
        (v) =>
          void cmd.run(
            async () => {
              if (!welcome && !isDirty) return
              const next = await workspaceApi(accountId).updateProfile({
                ...(welcome || dirtyFields.name ? { name: v.name.trim() || null } : {}),
                ...(welcome || dirtyFields.timezone ? { timezone: v.timezone } : {}),
              })
              if (!welcome)
                cache.setQueryData<Models['ProfileView']>(['workspace', 'profile'], (old) =>
                  old?.id === accountId ? next : old,
                )
            },
            () => {
              onDirty?.(false)
              close()
            },
          ),
      )}
    >
      <fieldset className="form-fields" disabled={cmd.pending}>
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
      </fieldset>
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
  const { profile, logout, close } = useWorkspace()
  const exit = useEditorExit(close)
  const [dirty, setDirty] = useState(false)
  return (
    <Sheet title="Настройки" id="settings" isLeaving={exit.isLeaving} close={close} dirty={dirty}>
      <div className="sheet-body">
        <ProfileForm
          accountId={profile.id}
          defaults={profile}
          onDirty={setDirty}
          close={exit.saved}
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
