import { useState } from 'react'
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  ArrowLeft,
  Plus,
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
  MailPlus,
} from '../ui/fenloop/Marks'
import { Horizon } from './Horizon'
import { People } from './People'
import { Action, DialogPanel, Face, Tag } from '../ui/fenloop/Controls'
import { useBook } from './state'
import { library } from './study'
import { type Role, dayLabel, students, today, tutors } from './model'
import { Finance, Homework } from './Activities'
import { Invitation } from './Invitation'
import { Calendar } from './Calendar'
import { Attention } from './Cabinets'
import { Home } from './Home'
import * as Dialog from '@radix-ui/react-dialog'
import { Bank, Materials } from './Teaching'
import logo from './assets/Fenloop.svg'
import darkLogo from './assets/Fenloop-dark.svg'
import reader from './assets/fennec-reader.webp'
import plane from './assets/fennec-flight.webp'
import mark from './assets/Fenloop-mark.svg'

const base = [
  { id: 'home', title: 'Главная', icon: Nest },
  { id: 'schedule', title: 'Расписание', icon: Almanac },
]
const navigation = {
  tutor: [
    ...base,
    { id: 'people', title: 'Ученики', icon: Pair },
    { id: 'work', title: 'Задания', icon: Folio },
    { id: 'bank', title: 'Банк заданий', icon: Leaves },
    { id: 'finance', title: 'Финансы', icon: Purse },
  ],
  student: [
    ...base,
    { id: 'work', title: 'Домашняя работа', icon: Folio },
    { id: 'materials', title: 'Материалы', icon: Pocket },
  ],
}
function Identity({ role }: { role: Role }) {
  const child = role === 'student'
  return (
    <>
      <Face name={child ? students[0]! : tutors[0]!} portrait={child ? 0 : undefined} />
      <span>
        <strong>{child ? students[0] : tutors[0]}</strong>
        <small>{child ? 'Ученик' : 'Репетитор'}</small>
      </span>
    </>
  )
}
export function DeskPanel({ type, role }: { type: 'profile' | 'inbox'; role: Role }) {
  const { show, reviewed, study, reset } = useBook()
  const child = role === 'student'
  const scope = '#' + role + '/'
  const feed = child
    ? [
        ['Расписание', '24 декабря два занятия пересекаются', 'schedule/2026-12-24'],
        ['Материалы', 'Памятка о дробях от Марии Волковой', 'materials'],
      ]
    : [
        [
          reviewed ? 'Работа проверена' : 'Соня Ким сдала работу',
          'Сочинение по русскому языку',
          'work',
        ],
        ['Занятия на завтра', 'Проверьте расписание на 24 декабря', 'schedule/2026-12-24'],
      ]
  return (
    <DialogPanel title={type === 'profile' ? 'Профиль' : 'Уведомления'} onClose={() => show(null)}>
      {type === 'profile' ? (
        <div className="bk-flow">
          <div className="bk-row fd-user">
            <Identity role={role} />
          </div>
          <div className="bk-well">
            <strong>Часовой пояс</strong>
            <small>Москва (UTC+3)</small>
          </div>
          {child && (
            <div className="bk-well">
              <strong>Подключённые репетиторы</strong>
              {tutors.map((name) => (
                <span key={name}>{name}</span>
              ))}
            </div>
          )}
          <Action variant="quiet" onClick={() => show({ kind: 'layout', role })}>
            Настроить главную
          </Action>
          <Tag tone="lilac">Демонстрационный кабинет</Tag>
          <p>
            Данные вымышлены. Время в примере — 14:15, 23 декабря. После перезагрузки изменения
            сбросятся.
          </p>
          <a className="bk-jump" href={child ? '#tutor/home' : '#student/home'}>
            Открыть кабинет {child ? 'репетитора' : 'ученика'} <ArrowUpRight size={18} />
          </a>
          <a className="bk-jump" href="#overview">
            Вернуться в дизайн-бук
          </a>
          <Action variant="outline" onClick={reset}>
            Сбросить примеры
          </Action>
        </div>
      ) : (
        <div className="bk-flow">
          {feed.map(([label, sub, path]) => (
            <a key={path} className="bk-task" onClick={() => show(null)} href={scope + path}>
              <span className="bk-icon" data-tone="blue">
                <Chime />
              </span>
              <span>
                <strong>{label}</strong>
                <small>{sub}</small>
              </span>
              <ChevronRight size={16} />
            </a>
          ))}
          <small>{study.seen.includes(role) ? 'Уведомления прочитаны' : 'Новые уведомления'}</small>
        </div>
      )}
    </DialogPanel>
  )
}

export function Desk({
  role,
  page,
  date,
  dark,
  toggle,
}: {
  role: Role
  page: string
  date?: string
  dark: boolean
  toggle: () => void
}) {
  const { show, study } = useBook()
  const child = role === 'student'
  const entries = navigation[role]
  const [more, setMore] = useState(false)
  const [short, setShort] = useState(false)
  const invite = !child && page === 'invite'
  const tasks = !child && page === 'attention'
  const section = entries.find((x) => x.id === (invite ? 'people' : page)) ?? entries[0]!
  const current = section.id
  const heading =
    tasks && date === 'marks'
      ? 'Занятия без отметки'
      : invite
        ? 'Приглашение'
        : tasks
          ? 'Требует внимания'
          : section.title
  const extras = child ? [] : entries.slice(3)
  const extraSelected = extras.some((item) => item.id === current)
  const root = '#' + role + '/'
  const links = entries.map(({ id, title, icon: Icon }) => (
    <a
      key={id}
      className={extras.some((link) => link.id === id) ? 'fd-extra' : undefined}
      title={title}
      aria-label={title}
      href={root + id}
      onClick={() => setMore(false)}
      aria-current={current === id ? 'page' : undefined}
    >
      <Icon aria-hidden />
      <span>{title}</span>
      {id === 'materials' && study.opened.length < library.length && (
        <i aria-label="Есть новые материалы" />
      )}
    </a>
  ))
  const roleTitle = child ? 'Вид репетитора' : 'Вид ученика'
  const meta = (
    <div className="fd-bar-end">
      <img alt="" className="fd-reader" src={child ? plane : reader} />
      <a
        href={'#' + role}
        title="Дизайн-бук"
        aria-label="Дизайн-бук"
        onClick={() => setMore(false)}
      >
        <Pile size={20} />
        <span>Дизайн-бук</span>
        <ArrowUpRight size={16} />
      </a>
      <a
        href={child ? '#tutor/home' : '#student/home'}
        title={roleTitle}
        aria-label={roleTitle}
        onClick={() => setMore(false)}
      >
        {child ? <Easel size={20} /> : <Scholar size={20} />}
        <span>{roleTitle}</span>
      </a>
    </div>
  )
  const resizeTitle = short ? 'Развернуть боковую панель' : 'Свернуть боковую панель'
  return (
    <div className="fd-app" data-role={role} data-short={short}>
      <Horizon />
      <aside className="fd-bar">
        <div className="fd-brand">
          <a className="fd-logo" href={root + 'home'}>
            <img className="fd-mark" alt="Fenloop" src={mark} />
            <img className="fd-word" alt="Fenloop" src={dark ? darkLogo : logo} />
          </a>
          <button
            className="fd-collapse"
            onClick={() => setShort(!short)}
            aria-pressed={short}
            aria-label={resizeTitle}
            title={resizeTitle}
          >
            {short ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
        </div>
        <nav aria-label="Меню кабинета">
          {links}
          {!child && (
            <button
              className="fd-more"
              aria-haspopup="dialog"
              aria-expanded={more}
              data-active={extraSelected}
              onClick={() => setMore(true)}
            >
              <Ellipsis />
              Ещё
            </button>
          )}
        </nav>
        {meta}
      </aside>
      <Dialog.Root open={more} onOpenChange={setMore}>
        <Dialog.Portal>
          <Dialog.Overlay className="fl-overlay" />
          <Dialog.Content className="fd-drawer" aria-describedby={undefined}>
            <div className="fd-brand">
              <Dialog.Title className="bk-hidden">Разделы кабинета</Dialog.Title>
              <a className="fd-logo" href={root + 'home'} onClick={() => setMore(false)}>
                <img alt="Fenloop" src={dark ? darkLogo : logo} />
              </a>
              <Dialog.Close className="fd-collapse" aria-label="Закрыть">
                <X size={21} />
              </Dialog.Close>
            </div>
            <nav aria-label="Все разделы">{links}</nav>
            {meta}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <div className="fd-body">
        <header className="fd-top">
          <div className="fd-top-inner">
            <button
              className="fd-menu"
              aria-label="Открыть боковое меню"
              aria-haspopup="dialog"
              aria-expanded={more}
              onClick={() => setMore(true)}
            >
              <Menu size={23} />
            </button>
            <a className="fd-small-logo" href={root + 'home'}>
              <img alt="Fenloop" src={dark ? darkLogo : logo} />
            </a>
            <a className="fd-calendar-link" href={root + 'schedule/' + today}>
              <Almanac size={21} />
              {dayLabel(today)} <span>14:15 МСК</span>
            </a>
            <div className="fd-tools">
              <button
                className="fd-switch"
                aria-label={dark ? 'Светлая тема' : 'Тёмная тема'}
                onClick={toggle}
              >
                {dark ? <Daylight /> : <Night />}
              </button>
              <button
                className="fd-switch"
                aria-label="Уведомления"
                onClick={() => {
                  show({ kind: 'inbox', role })
                  study.markSeen((v) => (v.includes(role) ? v : [...v, role]))
                }}
              >
                <Chime />
                {!study.seen.includes(role) && <i />}
              </button>
              <button
                className="fd-user"
                aria-label="Мой профиль"
                onClick={() => show({ kind: 'profile', role })}
              >
                <Identity role={role} />
                <ChevronDown size={16} />
              </button>
            </div>
          </div>
        </header>
        <main className="fd-content" key={page}>
          {(current !== 'home' || tasks) && current !== 'schedule' && (
            <div className="fd-subhead">
              <h1 id="book-title" tabIndex={-1}>
                {heading}
              </h1>
              {current === 'people' && !invite && (
                <a className="fh-launch" href="#tutor/invite" aria-label="Пригласить ученика">
                  <MailPlus size={21} />
                  <span>
                    Пригласить<span className="fd-long"> ученика</span>
                  </span>
                </a>
              )}
              {(invite || tasks) && (
                <a href={invite ? '#tutor/people' : '#tutor/home'} className="bk-jump">
                  <ArrowLeft size={17} />
                  {invite ? 'К ученикам' : 'На главную'}
                </a>
              )}
              {current === 'work' && !child && (
                <a href="#tutor/bank" className="fh-launch">
                  <Plus size={18} />
                  Собрать тест
                </a>
              )}
            </div>
          )}
          {invite ? (
            <Invitation key={date} inside recipient={date} />
          ) : tasks ? (
            <Attention role="tutor" inside state="ready" all marksOnly={date === 'marks'} />
          ) : current === 'home' ? (
            <Home role={role} focusDate={date} />
          ) : current === 'schedule' ? (
            <Calendar key={role + date} initial={date} inside />
          ) : current === 'finance' ? (
            <Finance key={date} inside showDue={date === 'due'} />
          ) : current === 'materials' ? (
            <Materials key={date} inside unreadOnly={date === 'unread'} />
          ) : current === 'people' ? (
            <People />
          ) : current === 'work' ? (
            <Homework key={date} inside pendingOnly={date === 'pending'} />
          ) : (
            <Bank inside />
          )}
        </main>
      </div>
    </div>
  )
}
