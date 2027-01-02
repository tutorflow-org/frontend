import { useState } from 'react'
import { Search } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useCommand } from '../../shared/useCommand'
import { Confirm, Notice } from '../../ui/primitives'
import { LoadError, Moment, useWrite } from './common'
import { isUuid } from './model'

type Action = Models['Intervention']['action']
const actions: Record<Action, { label: string; consequence: string }> = {
  block: {
    label: 'Заблокировать вход',
    consequence: 'Все сеансы будут завершены. До разблокировки войти в кабинет не получится.',
  },
  unblock: {
    label: 'Разблокировать вход',
    consequence: 'Пользователь снова сможет войти в кабинет.',
  },
  revoke_sessions: {
    label: 'Завершить все сеансы',
    consequence: 'Пользователю придётся заново войти на всех устройствах.',
  },
}

function Account({ initial }: { initial: Models['AccountView'] }) {
  const { profile, api, notify } = useWorkspace()
  const [blocked, setBlocked] = useState(initial.blocked)
  const [confirm, ask] = useState<Action>()
  const write = useWrite()
  function apply(action: Action) {
    ask(undefined)
    write.submit(
      [initial.id, action],
      (key) => api.accountTools.manage(initial.id, action, key),
      () => {
        if (action !== 'revoke_sessions') setBlocked(action === 'block')
        notify(
          action === 'block'
            ? 'Вход заблокирован'
            : action === 'unblock'
              ? 'Вход разблокирован'
              : 'Сеансы завершены',
        )
      },
    )
  }
  const options: Action[] = [blocked ? 'unblock' : 'block', 'revoke_sessions']
  return (
    <section className="at-section" aria-label="Найденный аккаунт">
      <h3>{initial.email}</h3>
      <dl className="at-facts">
        <dt>Идентификатор</dt>
        <dd>{initial.id}</dd>
        <dt>Роль</dt>
        <dd>{initial.role === 'tutor' ? 'Репетитор' : 'Ученик'}</dd>
        <dt>Вход</dt>
        <dd>{blocked ? 'Заблокирован' : 'Разрешён'}</dd>
        <dt>Файлы</dt>
        <dd>{initial.bytes_used.toLocaleString('ru-RU')} байт</dd>
      </dl>
      {initial.id === profile.id ? (
        <p>Менять доступ к своему аккаунту нельзя.</p>
      ) : (
        <div className="at-row">
          {options.map((action) => (
            <button
              key={action}
              type="button"
              className={'btn' + (action === 'block' ? ' danger' : '')}
              disabled={write.pending}
              onClick={() => ask(action)}
            >
              {actions[action].label}
            </button>
          ))}
        </div>
      )}
      <Notice error={write.error} />
      {confirm && (
        <Confirm
          title={actions[confirm].label + '?'}
          body={initial.email + '. ' + actions[confirm].consequence}
          ok={actions[confirm].label}
          onNo={() => ask(undefined)}
          onYes={() => apply(confirm)}
        />
      )}
    </section>
  )
}

export function Accounts() {
  const { api } = useWorkspace()
  const [account, setAccount] = useState<Models['AccountView']>()
  const [query, search] = useState('')
  const lookup = useCommand()
  const value = query.trim()
  const valid = isUuid(value) || /^[^\s@]+@[^\s@]+$/.test(value)
  return (
    <section className="card at-section">
      <h2>Поиск аккаунта</h2>
      <p className="at-muted">Поиск и изменения доступа записываются в журнал.</p>
      <form
        className="at-row"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) return
          setAccount(undefined)
          void lookup.run(() => api.accountTools.lookup(value), setAccount)
        }}
      >
        <label>
          Точная почта или идентификатор аккаунта
          <input
            required
            autoComplete="off"
            disabled={lookup.pending}
            value={query}
            onChange={(event) => {
              search(event.target.value)
              setAccount(undefined)
              lookup.clear()
            }}
          />
        </label>
        <button className="btn dark" type="submit" disabled={!valid || lookup.pending}>
          <Search size={18} />
          {lookup.pending ? 'Ищем…' : 'Найти'}
        </button>
      </form>
      <Notice error={lookup.error} />
      {account && <Account initial={account} />}
    </section>
  )
}

const labels: Record<string, string> = {
  read_ticket: 'Просмотр обращения',
  reply_ticket: 'Ответ на обращение',
  close_ticket: 'Закрытие обращения',
  lookup: 'Поиск аккаунта',
  block: 'Блокировка входа',
  unblock: 'Разблокировка входа',
  revoke_sessions: 'Завершение сеансов',
}
const limit = 20
export function Journal() {
  const { profile, api } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const log = useQuery({
    queryKey: ['workspace', 'staff-actions', profile.id, offset],
    queryFn: ({ signal }) => api.accountTools.actions(offset, limit + 1, signal),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  })
  return (
    <section className="card at-section">
      <div className="at-row">
        <h2>Журнал действий</h2>
        <button
          type="button"
          className="link"
          disabled={log.isFetching}
          onClick={() => void log.refetch()}
        >
          Обновить
        </button>
      </div>
      {log.isPending ? (
        <p role="status">Загружаем журнал…</p>
      ) : log.error ? (
        <LoadError error={log.error} retry={() => void log.refetch()} />
      ) : log.data?.length ? (
        log.data.slice(0, limit).map((entry, index) => (
          <article key={index} className="at-record">
            <div className="at-row">
              <strong>{labels[entry.kind] ?? 'Действие сотрудника'}</strong>
              <Moment value={entry.occurred_at} />
            </div>
            <dl className="at-facts">
              <dt>Сотрудник</dt>
              <dd>{entry.actor}</dd>
              <dt>{entry.kind.endsWith('_ticket') ? 'Обращение' : 'Аккаунт'}</dt>
              <dd>{entry.target}</dd>
            </dl>
          </article>
        ))
      ) : (
        <p>Записей пока нет.</p>
      )}
      <div className="at-row">
        {offset > 0 && (
          <button className="btn" type="button" onClick={() => setOffset(offset - limit)}>
            Назад
          </button>
        )}
        {!!log.data && log.data.length > limit && (
          <button className="btn" type="button" onClick={() => setOffset(offset + limit)}>
            Дальше
          </button>
        )}
      </div>
    </section>
  )
}
