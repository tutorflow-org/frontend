import tasks from './demo/tasks.css?inline'
import { useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import * as Dialog from '@radix-ui/react-dialog'
import {
  ArrowUpRight,
  ListChecks,
  BookOpen,
  ChevronRight,
  Shapes,
  Download,
  Image as Picture,
  Layers3,
  LayoutGrid,
  Menu,
  Palette,
  RotateCcw,
  X,
} from 'lucide-react'
import {
  Pocket,
  Leaves,
  Almanac,
  Folio,
  Scholar,
  MailPlus,
  Night,
  Easel,
  Loupe,
  Daylight,
  Purse,
} from '../ui/fenloop/Marks'
import { DialogPanel } from '../ui/fenloop/Controls'
import { Session, useBook } from './state'
import { Cabinet, Overview, Tasks } from './Cabinets'
import { Calendar } from './Calendar'
import { Invitation } from './Invitation'
import { Finance, Homework } from './Activities'
import { Foundation, Kit, States, Graphics, References, downloadTokens } from './Library'
import { Demo } from './demo/Demo'
import { createHashRouter, RouterProvider, useLocation } from 'react-router'
import { installDemo } from './demo/transport'
import { WorkbenchKit } from './demo/WorkbenchKit'
import { questions, library } from './study'
import { Bank, Materials, norm } from './Teaching'
import { Quality } from './Quality'
import { Details } from './Details'
import logo from './assets/Fenloop.svg'
import darkLogo from './assets/Fenloop-dark.svg'
import '../styles/tokens.css'
import './book.css'
import './mobile.css'
import './studio.css'
import './desk.css'
import './home.css'

const groups = [
  {
    name: 'Дизайн-система',
    pages: [
      {
        id: 'overview',
        name: 'Обзор',
        icon: LayoutGrid,
        keywords: 'главная начало фин дизайн бук',
      },
      {
        id: 'foundation',
        name: 'Основы стиля',
        icon: Palette,
        keywords: 'стили цвета шрифты типографика контраст токены тени отступы скругление css',
      },
      {
        id: 'components',
        name: 'Компоненты',
        icon: Shapes,
        keywords:
          'кнопки поля ввод форма статусы бейджи аватары карточка занятия переключатели поиск ученика шаблоны комментарии вкладки',
      },
      {
        id: 'states',
        name: 'Состояния',
        icon: Layers3,
        keywords: 'пусто загрузка ошибка доступность анимация фокус диалог',
      },
      {
        id: 'graphics',
        name: 'Графика',
        icon: Picture,
        keywords: 'иллюстрации фенек фин логотип иконки 3d феник маскот',
      },
    ],
  },
  {
    name: 'Кабинеты',
    pages: [
      {
        id: 'workbench',
        name: 'Рабочие сценарии',
        icon: Layers3,
        keywords: 'вход код оплаты серии повторения архив профиль',
      },
      {
        id: 'tutor',
        name: 'Репетитор',
        icon: Easel,
        keywords: 'преподаватель план сегодня ученики внимание',
      },
      {
        id: 'student',
        name: 'Ученик',
        icon: Scholar,
        keywords: 'занятия учителя материалы',
      },
    ],
  },
  {
    name: 'Сценарии',
    pages: [
      {
        id: 'schedule',
        name: 'Расписание',
        icon: Almanac,
        keywords: 'календарь задачи неделя время месяц урок занятие перенос пересечение',
      },
      {
        id: 'work',
        name: 'Домашняя работа',
        icon: Folio,
        keywords:
          'задания проверка оценка решение материалы тест домашка проверка ответы черновик оценка баллы комментарии',
      },
      {
        id: 'bank',
        name: 'Банк заданий',
        icon: Leaves,
        keywords: 'вопросы тест ключи печать PDF выдать работа назначить ученику черновик формулы',
      },
      {
        id: 'materials',
        name: 'Материалы',
        icon: Pocket,
        keywords: 'конспект предмет папка закладки избранное',
      },
      { id: 'finance', name: 'Финансы', icon: Purse, keywords: 'деньги оплаты рубли стоимость' },
      {
        id: 'invite',
        name: 'Приглашение',
        icon: MailPlus,
        keywords: 'ссылка подключение ученик срок связь аккаунт',
      },
    ],
  },
  {
    name: 'Справка',
    pages: [
      {
        id: 'checks',
        name: 'Проверка экрана',
        icon: ListChecks,
        keywords:
          'чек лист передача сравнение как лучше примеры доступность контраст клавиши формулы markdown katex редактор чек-листы',
      },
      {
        id: 'resources',
        name: 'Ресурсы',
        icon: BookOpen,
        keywords: 'библиотеки документация код внедрение лицензии источники токены ссылки',
      },
    ],
  },
]
const pages = groups.map((g) => g.pages).flat()
const route = () => location.hash.replace(/^#\/?/, '').split(/[?#]/)[0]!.split('/')
function initialTheme() {
  try {
    return localStorage.getItem('fenloop-book-theme') === 'dark'
  } catch {
    return false
  }
}
const sources = import.meta.glob(['./*.tsx', '!./main.tsx', '!./state.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>
// Search each page's own copy, including the text of the sample materials and questions.
function copyFrom(file: string, from?: string, to?: string) {
  const source = sources['./' + file + '.tsx'] ?? ''
  const start = from ? source.indexOf(from) : 0
  const stop = to ? source.indexOf(to) : source.length
  return (
    source
      .slice(Math.max(start, 0), stop < 0 ? undefined : stop)
      .match(/[А-Яа-яёЁ][А-Яа-яёЁ ,–.\d-]*/gu)
      ?.join(' ') ?? ''
  )
}
const sectionText: Record<string, string> = {
  overview:
    copyFrom('Cabinets', 'function Cover', 'function LessonList') +
    ' ' +
    copyFrom('Cabinets', 'function Overview', 'function Cabinet'),
  foundation: copyFrom('Library', undefined, 'const storyStates'),
  components:
    copyFrom('Library', 'const storyStates', 'function States') +
    ' ' +
    copyFrom('Details', 'function Planner', 'function WorkPanel'),
  states: copyFrom('Library', 'function States', 'const artList') + ' ' + copyFrom('common'),
  graphics: copyFrom('Library', 'const artList', 'const links'),
  tutor:
    copyFrom('People') +
    ' ' +
    copyFrom('Home') +
    ' ' +
    copyFrom('Desk') +
    ' ' +
    copyFrom('Cabinets', 'function Agenda', 'function HomeworkRows'),
  student: copyFrom('Desk') + ' ' + copyFrom('Cabinets', 'function HomeworkRows', 'function Tasks'),
  schedule: copyFrom('WeekGrid') + ' ' + copyFrom('Calendar') + ' ' + copyFrom('Move'),
  work: copyFrom('Assessment') + ' ' + copyFrom('Activities', undefined, 'function Finance'),
  bank:
    copyFrom('Teaching', 'function PrintView') +
    ' ' +
    questions.map((q) => q.topic + ' ' + q.stem).join(' '),
  materials:
    copyFrom('Teaching', 'function Materials', 'function AssignedRows') +
    ' ' +
    library.map((m) => [m.title, m.subject, m.author, m.content].join(' ')).join(' '),
  finance: copyFrom('Activities', 'function Finance'),
  invite: copyFrom('Invitation'),
  checks: copyFrom('Quality'),
  resources: copyFrom('Library', 'const links'),
}
const index = pages.map((page) => ({
  page,
  title: norm(page.name),
  tags: norm(page.keywords),
  text: norm(sectionText[page.id] ?? ''),
}))
function Finder() {
  const { show } = useBook()
  const [query, update] = useState('')
  const words = norm(query).split(/\s+/).filter(Boolean)
  const hits = index
    .map(({ page, title, tags, text }) => {
      const rank = words.map((word) =>
        title.includes(word) ? 5 : tags.includes(word) ? 2 : text.includes(word) ? 1 : 0,
      )
      return { page, rank: rank.includes(0) ? -1 : rank.reduce<number>((a, b) => a + b, 0) }
    })
    .filter((hit) => hit.rank >= 0)
    .sort((a, b) => b.rank - a.rank)
    .map((hit) => hit.page)
  return (
    <DialogPanel compact title="Поиск по дизайн-буку" onClose={() => show(null)}>
      <label className="bk-find">
        <Loupe size={20} />
        <input
          data-initial-focus
          aria-label="Найти раздел"
          type="search"
          placeholder="Например, кнопки или расписание"
          value={query}
          onChange={(e) => update(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && hits[0]) {
              location.hash = hits[0].id
              show(null)
            }
          }}
        />
      </label>
      <div className="bk-results">
        {hits.map(({ id, name, icon: Icon }) => (
          <a key={id} href={'#' + id} onClick={() => show(null)}>
            <Icon />
            {name}
            <ArrowUpRight />
          </a>
        ))}
        {!hits.length && <p role="status">Такого раздела нет. Попробуйте другое слово.</p>}
      </div>
    </DialogPanel>
  )
}
function Navigation({ close }: { close?: () => void }) {
  const { reset } = useBook()
  const id = route()[0] || 'overview'
  return (
    <>
      <a href="#overview" className="bk-logo" onClick={close}>
        <img className="bk-light" src={logo} alt="Fenloop" />
        <img className="bk-dark" src={darkLogo} alt="Fenloop" />
      </a>
      <nav aria-label="Разделы дизайн-бука">
        {groups.map((group) => (
          <div key={group.name}>
            <div className="bk-label">{group.name}</div>
            {group.pages.map(({ id: key, name, icon: Icon }) => (
              <a
                key={key}
                href={'#' + key}
                aria-current={key === id ? 'page' : undefined}
                onClick={close}
              >
                <Icon aria-hidden />
                {name}
              </a>
            ))}
          </div>
        ))}
      </nav>
      <div className="bk-aside-end">
        <button
          type="button"
          onClick={() => {
            reset()
            close?.()
          }}
        >
          <RotateCcw size={17} />
          Сбросить примеры
        </button>
        <small>
          Fenloop UI <span>v2.0</span>
        </small>
      </div>
    </>
  )
}
function App() {
  const { panel, show, toast, notify, setRole } = useBook()
  const { pathname: address } = useLocation()
  const pathname = address.split('/').slice(1)
  const [mobile, menu] = useState(false)
  const [dark, toggle] = useState(initialTheme)
  const standalone =
    ['access', 'join'].includes(pathname[0]!) ||
    !!(
      (pathname[0] === 'tutor' || pathname[0] === 'student') &&
      pathname[1] &&
      pathname[1] !== 'tasks'
    )
  const page = pages.find((p) => p.id === pathname[0]) ?? pages[0]!
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    try {
      localStorage.setItem('fenloop-book-theme', dark ? 'dark' : 'light')
    } catch {
      /* Private window. */
    }
  }, [dark])
  useLayoutEffect(() => {
    const root = address.split('/')[1]
    if (root === 'student' || root === 'tutor') setRole(root)
    show(null)
    window.scrollTo(0, 0)
    if (!standalone) document.getElementById('book-title')?.focus({ preventScroll: true })
  }, [address, setRole, show, standalone])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        (e.code === 'KeyK' || e.key.toLowerCase() === 'k') &&
        !panel &&
        !standalone &&
        !mobile
      ) {
        e.preventDefault()
        show({ kind: 'search' })
      }
    }
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('keydown', keys)
    }
  }, [show, panel, mobile, setRole, standalone])
  useEffect(() => {
    if (!standalone) document.title = page.name + ' — Дизайн-бук Fenloop'
  }, [page, standalone])
  return (
    <>
      {standalone ? (
        <Demo dark={dark} toggle={() => toggle(!dark)} />
      ) : (
        <>
          <style>{tasks}</style>
          <a
            className="bk-skip"
            href="#book-title"
            onClick={(e) => {
              e.preventDefault()
              document.getElementById('book-title')?.focus()
            }}
          >
            К содержанию
          </a>
          <aside className="bk-side">
            <Navigation />
          </aside>
          <div className="bk-shell">
            <header className="bk-head">
              <div className="bk-head-inner">
                <Dialog.Root open={mobile} onOpenChange={menu}>
                  <Dialog.Trigger asChild>
                    <button type="button" className="bk-menu bk-circle" aria-label="Разделы">
                      <Menu />
                    </button>
                  </Dialog.Trigger>
                  <Dialog.Portal>
                    <Dialog.Overlay className="fl-overlay" />
                    <Dialog.Content className="bk-drawer" aria-describedby={undefined}>
                      <Dialog.Title className="bk-hidden">Разделы</Dialog.Title>
                      <Dialog.Close asChild>
                        <button className="bk-x bk-circle" aria-label="Закрыть меню">
                          <X />
                        </button>
                      </Dialog.Close>
                      <Navigation close={() => menu(false)} />
                    </Dialog.Content>
                  </Dialog.Portal>
                </Dialog.Root>
                <div className="bk-crumb">
                  <a href="#overview">Дизайн-бук</a>
                  <ChevronRight size={15} />
                  <strong>{page.name}</strong>
                </div>
                <div className="bk-row bk-tools">
                  <button
                    className="bk-search"
                    onClick={() => show({ kind: 'search' })}
                    aria-label="Найти в дизайн-буке"
                  >
                    <Loupe />
                    <span>Поиск</span>
                    <kbd>⌘ K</kbd>
                  </button>
                  <button
                    className="bk-circle"
                    onClick={() => toggle(!dark)}
                    title={dark ? 'Светлая тема' : 'Тёмная тема'}
                    aria-label={dark ? 'Светлая тема' : 'Тёмная тема'}
                  >
                    {dark ? <Daylight /> : <Night />}
                  </button>
                  <button
                    className="bk-export"
                    onClick={() => {
                      downloadTokens()
                      notify('Экспорт токенов CSS')
                    }}
                    aria-label="Скачать токены CSS"
                  >
                    <Download />
                    <span>Токены CSS</span>
                  </button>
                </div>
              </div>
            </header>
            <main className="bk-main" key={page.id}>
              {page.id === 'workbench' ? (
                <WorkbenchKit />
              ) : page.id === 'overview' ? (
                <Overview />
              ) : page.id === 'tutor' && pathname[1] === 'tasks' ? (
                <Tasks />
              ) : page.id === 'tutor' || page.id === 'student' ? (
                <Cabinet role={page.id} />
              ) : page.id === 'schedule' ? (
                <Calendar key={pathname[1]} initial={pathname[1]} />
              ) : page.id === 'work' ? (
                <Homework />
              ) : page.id === 'bank' ? (
                <Bank />
              ) : page.id === 'materials' ? (
                <Materials />
              ) : page.id === 'checks' ? (
                <Quality />
              ) : page.id === 'finance' ? (
                <Finance />
              ) : page.id === 'invite' ? (
                <Invitation />
              ) : page.id === 'foundation' ? (
                <Foundation dark={dark} />
              ) : page.id === 'components' ? (
                <Kit />
              ) : page.id === 'states' ? (
                <States />
              ) : page.id === 'graphics' ? (
                <Graphics />
              ) : (
                <References />
              )}
              <footer className="bk-footer">
                <span>Дизайн-бук Fenloop</span>
                <span>В кабинетах изменения сохраняются в этом браузере</span>
              </footer>
            </main>
          </div>
        </>
      )}
      {panel?.kind === 'search' ? <Finder /> : panel ? <Details panel={panel} /> : null}
      <div className="bk-toast" role="status">
        {toast}
      </div>
    </>
  )
}
installDemo()
if (!location.hash && document.documentElement.dataset.start)
  history.replaceState(null, '', '#' + document.documentElement.dataset.start)
const router = createHashRouter([{ path: '*', element: <App /> }])
createRoot(document.getElementById('book-root')!).render(
  <Session>
    <RouterProvider router={router} />
  </Session>,
)
