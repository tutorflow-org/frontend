import { Link2, UserCheck } from 'lucide-react'
import type { Models } from '../../api/client'
import { clock, dateOf, pretty, timezoneLabel } from '../../shared/time'
import { Tag } from './Controls'

export type ConnectionState = Models['ConnectionView']['state']

// This display component only needs the public state and deadline.
type Props = Pick<Models['ConnectionView'], 'state' | 'expires_at'> & { zone: string }
export function ConnectionStatus({ state, expires_at, zone }: Props) {
  const connected = state === 'connected'
  const pending = state === 'pending'
  return (
    <div data-ui="student-connection" role="status" className="fl-connection">
      <Tag tone={connected ? 'mint' : pending ? 'blue' : 'neutral'}>
        {connected ? <UserCheck /> : <Link2 />}
        {connected ? 'Подключён' : pending ? 'Ожидает подключения' : 'Не приглашён'}
      </Tag>
      {pending && expires_at && (
        <small>
          Ссылка действует до {pretty(dateOf(expires_at, zone))}, {clock(expires_at, zone)}{' '}
          {timezoneLabel(expires_at, zone)}
        </small>
      )}
      {state === 'expired' && <small>Срок ссылки истёк</small>}
    </div>
  )
}
