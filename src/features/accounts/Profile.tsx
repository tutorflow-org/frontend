import { PortraitContext } from '../../shared/portraits'
import { useContext, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Reminders } from '../notifications/Reminders'
import { useLive } from '../../learning/context'
import { AccountTools } from '../accountTools/AccountTools'
import { SecurityForm } from './SecurityForm'
import { LogOut } from 'lucide-react'
import { workspaceApi, type Models } from '../../api/client'
import { TimeZoneField } from './TimeZoneField'
import { productName } from '../../config'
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
  const portraits = useContext(PortraitContext)
  const {
    control,
    register,
    handleSubmit,
    formState: { isDirty, dirtyFields },
  } = useForm({
    defaultValues: {
      portrait: portraits?.get(accountId) ?? null,
      name: defaults?.name || '',
      timezone: defaults?.timezone ?? '',
    },
  })
  const name = useWatch({ control, name: 'name' })
  const cmd = useCommand()
  const cache = useQueryClient()
  useEffect(() => onDirty?.(isDirty), [isDirty, onDirty])
  return (
    <form
      className="stack"
      onSubmit={handleSubmit(
        (v) =>
          void cmd.run(
            async () => {
              if (!welcome && !isDirty) return
              if (welcome || dirtyFields.name || dirtyFields.timezone) {
                const next = await workspaceApi(accountId).updateProfile({
                  ...(welcome || dirtyFields.name ? { name: v.name.trim() || null } : {}),
                  ...(dirtyFields.timezone ? { timezone: v.timezone || null } : {}),
                })
                if (!welcome)
                  cache.setQueryData<Models['ProfileView']>(['workspace', 'profile'], (old) =>
                    old?.id === accountId ? next : old,
                  )
              }
              if (dirtyFields.portrait) portraits?.save(accountId, v.portrait)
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
        {portraits && !welcome && (
          <Controller
            name="portrait"
            control={control}
            render={({ field }) => (
              <portraits.Picker
                name={name.trim() || (defaults?.role === 'student' ? 'Ученик' : 'Репетитор')}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        )}
        <TimeZoneField automatic initial={defaults?.timezone ?? ''} {...register('timezone')} />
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
  const live = useLive()
  const { profile, logout, close } = useWorkspace()
  const cache = useQueryClient()
  const exit = useEditorExit(close)
  const [dirty, setDirty] = useState(false)
  const [securityDirty, setSecurityDirty] = useState(false)
  const [mode, setMode] = useState<'password' | 'email' | 'reset'>()
  const [message, setMessage] = useState('')
  function finish(message: string) {
    setSecurityDirty(false)
    setMessage(message)
    setMode(undefined)
    if (mode === 'reset' && message)
      void cache.invalidateQueries({ queryKey: ['workspace', 'profile'] })
  }
  return (
    <Sheet
      title="Настройки"
      id="settings"
      isLeaving={exit.isLeaving}
      close={close}
      dirty={dirty || securityDirty}
    >
      <div className="sheet-body">
        <div hidden={!!mode}>
          <ProfileForm
            accountId={profile.id}
            defaults={profile}
            onDirty={setDirty}
            close={exit.saved}
          />
          <hr />
          {live && (
            <>
              <Reminders />
              <AccountTools />
            </>
          )}
          <hr />
        </div>
        <section className="stack" data-ui="security-settings" aria-label="Безопасность">
          <h3>
            {mode === 'password'
              ? 'Изменить пароль'
              : mode === 'email'
                ? 'Изменить почту'
                : mode === 'reset'
                  ? 'Восстановить пароль'
                  : 'Безопасность'}
          </h3>
          {mode ? (
            <SecurityForm
              key={mode}
              {...(mode === 'reset'
                ? { mode }
                : { mode, accountId: profile.id, recover: () => setMode('reset') })}
              back={() => finish('')}
              done={finish}
              onDirty={setSecurityDirty}
            />
          ) : (
            <>
              {message && <p role="status">{message}</p>}
              <div className="action-stack">
                <button className="btn" onClick={() => setMode('password')}>
                  Изменить пароль
                </button>
                <button className="btn" onClick={() => setMode('email')}>
                  Изменить почту
                </button>
              </div>
            </>
          )}
        </section>
        {!mode && (
          <>
            <hr />
            <button className="link" onClick={logout}>
              <LogOut size={17} />
              Выйти из {productName}
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
}
