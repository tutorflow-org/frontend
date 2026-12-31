import { useEffect, useMemo, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import * as Menu from '@radix-ui/react-dropdown-menu'
import {
  House,
  CalendarDays,
  Users,
  Wallet,
  FolderOpen,
  NotebookPen,
  ChevronDown,
  Settings as Cog,
  LogOut,
  Check,
  X,
} from 'lucide-react'
import { usePanels } from './shared/usePanels'
import { workspaceApi, type Profile } from './api/client'
import { productName, browserZone, detectedZone } from './config'
import { WorkspaceContext, type Workspace } from './shared/workspace'
import { dateOf } from './shared/time'
import { Brand, Avatar } from './ui/primitives'
import { LessonUndoProvider } from './features/schedule/LessonUndo'
import { ChooseTimeZone } from './features/accounts/ChooseTimeZone'
import { Settings } from './features/accounts/Profile'
import { Home, Tasks } from './features/Home'
import { Students } from './features/students/Students'
import { StudentCard } from './features/students/StudentCard'
import { NewStudent } from './features/students/NewStudent'
import { LessonPanel } from './features/schedule/LessonCard'
import { LessonForm } from './features/schedule/LessonForm'
import { Schedule } from './features/schedule/Schedule'
import { Finance } from './features/Finance'
import { StudentHome } from './features/connections/StudentHome'
import { StudentLessonPanel } from './features/connections/StudentLesson'
import { ShareMaterial } from './features/materials/ShareMaterial'
import { ManageMaterial } from './features/materials/ManageMaterial'
import { Materials } from './features/materials/Materials'
import { BellLink, Notifications } from './features/notifications/Notifications'

import { Homework } from './features/homework/Homework'
import { HomeworkCard } from './features/homework/HomeworkCard'
import { Instruction } from './features/homework/Instruction'
const sharedPages = [
  { path: '/homework', title: 'Задания', icon: NotebookPen, page: Homework },
  { path: '/materials', title: 'Материалы', icon: FolderOpen, page: Materials },
  { path: '/notifications', title: 'Уведомления', icon: Check, page: Notifications },
]
const pages = [
  { path: '/', title: 'Главная', icon: House, page: Home },
  { path: '/schedule', title: 'Расписание', icon: CalendarDays, page: Schedule },
  { path: '/students', title: 'Ученики', icon: Users, page: Students },
  { path: '/finance', title: 'Финансы', icon: Wallet, page: Finance },
  ...sharedPages,
  { path: '/attention', title: 'Требует внимания', icon: Check, page: Tasks },
]
const studentPages = [
  { path: '/', title: 'Главная', icon: House, page: StudentHome },
  { path: '/schedule', title: 'Расписание', icon: CalendarDays, page: Schedule },
  ...sharedPages,
]
function Navigation({ workspace: w }: { workspace: Workspace }) {
  return (
    <header className="navigation" data-ui="navigation">
      <Link to="/" aria-label={productName + ' · Главная'}>
        <Brand />
      </Link>
      <nav className="sections" aria-label="Разделы" data-ui="sections">
        {(w.profile.role === 'student' ? studentPages : pages)
          .filter((p) => p.path !== '/attention' && p.path !== '/notifications')
          .map(({ path, title, icon: Icon }) => (
            <NavLink key={path} to={path} end>
              <Icon aria-hidden="true" />
              {title}
            </NavLink>
          ))}
      </nav>
      <BellLink />
      <Menu.Root>
        <Menu.Trigger className="user">
          <Avatar name={w.profile.display_name} />
          <span className="user-name">{w.profile.display_name}</span>
          <span className="sr-only">Меню профиля</span>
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
  const location = useLocation()
  const { panel, id, open, close, overlay, instance } = usePanels()
  const api = useMemo(() => workspaceApi(profile.id), [profile.id])
  const learner = profile.role === 'student'
  const page = (learner ? studentPages : pages).find((p) => p.path === location.pathname)
  const Page = page?.page
  const needStudents =
    !learner &&
    (Page === Home ||
      Page === Students ||
      Page === Homework ||
      panel === 'assign' ||
      panel === 'new-lesson' ||
      panel === 'share')
  const needLessons = !learner && (Page === Home || Page === Students || Page === Tasks)
  const [now, setNow] = useState(Date.now)
  const [toast, notify] = useState('')
  const students = useQuery({
    queryKey: ['workspace', 'students', profile.id],
    queryFn: ({ signal }) => api.students(signal),
    enabled: needStudents,
  })
  const lessons = useQuery({
    queryKey: ['workspace', 'lessons', profile.id],
    queryFn: ({ signal }) => api.lessons(signal),
    enabled: needLessons,
  })
  const zone = profile.timezone || browserZone
  const today = dateOf(new Date(now).toISOString(), zone)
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
    lessons: needLessons && lessons.data ? lessons.data : [],
    zone,
    now,
    today,
    open,
    close,
    notify,
    logout,
    api,
  }
  const required = [...(needStudents ? [students] : []), ...(needLessons ? [lessons] : [])]
  const pending = required.some((query) => query.isPending)
  const failed = required.some((query) => query.isLoadingError)
  function retry() {
    for (const query of required) if (query.isError) void query.refetch()
  }
  return (
    <WorkspaceContext.Provider value={w}>
      <LessonUndoProvider>
        <div className="workspace" data-account-role={profile.role}>
          <Navigation workspace={w} />
          <main className="wrap main" data-ui={page?.path.slice(1) || 'home'}>
            {!profile.timezone && !detectedZone && (
              <div className="notice">
                Время указано в UTC.{' '}
                <button className="link" onClick={() => open('settings')}>
                  Выбрать город
                </button>
              </div>
            )}
            {pending ? (
              <div className="empty" role="status">
                Загружаем кабинет…
              </div>
            ) : failed ? (
              <div className="empty" role="alert">
                Не удалось загрузить данные.
                <button className="btn" onClick={retry}>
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
        {panel === 'homework' && id && <HomeworkCard key={id} id={id} />}
        {!learner && panel === 'assign' && students.data && <Instruction key={instance} />}
        {learner && panel === 'lesson' && <StudentLessonPanel key={instance} id={id} />}
        {!learner && (
          <>
            {(panel === 'library' || (panel === 'share' && students.data)) && (
              <ShareMaterial key={instance} id={id} library={panel === 'library'} />
            )}
            {panel === 'material' && id && <ManageMaterial key={instance} id={id} />}
            {panel === 'student' && id && <StudentCard key={id} id={id} />}
            {panel === 'new-student' && <NewStudent key={instance} />}
            {panel === 'lesson' && <LessonPanel key={instance} id={id} overlay={overlay} />}
            {panel === 'new-lesson' &&
              students.data &&
              (profile.timezone || detectedZone ? (
                <LessonForm key={instance} />
              ) : (
                <ChooseTimeZone />
              ))}
          </>
        )}
        {panel === 'settings' && <Settings />}
        {toast && (
          <div role="status" className="toast">
            <Check size={18} />
            {toast}
            <button aria-label="Скрыть" onClick={() => notify('')}>
              <X size={16} />
            </button>
          </div>
        )}
      </LessonUndoProvider>
    </WorkspaceContext.Provider>
  )
}
