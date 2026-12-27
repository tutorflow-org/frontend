import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { api, workspaceApi, Failure, type Profile } from '../../api/client'
import { useCommand } from '../../shared/useCommand'
import { Avatar, Brand, Notice } from '../../ui/primitives'
import { Access } from '../accounts/Access'
import { announceSession } from '../accounts/useSession'
import { invitationToken } from './invitation'
import '../../styles/connections.css'

export function Invitation({
  profile,
  home = '/cabinet',
  tutorId,
  reload,
}: {
  home?: string
  tutorId?: string
  profile?: Profile
  reload: () => Promise<void>
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const token = invitationToken(location.hash)
  const [access, choose] = useState<'login' | 'signup'>()
  const [owner, bind] = useState(profile?.id)
  const [created, setCreated] = useState<string>()
  const [unavailable, setUnavailable] = useState(false)
  const cmd = useCommand()
  const invalidOwner = !!profile && owner !== profile.id
  const preview = useQuery({
    queryKey: ['invitation', location.key, profile?.id],
    queryFn: ({ signal }) =>
      api.previewInvitation(token!, profile?.role === 'student' ? profile.id : undefined, signal),
    enabled: !!token && !invalidOwner && !access && !created && !unavailable,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
  async function enter(id: string, connected = false) {
    await reload()
    await navigate(home, { replace: true, state: connected ? { connected: id } : null })
  }
  function accept(id: string, isNew: boolean) {
    if (!token) return
    if (isNew) {
      bind(id)
      choose(undefined)
      setCreated(id)
    }
    void cmd.run(
      async () => {
        try {
          return await workspaceApi(id).acceptInvitation(token)
        } catch (e) {
          if (e instanceof Failure && e.code === 'invitation_unavailable') return null
          throw e
        }
      },
      (result) => {
        if (!result) setUnavailable(true)
        else void enter(id, true)
      },
    )
  }
  if (invalidOwner) return <Navigate to={home} replace />
  if (access && !profile)
    return (
      <Access
        ready={reload}
        invitation={{
          step: access,
          token: preview.data && !unavailable ? token : null,
          onCreated: (id) => accept(id, true),
          onLogin: (id) => {
            bind(id)
            choose(undefined)
            void reload()
          },
          back: () => choose(undefined),
        }}
      />
    )
  const invalid =
    !token || unavailable || (preview.error instanceof Failure && preview.error.status === 404)
  const currentId = created || profile?.id
  const openCabinet = currentId && (
    <button className="btn dark" onClick={() => void enter(currentId)}>
      {created && unavailable ? 'Перейти в кабинет' : 'Открыть кабинет'}
    </button>
  )
  const wrongRole = profile?.role === 'tutor'
  const already = preview.data?.already_connected || cmd.error?.code === 'already_linked'
  return (
    <main className="access">
      <section className="auth-card" data-ui="invitation">
        <Brand />
        {invalid ? (
          <>
            <h1>{created ? 'Аккаунт создан' : 'Приглашение недоступно'}</h1>
            <p role="status">
              {created ? 'Аккаунт создан. ' : ''}Приглашение больше не действует. Попросите
              репетитора прислать новую ссылку.
            </p>
            {openCabinet || (
              <button className="btn dark" onClick={() => choose('login')}>
                Войти
              </button>
            )}
          </>
        ) : created ? (
          <>
            <h1>Аккаунт создан</h1>
            {cmd.error ? (
              <>
                <Notice error={cmd.error} />
                <button className="btn dark" onClick={() => accept(created, true)}>
                  Повторить подключение
                </button>
                {openCabinet}
              </>
            ) : (
              <p role="status">Подключаем к репетитору…</p>
            )}
          </>
        ) : preview.isError ? (
          <>
            <p role="alert">Не удалось проверить приглашение.</p>
            <button className="btn" onClick={() => void preview.refetch()}>
              Повторить
            </button>
            {openCabinet}
          </>
        ) : !preview.data ? (
          <p role="status">Проверяем приглашение…</p>
        ) : (
          <>
            <h1>{already ? 'Вы уже подключены' : 'Приглашение от репетитора'}</h1>
            <div className="identity">
              <Avatar personId={tutorId} name={preview.data.tutor_name} />
              <strong>{preview.data.tutor_name}</strong>
            </div>
            {wrongRole ? (
              <>
                <p>
                  Вы вошли как репетитор. Для подключения нужен аккаунт ученика. Войдите в него или
                  зарегистрируйтесь с другой почтой.
                </p>
                <button
                  className="btn"
                  disabled={cmd.pending}
                  onClick={() =>
                    void cmd.run(
                      () => workspaceApi(profile.id).logout(),
                      () => {
                        announceSession(null)
                        window.location.reload()
                      },
                    )
                  }
                >
                  Выйти и продолжить
                </button>
                {openCabinet}
              </>
            ) : profile ? (
              <>
                {!already && (
                  <>
                    <p>
                      Вы подключитесь как {profile.display_name}. Откроются текущие и будущие
                      занятия этого репетитора.
                    </p>
                    <button
                      className="btn dark"
                      disabled={cmd.pending}
                      onClick={() => accept(profile.id, false)}
                    >
                      Подключиться
                    </button>
                  </>
                )}
                {openCabinet}
              </>
            ) : (
              <>
                <p>Откройте расписание занятий в своём аккаунте ученика.</p>
                <button className="btn dark" onClick={() => choose('login')}>
                  Войти
                </button>
                <button className="btn" onClick={() => choose('signup')}>
                  Зарегистрироваться
                </button>
              </>
            )}
            {!already && <Notice error={cmd.error} />}
          </>
        )}
      </section>
    </main>
  )
}
