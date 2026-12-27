import { useState } from 'react'
import { UserCheck } from 'lucide-react'
import { MailPlus, Pair } from '../ui/fenloop/Marks'
import { Action, Face, Segments, EmptyState } from '../ui/fenloop/Controls'
import { ConnectionStatus, type ConnectionState } from '../ui/fenloop/ConnectionStatus'
import { useBook } from './state'
import { Guide, Title } from './common'
import { students, studentChoices, tutors, zone, invitationExpiry } from './model'
import flight from './assets/fennec-flight.webp'
import fin from './assets/fennec-faq.webp'

const options = [
  { id: 'none', label: 'Без ссылки' },
  { id: 'pending', label: 'Ожидание' },
  { id: 'expired', label: 'Срок истёк' },
  { id: 'connected', label: 'Подключение' },
] as const

export function Invitation({
  inside = false,
  recipient,
}: {
  inside?: boolean
  recipient?: string
}) {
  const { connectionFor, changeConnection, notify, show } = useBook()
  const [picked, choose] = useState(
    () =>
      studentChoices.find((s) => s.id === recipient)?.portrait ??
      studentChoices.find((s) => connectionFor(s.portrait) !== 'connected')?.portrait ??
      3,
  )
  const index = inside ? picked : 3
  const name = students[index]!
  const connection = connectionFor(index)
  const setConnection = (state: ConnectionState) => changeConnection(index, state)
  const pending = connection === 'pending'
  const connected = connection === 'connected'
  const unavailable = connection === 'expired'
  function change(state: ConnectionState) {
    setConnection(state)
    if (state === 'connected') notify('Ученик подключён в демоверсии')
  }
  return (
    <>
      {!inside && (
        <Title title="Приглашение" sub="Как меняется одна связь в двух кабинетах.">
          <Segments
            label="Этап подключения"
            options={options}
            value={connection}
            choose={setConnection}
          />
        </Title>
      )}
      <div className="bk-half bk-invites">
        <section className="bk-card bk-flow">
          {inside ? (
            <div className="fl-field">
              <label htmlFor="fp-recipient">Кого пригласить</label>
              <select
                id="fp-recipient"
                value={studentChoices[index]!.id}
                onChange={(e) =>
                  choose(studentChoices.find((s) => s.id === e.target.value)!.portrait)
                }
              >
                {studentChoices.map((s) => (
                  <option
                    key={s.id}
                    value={s.id}
                    disabled={connectionFor(s.portrait) === 'connected' && s.portrait !== index}
                  >
                    {s.name}
                    {connectionFor(s.portrait) === 'connected' ? ' (подключён)' : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <h3>У репетитора</h3>
          )}
          <div className="bk-well">
            <div className="bk-row">
              <Face name={name} portrait={index} />
              <strong>{name}</strong>
            </div>
            <ConnectionStatus
              state={connection}
              expires_at={pending ? invitationExpiry : null}
              zone={zone}
            />
          </div>
          <p>
            {connected
              ? 'Ученик видит текущие и будущие занятия. Стоимость и личные заметки доступны только вам.'
              : pending
                ? inside
                  ? 'Приглашение создано. Проверьте, как ученик увидит и примет его.'
                  : 'Передайте ссылку лично ученику. Повторное копирование сохранит прежний срок.'
                : 'Приглашение действует семь дней и подключает один аккаунт к выбранной карточке.'}
          </p>
          <div className="bk-row">
            {pending ? (
              <Action variant="outline" onClick={() => change('none')}>
                Отозвать ссылку
              </Action>
            ) : connected ? (
              <Action variant="quiet" onClick={() => show({ kind: 'student', index })}>
                Карточка ученика
              </Action>
            ) : (
              <Action onClick={() => change('pending')}>
                <MailPlus />
                {unavailable ? 'Создать новую ссылку' : 'Создать приглашение'}
              </Action>
            )}
          </div>
          {inside && (
            <small>
              Демоверсия. Приглашение работает только в этой вкладке. Сообщения ученику не
              отправляются.
            </small>
          )}
        </section>
        <section className="bk-card bk-flow" aria-live="polite">
          <h3>{inside ? 'Что увидит ученик' : 'У ученика'}</h3>
          {connection === 'none' || unavailable ? (
            <EmptyState
              art={<img src={unavailable ? fin : flight} alt="" />}
              title={unavailable ? 'Приглашение недоступно' : 'Пока нет приглашения'}
            >
              {unavailable
                ? 'Попросите репетитора прислать новую ссылку.'
                : inside
                  ? 'Создайте приглашение, чтобы посмотреть его здесь.'
                  : 'Откройте ссылку от репетитора в своём аккаунте ученика.'}
            </EmptyState>
          ) : (
            <>
              <div className="bk-well">
                <small>{connected ? 'Вы уже подключены' : 'Приглашение от репетитора'}</small>
                <div className="bk-row">
                  <Face name={tutors[0]!} />
                  <strong>{tutors[0]}</strong>
                </div>
              </div>
              {connected ? (
                <div className="bk-note-box" data-tone="mint">
                  <UserCheck size={19} />
                  Занятия Марии появились в вашем расписании. Остальные подключения сохранились.
                </div>
              ) : (
                <>
                  <p>
                    Вы подключитесь как {name}. В расписании появятся текущие и будущие занятия
                    этого репетитора.
                  </p>
                  <div>
                    <Action onClick={() => change('connected')}>
                      <Pair />
                      Подключиться
                    </Action>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>
      {!inside && (
        <Guide title="Подключение по ссылке — BR-002, BR-010">
          Попробуйте создать приглашение и принять его от лица Льва. Изменится и его карточка у
          репетитора. Срок ссылки — семь суток. Переключатель показывает разные этапы на тестовых
          данных. Реальная ссылка не создаётся.
        </Guide>
      )}
    </>
  )
}
