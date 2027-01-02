import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { Camera, Trash2, UserRound } from 'lucide-react'
import type { Profile, workspaceApi } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useCommand } from '../../shared/useCommand'
import { Avatar, Confirm, Notice } from '../../ui/primitives'
import { announceSession } from '../accounts/useSession'
import { photoError } from './model'
import './accountTools.css'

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

// undefined leaves the photo unchanged. null removes it when the profile is saved.
export type PhotoEdit = File | null | undefined

export async function savePhoto(
  api: ReturnType<typeof workspaceApi>,
  cache: QueryClient,
  id: string,
  edit: File | null,
) {
  if (edit) await api.accountTools.replacePhoto(edit)
  else await api.accountTools.removePhoto()
  const key = photoKey(id)
  await cache.cancelQueries({ queryKey: key })
  cache.setQueryData<Profile>(['workspace', 'profile'], (old) =>
    old?.id === id ? { ...old, has_photo: !!edit } : old,
  )
  if (edit) await cache.invalidateQueries({ queryKey: key })
  else cache.removeQueries({ queryKey: key })
}

export function PhotoSettings({
  name,
  edit,
  change,
}: {
  name: string
  edit: PhotoEdit
  change: (edit: PhotoEdit) => void
}) {
  const { profile } = useWorkspace()
  const saved = usePhoto()
  const [message, report] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const showSaved = edit === undefined && profile.has_photo
  const blob = edit || (showSaved && !saved.isError ? saved.data : undefined)
  return (
    <section className="settings-photo" aria-label="Фото профиля">
      <h4 className="sr-only">Фото профиля</h4>
      <div className="at-preview">
        {blob ? (
          <Photo blob={blob} alt={edit ? 'Предпросмотр фотографии' : ''} />
        ) : name && /\p{L}/u.test(name) ? (
          <Avatar name={name} />
        ) : (
          <UserRound size={32} />
        )}
      </div>
      <div>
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
            const error = photoError(selected)
            report(error)
            if (!error) change(selected)
          }}
        />
        <div className="at-row">
          <button type="button" className="btn" onClick={() => input.current?.click()}>
            <Camera size={18} />
            {edit || showSaved ? 'Выбрать другое фото' : 'Выбрать фото'}
          </button>
          {(profile.has_photo || edit) && (
            <button
              type="button"
              className="link"
              onClick={() => {
                report('')
                change(edit === undefined ? null : undefined)
              }}
            >
              {edit === undefined ? 'Удалить фото' : 'Отменить'}
            </button>
          )}
        </div>
        {message ? (
          <p role="alert">{message}</p>
        ) : (
          <small>
            {edit === null
              ? 'Фото удалится после сохранения'
              : (edit?.name ?? 'JPEG или PNG до 5 МБ')}
          </small>
        )}
        {showSaved && saved.isError && (
          <button className="link" type="button" onClick={() => void saved.refetch()}>
            Повторить загрузку фото
          </button>
        )}
      </div>
    </section>
  )
}

export function CloseAccount({ back }: { back: () => void }) {
  const { api } = useWorkspace()
  const cache = useQueryClient()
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
        <button type="button" className="link" disabled={command.pending} onClick={back}>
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
