import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Link2, UserCheck } from 'lucide-react'
import { Failure, type Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useCommand } from '../../shared/useCommand'
import { clock, dateOf, pretty, timezoneLabel } from '../../shared/time'
import { Confirm, Notice } from '../../ui/primitives'
import { expiredInvitation, invitationAddress } from './invitation'
import '../../styles/connections.css'

type Action = Models['ConnectionChange']['action']
type Connection = Models['ConnectionView']
const labels = {
  issue: 'Создать новую ссылку',
  revoke: 'Отозвать ссылку',
  disconnect: 'Отключить аккаунт',
}

export function StudentConnection({ student }: { student: Models['StudentView'] }) {
  const { api, profile, zone, now, notify, inviteLink } = useWorkspace()
  const key = ['workspace', 'connection', profile.id, student.id] as const
  const cache = useQueryClient()
  const cmd = useCommand()
  const [confirm, ask] = useState<{ action: Action; seen: Connection }>()
  const [fallback, showFallback] = useState<string>()
  const retry = useRef<{ id: string | null; action: Action; key: string } | undefined>(undefined)
  const connection = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api.connection(student.id, signal),
    refetchOnWindowFocus: 'always',
    refetchInterval: cmd.pending ? false : 15000,
    staleTime: 0,
    gcTime: 0,
  })
  const { data, refetch } = connection
  const expires = data?.state === 'pending' ? data.expires_at : null
  useEffect(() => {
    if (!expires) return
    const delay = Date.parse(expires) - Date.now()
    if (delay < 0) return
    const timer = setTimeout(() => void refetch(), delay + 30)
    return () => clearTimeout(timer)
  }, [expires, refetch])
  if (!data || connection.isError)
    return connection.isPending ? (
      <p role="status">Проверяем подключение…</p>
    ) : (
      <p role="alert">
        Не удалось проверить подключение.{' '}
        <button className="link" onClick={() => void refetch()}>
          Повторить
        </button>
      </p>
    )

  const connected = data.state === 'connected'
  const expired = data.state === 'expired' || expiredInvitation(expires, now)
  const pending = data.state === 'pending' && !expired
  const status = connected ? 'Подключён' : pending ? 'Ожидает подключения' : 'Не приглашён'
  const address =
    inviteLink ?? ((token: string) => invitationAddress(window.location.origin, token))
  const link = pending && data.token ? address(data.token) : ''
  // A relative invitation belongs to the in-memory landing demo only.
  const internal = (value: string) => value.startsWith('/join#')
  async function copy(address: string) {
    if (internal(address)) {
      notify('Приглашение готово. Откройте его от лица ученика.')
      return
    }
    try {
      await navigator.clipboard.writeText(address)
      showFallback(undefined)
      notify('Ссылка скопирована')
    } catch {
      showFallback(address)
    }
  }
  function apply(action: Action, seen: Connection) {
    ask(undefined)
    showFallback(undefined)
    void cmd.run(
      async () => {
        await cache.cancelQueries({ queryKey: key })
        const last = retry.current
        const request =
          last && last.action === action && last.id === seen.id
            ? last
            : { action, id: seen.id, key: crypto.randomUUID() }
        retry.current = request
        try {
          const result = await api.changeConnection(
            student.id,
            { action, expected_id: seen.id },
            request.key,
          )
          retry.current = undefined
          return result
        } catch (error) {
          if (error instanceof Failure && error.status < 500) retry.current = undefined
          await refetch()
          throw error
        }
      },
      (result) => {
        cache.setQueryData(key, result)
        for (const area of [
          'progress',
          'assessments',
          'materials',
          'homework',
          'notifications',
          'lessons',
          'lesson',
        ])
          void cache.invalidateQueries({ queryKey: ['workspace', area, profile.id] })
        if (action === 'issue' && seen.state === 'none' && result.token) {
          void copy(address(result.token))
          return
        }
        notify(
          action === 'issue'
            ? 'Ссылка создана'
            : action === 'disconnect'
              ? 'Аккаунт отключён'
              : 'Ссылка отозвана',
        )
      },
    )
  }
  const descriptions = {
    issue: 'Прежняя ссылка перестанет действовать. Передайте ученику новую ссылку.',
    revoke: 'Подключиться по этой ссылке больше не получится. Карточка и расписание сохранятся.',
    disconnect:
      'Профиль «' +
      confirm?.seen.student_name +
      '» потеряет доступ к занятиям по карточке «' +
      student.name +
      '». Ваша история останется. Для нового подключения понадобится новая ссылка.',
  }
  return (
    <section className="connection" data-ui="student-connection" aria-label="Подключение">
      <div className="connection-status" role="status">
        {connected ? <UserCheck size={18} /> : <Link2 size={18} />}
        <strong>{status}</strong>
      </div>
      {connected && <p>{data.student_name}</p>}
      {expired && <small>Срок ссылки истёк</small>}
      {pending && expires && (
        <small>
          Ссылка действует до{' '}
          {pretty(dateOf(expires, zone), { day: 'numeric', month: 'long', year: 'numeric' })},{' '}
          {clock(expires, zone)} {timezoneLabel(expires, zone)}
        </small>
      )}
      {pending &&
        link &&
        !student.archived_at &&
        (internal(link) ? (
          <Link className="btn" data-ui="open-invitation" to={link}>
            Открыть от лица ученика
          </Link>
        ) : (
          <>
            <button
              type="button"
              className="btn"
              disabled={cmd.pending}
              data-ui="copy-invitation"
              onClick={() => void copy(link)}
            >
              <Copy size={17} />
              Скопировать ссылку
            </button>
            {inviteLink && (
              <a className="link" data-ui="open-invitation" href={link}>
                Открыть от лица ученика
              </a>
            )}
            {fallback === link && (
              <label>
                Скопируйте ссылку вручную
                <input readOnly value={link} autoFocus onFocus={(event) => event.target.select()} />
              </label>
            )}
          </>
        ))}
      {!connected && !pending && !student.archived_at && (
        <button
          type="button"
          className="btn"
          disabled={cmd.pending}
          data-ui="issue-invitation"
          onClick={() => apply('issue', data)}
        >
          {expired ? labels.issue : inviteLink ? 'Пригласить ученика' : 'Скопировать ссылку'}
        </button>
      )}
      <div className="connection-tools">
        {(connected
          ? (['disconnect'] as const)
          : pending && !student.archived_at
            ? (['issue', 'revoke'] as const)
            : []
        ).map((action) => (
          <button
            type="button"
            key={action}
            className={'link' + (action !== 'issue' ? ' danger' : '')}
            disabled={cmd.pending}
            onClick={() => ask({ action, seen: data })}
          >
            {labels[action]}
          </button>
        ))}
      </div>
      <Notice error={cmd.error} />
      {confirm && (
        <Confirm
          title={labels[confirm.action] + '?'}
          body={descriptions[confirm.action]}
          ok={labels[confirm.action]}
          onNo={() => ask(undefined)}
          onYes={() => apply(confirm.action, confirm.seen)}
        />
      )}
    </section>
  )
}
