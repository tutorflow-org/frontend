import { useState } from 'react'
import { Link } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Inbox, PenLine, RefreshCw, ShieldCheck } from 'lucide-react'
import { Failure, type Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Heading, Notice, Sheet, useEditorExit } from '../../ui/primitives'
import { LoadError, Moment, useWrite } from './common'
import { isUuid, ticketStatus } from './model'
import { Accounts, Journal } from './Staff'

const size = 20
const ticketsKey = (id: string) => ['workspace', 'tickets', id] as const

function NewTicket({ close, created }: { close: () => void; created: (id: string) => void }) {
  const { api, profile, notify } = useWorkspace()
  const cache = useQueryClient()
  const write = useWrite()
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const [request, setRequest] = useState('')
  const valid = !request.trim() || isUuid(request.trim())
  const exit = useEditorExit(close)
  return (
    <Sheet
      title="Новое обращение"
      id="new-ticket"
      close={close}
      dirty={!!(subject || text || request)}
      isLeaving={exit.isLeaving}
    >
      <form
        className="sheet-body at-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid || !text.trim() || !subject.trim()) return
          const body = {
            subject: subject.trim(),
            text: text.trim(),
            request_id: request.trim() || null,
          }
          write.submit(
            body,
            (key) => api.accountTools.createTicket(body, key),
            (ticket) => {
              void cache.invalidateQueries({ queryKey: ticketsKey(profile.id) })
              notify('Обращение отправлено')
              exit.saved()
              created(ticket.id)
            },
          )
        }}
      >
        <fieldset disabled={write.pending} className="form-fields">
          <label>
            Тема
            <input
              required
              value={subject}
              maxLength={200}
              onChange={(event) => setSubject(event.target.value)}
              placeholder="Коротко о проблеме"
            />
          </label>
          <label>
            Сообщение
            <textarea
              required
              rows={6}
              maxLength={10000}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Что произошло и чего вы ожидали?"
            />
          </label>
          <p className="at-muted">Не указывайте пароли, коды входа и контакты учеников.</p>
          <label>
            Номер ошибки (необязательно)
            <input
              value={request}
              aria-invalid={!valid}
              onChange={(event) => setRequest(event.target.value)}
              placeholder="Идентификатор запроса"
            />
          </label>
          {!valid && (
            <p role="alert">Скопируйте идентификатор запроса целиком или оставьте поле пустым.</p>
          )}
          <Notice error={write.error} />
          <button
            type="submit"
            className="btn dark"
            disabled={!valid || !subject.trim() || !text.trim()}
          >
            {write.pending ? 'Отправляем…' : 'Отправить обращение'}
          </button>
        </fieldset>
      </form>
    </Sheet>
  )
}

function Conversation({ id, staff, close }: { id: string; staff: boolean; close: () => void }) {
  const { api, profile, notify } = useWorkspace()
  const cache = useQueryClient()
  const key = [...ticketsKey(profile.id), 'conversation', id]
  const ticket = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api.accountTools.ticket(id, signal),
    // Чтение сотрудником попадает в журнал. Повторять его автоматически нельзя.
    refetchOnWindowFocus: !staff,
    refetchInterval: staff ? false : 30000,
    refetchOnReconnect: !staff,
    gcTime: 0,
    retry: false,
  })
  const data = ticket.data
  const [text, setText] = useState('')
  const [finish, check] = useState(false)
  const write = useWrite()
  const blocked = ticket.error instanceof Failure && [403, 404].includes(ticket.error.status)
  return (
    <Sheet title="Обращение" id="ticket" close={close} dirty={!!text || finish}>
      <div className="sheet-body at-form">
        {ticket.isPending && <p role="status">Загружаем переписку…</p>}
        {ticket.error && <LoadError error={ticket.error} retry={() => void ticket.refetch()} />}
        {data && !blocked && (
          <>
            <div className="at-row">
              <h3>{data.subject}</h3>
              <span className="at-status">{ticketStatus(data.status)}</span>
              <button
                type="button"
                className="link"
                disabled={ticket.isFetching || write.pending}
                onClick={() => void ticket.refetch()}
              >
                <RefreshCw size={16} /> Обновить
              </button>
            </div>
            {staff && <p className="at-muted">Автор {data.owner}</p>}
            {data.request_id && <p className="at-muted">Запрос {data.request_id}</p>}
            <ol className="at-messages" aria-label="Переписка">
              {data.messages.map((message, index) => {
                const own = message.staff === (data.owner !== profile.id)
                return (
                  <li key={index} data-own={own}>
                    <div>
                      <strong>{own ? 'Вы' : message.staff ? 'Поддержка' : 'Автор'}</strong>{' '}
                      <Moment value={message.created_at} />
                    </div>
                    <p>{message.text}</p>
                  </li>
                )
              })}
            </ol>
            {data.status === 'closed' && (
              <p role="status">Обращение закрыто. Для другого вопроса создайте новое обращение.</p>
            )}
            {(data.status !== 'closed' || !!text) && (
              <form
                className="at-section"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (!text.trim() || data.status === 'closed' || ticket.isError) return
                  const body = { text: text.trim(), close: finish }
                  write.submit(
                    [id, body],
                    (token) => api.accountTools.reply(id, body, token),
                    () => {
                      setText('')
                      check(false)
                      notify(finish ? 'Обращение закрыто' : 'Ответ отправлен')
                      void cache.invalidateQueries({ queryKey: ticketsKey(profile.id) })
                    },
                  )
                }}
              >
                <label>
                  Ответ
                  <textarea
                    rows={4}
                    maxLength={10000}
                    required
                    readOnly={write.pending || data.status === 'closed'}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                  />
                </label>
                {data.status !== 'closed' && (
                  <>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={finish}
                        disabled={write.pending}
                        onChange={(event) => check(event.target.checked)}
                      />
                      Закрыть обращение после ответа
                    </label>
                    <button
                      type="submit"
                      className="btn dark"
                      disabled={!text.trim() || write.pending || ticket.isError}
                    >
                      {finish ? 'Отправить и закрыть' : 'Отправить ответ'}
                    </button>
                  </>
                )}
                <Notice error={write.error} />
                {write.error?.code === 'closed' && (
                  <button className="link" type="button" onClick={() => void ticket.refetch()}>
                    Проверить состояние обращения
                  </button>
                )}
              </form>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}

function TicketList({
  rows,
  show,
  offset,
  change,
  staff,
}: {
  rows: Models['TicketView'][]
  show: (id: string) => void
  offset: number
  change: (offset: number) => void
  staff: boolean
}) {
  return (
    <section className="card at-section" data-ui="ticket-list">
      <h2>{staff ? 'Очередь обращений' : 'Мои обращения'}</h2>
      {!rows.length && (
        <div className="at-empty">
          <Inbox size={30} />
          <p>
            {offset
              ? 'Других обращений нет'
              : staff
                ? 'В очереди пока нет обращений'
                : 'Здесь появятся ваши обращения и ответы поддержки.'}
          </p>
        </div>
      )}
      {rows.slice(0, size).map((ticket) => (
        <button
          key={ticket.id}
          data-ui="ticket-row"
          data-entity={ticket.id}
          className="at-ticket"
          type="button"
          onClick={() => show(ticket.id)}
        >
          <span>
            <strong>{ticket.subject}</strong>
            <Moment value={ticket.updated_at} />
          </span>
          <span className="at-status" data-status={ticket.status}>
            {ticketStatus(ticket.status)}
          </span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      ))}
      {(offset > 0 || rows.length > size) && (
        <div className="at-row">
          {offset > 0 && (
            <button className="btn" onClick={() => change(offset - size)}>
              Назад
            </button>
          )}
          {rows.length > size && (
            <button className="btn" onClick={() => change(offset + size)}>
              Дальше
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function Desk({ staff }: { staff: boolean }) {
  const { api, profile } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const [panel, show] = useState<string>()
  const [tab, select] = useState('queue')
  const role = '/' + profile.role + '/'
  const tickets = useQuery({
    queryKey: [...ticketsKey(profile.id), 'list', staff, offset],
    queryFn: ({ signal }) => api.accountTools.tickets(staff, offset, size + 1, signal),
    refetchOnWindowFocus: 'always',
    refetchInterval: 30000,
    gcTime: 0,
    retry: false,
  })
  const close = () => show(undefined)
  if (staff && tickets.error instanceof Failure && tickets.error.status === 403)
    return (
      <>
        <Heading title="Раздел для сотрудников" />
        <section className="card at-section">
          <p>У этого аккаунта нет доступа к очереди поддержки.</p>
          <Link to={role + 'support'} className="btn">
            Мои обращения
          </Link>
        </section>
      </>
    )
  return (
    <div className="at-desk">
      <Heading
        title={staff ? 'Администрирование' : 'Поддержка'}
        action={
          staff ? (
            <Link to={role + 'support'} className="btn">
              Мои обращения
            </Link>
          ) : (
            <button type="button" className="btn dark" onClick={() => show('new')}>
              <PenLine size={17} />
              Новое обращение
            </button>
          )
        }
      />
      {tickets.isPending && (
        <p role="status">{staff ? 'Проверяем права…' : 'Загружаем обращения…'}</p>
      )}
      {tickets.error && <LoadError error={tickets.error} retry={() => void tickets.refetch()} />}
      {tickets.data && !tickets.isError && (
        <>
          {staff && (
            <div className="at-row" role="group" aria-label="Разделы администрирования">
              {Object.entries({
                queue: 'Обращения',
                accounts: 'Аккаунты',
                actions: 'Журнал действий',
              }).map(([name, label]) => (
                <button
                  type="button"
                  className={'btn' + (tab === name ? ' dark' : '')}
                  key={name}
                  onClick={() => select(name)}
                  aria-pressed={tab === name}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {tab === 'queue' ? (
            <TicketList
              rows={tickets.data}
              show={show}
              offset={offset}
              change={setOffset}
              staff={staff}
            />
          ) : tab === 'accounts' ? (
            <Accounts />
          ) : (
            <Journal />
          )}
        </>
      )}
      {!staff && (
        <Link className="link at-staff-link" to={role + 'admin'}>
          <ShieldCheck size={18} />
          Вход для сотрудников
        </Link>
      )}
      {panel === 'new' ? (
        <NewTicket
          close={close}
          created={(id) => {
            setOffset(0)
            show(id)
          }}
        />
      ) : (
        panel && <Conversation id={panel} staff={staff} close={close} />
      )}
    </div>
  )
}

export function Support() {
  return <Desk staff={false} />
}
export function Admin() {
  return <Desk staff />
}
