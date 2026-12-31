import { useInbox } from '../../features/notifications/Notifications'
import { AccountPhoto } from '../../features/accountTools/AccountTools'
import { LifeBuoy } from 'lucide-react'
import { useLive } from '../../learning/context'
import { createContext, useContext, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowUpRight,
  ChevronDown,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  RotateCcw,
  LogOut,
  Check,
  SlidersHorizontal,
} from 'lucide-react'
import {
  Nest,
  Almanac,
  Pair,
  Folio,
  Leaves,
  Purse,
  Pocket,
  Chime,
  Night,
  Daylight,
  Pile,
  Scholar,
  Easel,
} from '../../ui/fenloop/Marks'
import { Avatar } from '../../ui/primitives'
import { DialogPanel } from '../../ui/fenloop/Controls'
import { useWorkspace } from '../../shared/workspace'
import { cap, pretty, clock, timezoneLabel } from '../../shared/time'
import { useBook } from '../state'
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
  showcase,
  student,
  tutor,
  uid,
} from './store'
import { clearPending } from './accounts'
import logo from '../assets/Fenloop.svg'
import darkLogo from '../assets/Fenloop-dark.svg'
import mark from '../assets/Fenloop-mark.svg'
import * as Dialog from '@radix-ui/react-dialog'

export const Theme = createContext({ dark: false, toggle: () => {}, refresh: () => {} })
export const inviteFor = (token: string) =>
  showcase ? '/join#' + token : location.href.split('#')[0] + '#/join#' + token
const base = [
  { id: 'home', label: 'Главная', Icon: Nest },
  { id: 'schedule', label: 'Расписание', Icon: Almanac },
]
const work = { id: 'work', label: 'Задания', Icon: Folio }
const menus = {
  tutor: [
    ...base,
    { id: 'people', label: 'Ученики', Icon: Pair },
    work,
    { id: 'bank', label: 'Банк заданий', Icon: Leaves },
    { id: 'finance', label: 'Финансы', Icon: Purse },
  ],
  student: [
    ...base,
    { ...work, label: 'Домашняя работа' },
    { id: 'materials', label: 'Материалы', Icon: Pocket },
  ],
}
function InboxLink({ prefix }: { prefix: string }) {
  const inbox = useInbox(true, 0, 1)
  const count = inbox.data?.unread
  return (
    <Link
      className="v-icon"
      to={prefix + 'notifications?unread=1'}
      aria-label={count ? 'Уведомления, непрочитанных ' + count : 'Уведомления'}
    >
      <Chime />
      {!!count && <i />}
    </Link>
  )
}
export function Navigation() {
  const { profile, zone, now, today, open, lessons, logout } = useWorkspace()
  const live = useLive()
  const { dark, toggle } = useContext(Theme)
  const { pathname, state } = useLocation()
  const { study, show } = useBook()
  const [compact, fold] = useState(false),
    [mobile, drawer] = useState(false)
  const [panel, pick] = useState<'tools' | 'profile' | 'notifications'>()
  const navigate = useNavigate()
  const child = profile.role === 'student',
    prefix = '/' + profile.role + '/'
  const entries = live
    ? [
        ...menus[profile.role],
        child
          ? { id: 'tests', label: 'Тесты', Icon: Leaves }
          : { id: 'materials', label: 'Материалы', Icon: Pocket },
        { id: 'progress', label: child ? 'Мой прогресс' : 'Прогресс', Icon: Pile },
      ]
    : menus[profile.role]
  const section = pathname.split('/')[2]
  const active = section === 'students' ? 'people' : section === 'attention' ? 'home' : section
  const instant = new Date(now).toISOString()
  const tz = zone === 'Europe/Moscow' ? 'МСК' : timezoneLabel(instant, zone)
  const title =
    section === 'support'
      ? 'Поддержка'
      : section === 'admin'
        ? 'Администрирование'
        : section === 'notifications'
          ? 'Уведомления'
          : section === 'attention'
            ? 'Требует внимания'
            : entries.find((item) => item.id === active)?.label
  const [welcome, hide] = useState(state?.connected === profile.id)
  const [previous, remember] = useState(pathname)
  if (previous !== pathname) {
    remember(pathname)
    drawer(false)
    pick(undefined)
    hide(false)
  }
  useEffect(() => {
    document.title = (title || 'Кабинет') + ' — Fenloop'
  }, [title])
  useEffect(() => {
    document.documentElement.toggleAttribute('data-smallnav', compact)
    return () => document.documentElement.removeAttribute('data-smallnav')
  }, [compact])
  const brand = (
    <Link to={prefix + 'home'} className="v-logo" aria-label="Fenloop">
      <img alt="Fenloop" src={compact && !mobile ? mark : dark ? darkLogo : logo} />
    </Link>
  )
  const other = child ? 'tutor' : 'student',
    Other = child ? Easel : Scholar
  function menu(small: boolean) {
    return (
      <>
        <div className="v-brand">
          {brand}
          <button
            className="v-icon"
            aria-label={small ? 'Закрыть меню' : compact ? 'Развернуть меню' : 'Свернуть меню'}
            onClick={() => (small ? drawer(false) : fold(!compact))}
          >
            {small ? <X /> : compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
        </div>
        <nav aria-label="Разделы" className="v-nav">
          {entries.map(({ id, label, Icon }) => (
            <Link
              key={id}
              onClick={() => drawer(false)}
              to={prefix + id}
              aria-label={label}
              title={label}
              aria-current={active === id ? 'page' : undefined}
            >
              <Icon />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="v-foot v-nav">
          {live && (
            <Link
              to={prefix + 'support'}
              aria-label="Поддержка"
              title="Поддержка"
              aria-current={section === 'support' ? 'page' : undefined}
              onClick={() => drawer(false)}
            >
              <LifeBuoy />
              <span>Поддержка</span>
            </Link>
          )}
          <button
            aria-label="Настройки"
            title="Настройки"
            onClick={() => {
              drawer(false)
              open('settings')
            }}
          >
            <Settings2 />
            <span>Настройки</span>
          </button>
          {!live && !showcase && (
            <>
              {' '}
              <button
                aria-label="Деморежим"
                title="Деморежим"
                onClick={() => {
                  drawer(false)
                  pick('tools')
                }}
              >
                <SlidersHorizontal />
                <span>Деморежим</span>
              </button>
              <Link to="/overview" title="Дизайн-бук" aria-label="Дизайн-бук">
                <Pile />
                <span>Дизайн-бук</span>
                <ArrowUpRight size={17} />
              </Link>
              <Link
                to={'/' + other + '/home'}
                title={child ? 'Вид репетитора' : 'Вид ученика'}
                aria-label={child ? 'Вид репетитора' : 'Вид ученика'}
                className="v-role"
              >
                <Other />
                <span>Вид {child ? 'репетитора' : 'ученика'}</span>
              </Link>
            </>
          )}
        </div>
      </>
    )
  }
  return (
    <>
      <aside className="v-side" data-ui="navigation">
        {menu(false)}
      </aside>
      <header className="v-top">
        <button
          className="v-icon v-hamb"
          aria-label="Открыть боковое меню"
          onClick={() => drawer(true)}
        >
          <Menu />
        </button>
        <Link className="v-small-logo" to={prefix + 'home'}>
          <img alt="Fenloop" src={dark ? darkLogo : logo} />
        </Link>
        <Link className="v-date" to={prefix + 'schedule?view=day&day=' + today}>
          <Almanac size={21} />
          {cap(pretty(today, { weekday: 'long', day: 'numeric', month: 'long' }))}
          <span>
            {clock(instant, zone)} {tz}
          </span>
        </Link>
        <div className="v-tools">
          <button
            className="v-icon"
            aria-label={dark ? 'Светлая тема' : 'Тёмная тема'}
            onClick={toggle}
          >
            {dark ? <Daylight /> : <Night />}
          </button>
          {live ? (
            <InboxLink prefix={prefix} />
          ) : (
            <button
              className="v-icon"
              aria-label="Уведомления"
              onClick={() => {
                pick('notifications')
                study.markSeen((v) => (v.includes(profile.role) ? v : [...v, profile.role]))
              }}
            >
              <Chime />
              {!study.seen.includes(profile.role) && <i />}
            </button>
          )}
          <button
            className="v-account"
            aria-label={'Меню профиля, ' + profile.display_name}
            onClick={() => pick('profile')}
          >
            {live ? (
              <AccountPhoto
                fallback={<Avatar name={profile.display_name} personId={profile.id} />}
              />
            ) : (
              <Avatar name={profile.display_name} personId={profile.id} />
            )}
            <span>
              <b>{profile.display_name}</b>
              <small>{child ? 'Ученик' : 'Репетитор'}</small>
            </span>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      {welcome && (
        <button className="toast" onClick={() => hide(false)}>
          <Check size={18} />
          Вы подключены <X size={16} />
        </button>
      )}
      <Dialog.Root open={mobile} onOpenChange={drawer}>
        <Dialog.Portal>
          <Dialog.Overlay className="fl-overlay" />
          <Dialog.Content className="v-drawer" aria-describedby={undefined}>
            <Dialog.Title className="sr-only">Меню кабинета</Dialog.Title>
            {menu(true)}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {panel && (
        <DialogPanel
          title={panel === 'tools' ? 'Деморежим' : panel === 'profile' ? 'Профиль' : 'Уведомления'}
          onClose={() => pick(undefined)}
        >
          <div className="v-panel">
            {panel === 'tools' ? (
              <Tools close={() => pick(undefined)} />
            ) : panel === 'profile' ? (
              <>
                <div className="person">
                  <Avatar name={profile.display_name} personId={profile.id} />
                  <h3>{profile.display_name}</h3>
                </div>
                <p>
                  {!live && !showcase && (
                    <>
                      {account(read(), profile.id).email}
                      <br />
                    </>
                  )}
                  {zone}, {tz}
                </p>
                <button
                  className="btn dark"
                  onClick={() => {
                    pick(undefined)
                    open('settings')
                  }}
                >
                  Настройки профиля
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    pick(undefined)
                    show({ kind: 'layout', role: profile.role })
                  }}
                >
                  Настроить главную
                </button>
                {showcase ? (
                  <Link to={'/' + other + '/home'} className="btn">
                    Вид {child ? 'репетитора' : 'ученика'}
                  </Link>
                ) : live ? (
                  <button className="link" onClick={logout}>
                    <LogOut /> Выйти
                  </button>
                ) : (
                  <>
                    <button className="btn" onClick={() => pick('tools')}>
                      Управление деморежимом
                    </button>
                    <Link to={'/' + other + '/home'} className="btn">
                      Вид {child ? 'репетитора' : 'ученика'}
                    </Link>
                    <button
                      className="link"
                      onClick={() => {
                        pick(undefined)
                        void navigate('/access')
                      }}
                    >
                      <LogOut /> Войти в другой аккаунт
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                {child ? (
                  <>
                    <Link className="btn" to={prefix + 'schedule'}>
                      Моё расписание
                    </Link>
                    <Link className="btn" to={prefix + 'work'}>
                      Домашняя работа
                    </Link>
                  </>
                ) : (
                  <>
                    <Link className="btn" to={prefix + 'attention'}>
                      Проверить дела
                    </Link>
                    {lessons
                      .filter(
                        (l) =>
                          l.requires_mark || (l.status === 'completed' && !l.paid_on && l.price),
                      )
                      .slice(0, 5)
                      .map((l) => (
                        <button
                          className="btn"
                          key={l.id}
                          onClick={() => {
                            pick(undefined)
                            open('lesson', { id: l.id })
                          }}
                        >
                          {l.student_name}, {l.requires_mark ? 'проведение' : 'оплата'}
                        </button>
                      ))}
                  </>
                )}
                <p>Уведомления прочитаны</p>
              </>
            )}
          </div>
        </DialogPanel>
      )}
    </>
  )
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
