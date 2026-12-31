import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, Trash2 } from 'lucide-react'
import type { Profile } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useCommand } from '../../shared/useCommand'
import { Confirm, Notice } from '../../ui/primitives'
import { announceSession } from '../accounts/useSession'
import { Histories } from './Histories'
import { photoError } from './model'
import './accountTools.css'

export { Support, Admin } from './Support'

function Photo({ blob, alt }: { blob: Blob; alt: string }) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    if (image.current) image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return <img ref={image} alt={alt} className="at-photo" />
}

const photoKey = (id: string) => ['workspace', 'photo', id] as const

function usePhoto() {
  const { api, profile, inviteLink } = useWorkspace()
  return useQuery({
    queryKey: photoKey(profile.id),
    queryFn: ({ signal }) => api.accountTools.photo(signal),
    enabled: !inviteLink && !!profile.has_photo,
    staleTime: 60_000,
    gcTime: 0,
    retry: false,
  })
}

export function AccountPhoto({ fallback }: { fallback: ReactNode }) {
  const { profile, inviteLink } = useWorkspace()
  const photo = usePhoto()
  return !inviteLink && profile.has_photo && photo.data && !photo.isError ? (
    <Photo blob={photo.data} alt="" />
  ) : (
    fallback
  )
}

function PhotoSettings() {
  const { api, profile, notify } = useWorkspace()
  const cache = useQueryClient()
  const saved = usePhoto()
  const [file, choose] = useState<File>()
  const [message, report] = useState('')
  const [removing, ask] = useState(false)
  const command = useCommand()
  const input = useRef<HTMLInputElement>(null)
  function save(next?: File) {
    ask(false)
    void command.run(
      async () => {
        if (next) await api.accountTools.replacePhoto(next)
        else await api.accountTools.removePhoto()
        const key = photoKey(profile.id)
        await cache.cancelQueries({ queryKey: key })
        cache.setQueryData<Profile>(['workspace', 'profile'], (old) =>
          old?.id === profile.id ? { ...old, has_photo: !!next } : old,
        )
        if (next) await cache.invalidateQueries({ queryKey: key })
        else cache.removeQueries({ queryKey: key })
      },
      () => {
        choose(undefined)
        report('')
        notify(next ? 'Фотография сохранена' : 'Фотография удалена')
      },
    )
  }
  return (
    <section className="at-section" aria-label="Фото профиля">
      <h3>Фото профиля</h3>
      <div className="at-row">
        <div className="at-preview">
          {file ? (
            <Photo blob={file} alt="Предпросмотр фотографии" />
          ) : (
            <AccountPhoto fallback={<Camera size={24} />} />
          )}
        </div>
        <div className="at-section">
          <input
            hidden
            ref={input}
            type="file"
            accept="image/jpeg,image/png"
            aria-label="Файл фотографии"
            onChange={(event) => {
              const selected = event.target.files?.[0]
              event.target.value = ''
              if (!selected) return
              command.clear()
              const error = photoError(selected)
              report(error)
              choose(error ? undefined : selected)
            }}
          />
          <button
            type="button"
            className="btn"
            disabled={command.pending}
            onClick={() => input.current?.click()}
          >
            {file || profile.has_photo ? 'Выбрать другое фото' : 'Выбрать фото'}
          </button>
          <span className="at-muted">{file?.name ?? 'JPEG или PNG до 5 МБ'}</span>
        </div>
      </div>
      {message && <p role="alert">{message}</p>}
      {!file && profile.has_photo && saved.isError && (
        <button className="link" type="button" onClick={() => void saved.refetch()}>
          Повторить загрузку фото
        </button>
      )}
      {file ? (
        <div className="at-row">
          <button
            className="btn dark"
            type="button"
            disabled={command.pending}
            onClick={() => save(file)}
          >
            Сохранить фото
          </button>
          <button
            className="link"
            type="button"
            disabled={command.pending}
            onClick={() => {
              choose(undefined)
              command.clear()
            }}
          >
            Отмена
          </button>
        </div>
      ) : (
        profile.has_photo && (
          <button
            className="link danger"
            type="button"
            disabled={command.pending}
            onClick={() => ask(true)}
          >
            Удалить фото
          </button>
        )
      )}
      <Notice error={command.error} />
      {removing && (
        <Confirm
          title="Удалить фотографию?"
          body="Вместо фотографии снова будет виден аватар или инициалы."
          ok="Удалить фото"
          onNo={() => ask(false)}
          onYes={() => save()}
        />
      )}
    </section>
  )
}

function CloseAccount() {
  const { api } = useWorkspace()
  const cache = useQueryClient()
  const [expanded, expand] = useState(false)
  const [confirm, ask] = useState(false)
  const password = useRef<HTMLInputElement>(null)
  const command = useCommand()
  function remove() {
    ask(false)
    const value = password.current?.value
    if (!value) return
    void command.run(
      async () => {
        await api.accountTools.closeAccount(value)
        announceSession(null)
        cache.clear()
        window.location.replace('/login')
      },
      () => {},
    )
  }
  if (!expanded)
    return (
      <button type="button" className="link danger" onClick={() => expand(true)}>
        Удалить аккаунт
      </button>
    )
  return (
    <form
      className="at-section"
      onSubmit={(event) => {
        event.preventDefault()
        ask(true)
      }}
    >
      <h3>Удаление аккаунта</h3>
      <p>
        Профиль и доступ к кабинету будут удалены без возможности восстановления. У второй стороны
        может остаться история занятий и оценок. Копии файлов очищаются отдельно.
      </p>
      <label>
        Текущий пароль
        <input
          ref={password}
          type="password"
          autoComplete="current-password"
          maxLength={128}
          required
          disabled={command.pending}
        />
      </label>
      <Notice error={command.error} />
      <div className="at-row">
        <button type="submit" className="btn danger" disabled={command.pending}>
          <Trash2 size={17} />
          Удалить аккаунт
        </button>
        <button
          type="button"
          className="link"
          disabled={command.pending}
          onClick={() => {
            expand(false)
            command.clear()
          }}
        >
          Отмена
        </button>
      </div>
      {confirm && (
        <Confirm
          title="Удалить аккаунт навсегда?"
          body="Вы выйдете из кабинета на всех устройствах. Отменить удаление нельзя."
          ok="Удалить навсегда"
          onYes={remove}
          onNo={() => ask(false)}
        />
      )}
    </form>
  )
}

export function AccountTools() {
  const { inviteLink } = useWorkspace()
  if (inviteLink) return null
  return (
    <div className="at-settings">
      <PhotoSettings />
      <Histories />
      <CloseAccount />
    </div>
  )
}
