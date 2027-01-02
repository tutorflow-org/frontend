import { PortraitContext } from '../../shared/portraits'
import { useContext, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useLive } from '../../learning/context'
import { PhotoSettings, savePhoto, type PhotoEdit } from '../accountTools/AccountTools'
import { SettingsZone } from './SettingsZone'
import { workspaceApi, type Models } from '../../api/client'
import { TimeZoneField } from './TimeZoneField'
import { useCommand } from '../../shared/useCommand'
import { Notice } from '../../ui/primitives'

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
  const live = useLive()
  const portraits = useContext(PortraitContext)
  const [photo, editPhoto] = useState<PhotoEdit>()
  const [photoSaved, setPhotoSaved] = useState(false)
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
  const changed = isDirty || photo !== undefined
  useEffect(() => onDirty?.(changed), [changed, onDirty])
  return (
    <form
      className={welcome ? 'stack' : 'stack settings-profile'}
      onSubmit={handleSubmit(
        (v) =>
          void cmd.run(
            async () => {
              const api = workspaceApi(accountId)
              if (photo !== undefined) {
                await savePhoto(api, cache, accountId, photo)
                editPhoto(undefined)
                setPhotoSaved(true)
              }
              if (welcome || dirtyFields.name || dirtyFields.timezone) {
                const next = await api.updateProfile({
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
      {!welcome && (
        <header className="settings-intro">
          <h3>Профиль</h3>
          <p>
            {live
              ? 'Фотография видна только вам в личном кабинете.'
              : 'Здесь можно изменить имя, аватар и часовой пояс.'}
          </p>
        </header>
      )}
      <fieldset className="form-fields" disabled={cmd.pending}>
        {live && !welcome && (
          <PhotoSettings
            name={name.trim()}
            edit={photo}
            change={(file) => {
              editPhoto(file)
              cmd.clear()
            }}
          />
        )}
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
        {welcome ? (
          <TimeZoneField automatic initial={defaults?.timezone ?? ''} {...register('timezone')} />
        ) : (
          <Controller
            name="timezone"
            control={control}
            render={({ field }) => <SettingsZone value={field.value} onChange={field.onChange} />}
          />
        )}
      </fieldset>
      {photoSaved && cmd.error && (
        <p role="status">Изменения фото сохранены. Повторите сохранение остальных данных.</p>
      )}
      <Notice error={cmd.error} />
      <div className="actions">
        {welcome && (
          <button type="button" className="btn" onClick={close}>
            Пропустить
          </button>
        )}
        <button disabled={cmd.pending || (!welcome && !changed)} className="btn dark">
          {welcome ? 'Открыть кабинет' : cmd.pending ? 'Сохраняем…' : 'Сохранить'}
        </button>
      </div>
    </form>
  )
}
