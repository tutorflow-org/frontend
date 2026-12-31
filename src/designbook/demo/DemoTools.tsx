import { useState, useContext } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { RotateCcw } from 'lucide-react'
import { useWorkspace } from '../../shared/workspace'
import { useBook } from '../state'
import { Theme, Navigation } from './Navigation'
import { simulate } from './transport'
import {
  account,
  chooseAccount,
  code,
  newProfile,
  read,
  samplePassword,
  save,
  seed,
  student,
  tutor,
  uid,
} from './store'
import { clearPending } from './accounts'

export function DemoNavigation() {
  return <Navigation tools={Tools} />
}

function Tools({ close }: { close: () => void }) {
  const { profile, notify } = useWorkspace(),
    { reset } = useBook()
  const { refresh } = useContext(Theme)
  const navigate = useNavigate()
  const [confirm, ask] = useState(false)
  const cache = useQueryClient()
  const db = read()
  function switchTo(id: string) {
    const other = account(read(), id).profile.role
    chooseAccount(id)
    close()
    void navigate('/' + other + '/home')
    refresh()
  }
  function empty() {
    const db = read()
    const p = newProfile(profile.role, '')
    db.accounts.push({ profile: p, email: 'demo-' + uid().slice(0, 6) + '@example.test' })
    save(db)
    switchTo(p.id)
  }
  if (confirm)
    return (
      <>
        <p>
          Все изменения в этой демоверсии будут удалены. Вернуть исходное расписание и учебные
          примеры?
        </p>
        <button
          className="btn dark"
          onClick={() => {
            simulate(undefined)
            clearPending()
            save(seed())
            reset()
            close()
            void navigate('/tutor/home')
            refresh()
          }}
        >
          Восстановить примеры
        </button>
        <button className="btn" onClick={() => ask(false)}>
          Отмена
        </button>
      </>
    )
  return (
    <>
      <p>Данные хранятся в этом браузере. Вводите только вымышленные контакты и пароли.</p>
      <p>
        Код подтверждения — <b>{code}</b>. Начальный пароль примеров — <b>{samplePassword}</b>.
      </p>
      <Link to="/access" className="btn dark">
        Вход и регистрация
      </Link>
      <label>
        Демоаккаунт
        <select value={profile.id} onChange={(e) => switchTo(e.target.value)}>
          {db.accounts.map((a) => (
            <option key={a.profile.id} value={a.profile.id}>
              {a.profile.role === 'student' ? 'Ученик' : 'Репетитор'} — {a.profile.display_name} (
              {a.email})
            </option>
          ))}
        </select>
      </label>
      <button className="btn" onClick={empty}>
        Открыть пустой кабинет
      </button>
      <button
        className="btn"
        onClick={() => switchTo(profile.role === 'student' ? student : tutor)}
      >
        Вернуться к исходному аккаунту
      </button>
      <h3>Проверка состояний</h3>
      <button
        className="btn"
        onClick={() => {
          close()
          simulate('slow')
          cache.resetQueries({
            queryKey: ['workspace'],
            predicate: (q) => q.queryKey[1] !== 'profile',
          })
        }}
      >
        Медленная загрузка
      </button>
      <button
        className="btn"
        onClick={() => {
          close()
          simulate('read')
          cache.resetQueries({
            queryKey: ['workspace'],
            predicate: (q) => q.queryKey[1] !== 'profile',
          })
        }}
      >
        Ошибка загрузки
      </button>
      <button
        className="btn"
        onClick={() => {
          close()
          simulate('write')
          notify('Следующее сохранение потребует повтора')
        }}
      >
        Сбой при сохранении
      </button>
      <button
        className="btn"
        onClick={() => {
          close()
          simulate('receipt')
          notify('Следующую запись проверим по квитанции')
        }}
      >
        Потеря ответа после записи
      </button>
      <button
        className="btn"
        onClick={() => {
          close()
          simulate('expired')
          notify('Следующее сохранение потребует повторного входа')
        }}
      >
        Истечение сеанса
      </button>
      <button className="link danger" onClick={() => ask(true)}>
        <RotateCcw />
        Сбросить демоданные
      </button>
    </>
  )
}
