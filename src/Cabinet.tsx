import { useEffect, useRef, useState } from 'react'
import { NavLink, Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Menu from '@radix-ui/react-dropdown-menu'
import {
  House,
  CalendarDays,
  Users,
  Wallet,
  ChevronDown,
  Settings as Cog,
  LogOut,
  Check,
  X,
} from 'lucide-react'
import { api, type Profile } from './api/client'
import { productName, browserZone } from './config'
import { WorkspaceContext, type Workspace } from './shared/workspace'
import { dateOf } from './shared/time'
import { Brand, Avatar } from './ui/primitives'
import { Settings } from './features/accounts/Profile'
import { Home, Tasks } from './features/Home'
import { Students } from './features/students/Students'
import { StudentCard } from './features/students/StudentCard'
import { NewStudent } from './features/students/NewStudent'
import { LessonCard } from './features/schedule/LessonCard'
import { LessonForm } from './features/schedule/LessonForm'
import { Schedule } from './features/schedule/Schedule'
import { Finance } from './features/Finance'
const pages = [
  { path: '/', title: 'Главная', icon: House, page: Home },
  { path: '/schedule', title: 'Расписание', icon: CalendarDays, page: Schedule },
  { path: '/students', title: 'Ученики', icon: Users, page: Students },
  { path: '/finance', title: 'Финансы', icon: Wallet, page: Finance },
  { path: '/attention', title: 'Требует внимания', icon: Check, page: Tasks },
]
function Navigation({ workspace: w }: { workspace: Workspace }) {
  return (
    <header className="navigation" data-ui="navigation">
      <Link to="/" aria-label={productName + ' · Главная'}>
        <Brand />
      </Link>
      <nav className="sections" aria-label="Разделы" data-ui="sections">
        {pages.slice(0, 4).map(({ path, title, icon: Icon }) => (
          <NavLink key={path} to={path} end>
            <Icon aria-hidden="true" />
            {title}
          </NavLink>
        ))}
      </nav>
      <Menu.Root>
        <Menu.Trigger aria-label="Меню профиля" className="user">
          <Avatar name={w.profile.display_name} />
          <span className="user-name">{w.profile.display_name}</span>
          <ChevronDown size={16} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content className="menu" align="end" sideOffset={10} collisionPadding={10}>
            <Menu.Item onSelect={() => w.open('settings')}>
              <Cog /> Настройки
            </Menu.Item>
            <Menu.Item onSelect={w.logout}>
              <LogOut /> Выйти
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </header>
  )
}
export default function Cabinet({ profile, signOut }: { profile: Profile; signOut: () => void }) {
  const cache = useQueryClient()
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [now, setNow] = useState(Date.now)
  const [toast, notify] = useState('')
  const saved = useRef(false)
  const students = useQuery({
    queryKey: ['workspace', 'students', profile.id],
    queryFn: api.students,
  })
  const lessons = useQuery({ queryKey: ['workspace', 'lessons', profile.id], queryFn: api.lessons })
  const zone = profile.timezone || browserZone
  const today = dateOf(new Date(now).toISOString(), zone)
  const page = pages.find((p) => p.path === location.pathname)
  const Page = page?.page
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    document.title = (page?.title || 'Кабинет') + ' · ' + productName
    window.scrollTo(0, 0)
  }, [page])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => notify(''), 3600)
    return () => clearTimeout(id)
  }, [toast])
  const panel = params.get('panel')
  const id = params.get('id')
  const open: Workspace['open'] = (next, opt = {}, replace = false) => {
    const copy = new URLSearchParams(location.search)
    for (const k of ['panel', 'id', 'date', 'start', 'student', 'edit']) copy.delete(k)
    copy.set('panel', next)
    Object.entries(opt).forEach(([k, v]) => {
      if (v) copy.set(k, String(v))
    })
    void navigate(
      { search: copy.toString() },
      {
        state: { overlay: !replace || !!location.state?.overlay },
        replace,
        preventScrollReset: true,
      },
    )
  }
  function close() {
    if (location.state?.overlay) {
      void navigate(-1)
      return
    }
    const copy = new URLSearchParams(location.search)
    for (const k of ['panel', 'id', 'date', 'start', 'student', 'edit']) copy.delete(k)
    void navigate({ search: copy.toString() }, { replace: true, preventScrollReset: true })
  }
  async function logout() {
    try {
      await api.logout()
      signOut()
    } catch {
      notify('Не удалось выйти. Попробуйте ещё раз.')
    }
  }
  const w: Workspace = {
    profile,
    students: students.data || [],
    lessons: lessons.data || [],
    zone,
    now,
    today,
    open,
    close,
    notify,
    logout,
    saved,
  }
  const lessonId = panel === 'lesson' ? id : null
  const listedLesson = lessonId ? w.lessons.find((item) => item.id === lessonId) : undefined
  const directLesson = useQuery({
    queryKey: ['workspace', 'lesson', profile.id, lessonId],
    queryFn: () => api.lesson(lessonId!),
    enabled: !!lessonId && (!location.state?.overlay || (!lessons.isPending && !listedLesson)),
  })
  const row = location.state?.overlay && listedLesson ? listedLesson : directLesson.data
  const pending = students.isPending || lessons.isPending
  const failed = students.isError || lessons.isError
  return (
    <WorkspaceContext.Provider value={w}>
      <div className="workspace">
        <Navigation workspace={w} />
        <main className="wrap main" data-ui={page?.path.slice(1) || 'home'}>
          {pending ? (
            <div className="empty" role="status">
              Загружаем кабинет…
            </div>
          ) : failed ? (
            <div className="empty" role="alert">
              Не удалось загрузить данные.
              <button className="btn" onClick={() => void cache.invalidateQueries()}>
                Повторить
              </button>
            </div>
          ) : Page ? (
            <Page />
          ) : (
            <div className="empty">
              Страница не найдена
              <Link className="link" to="/">
                На главную
              </Link>
            </div>
          )}
        </main>
      </div>
      {!pending && !failed && (
        <>
          {panel === 'student' && id && <StudentCard key={id} id={id} />}
          {panel === 'new-student' && <NewStudent />}
          {panel === 'lesson' &&
            (row ? (
              <LessonCard key={id} row={row} />
            ) : lessonId && directLesson.isPending ? (
              <div role="status" className="toast">
                Загружаем занятие…
              </div>
            ) : (
              <Missing close={close} />
            ))}
          {panel === 'new-lesson' && <LessonForm />}
          {panel === 'settings' && <Settings />}
        </>
      )}
      {toast && (
        <div role="status" className="toast">
          <Check size={18} />
          {toast}
          <button aria-label="Скрыть" onClick={() => notify('')}>
            <X size={16} />
          </button>
        </div>
      )}
    </WorkspaceContext.Provider>
  )
}
function Missing({ close }: { close: () => void }) {
  return (
    <div className="toast">
      Занятие недоступно<button onClick={close}>Закрыть</button>
    </div>
  )
}
