import { type ComponentType, useEffect, useMemo, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router'
import { useQuery } from '@tanstack/react-query'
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
import { StudentCard, type StudentDetails } from './features/students/StudentCard'
import { NewStudent } from './features/students/NewStudent'
import { LessonPanel } from './features/schedule/LessonCard'
import { LessonForm, type LessonStudentField } from './features/schedule/LessonForm'
import { Schedule } from './features/schedule/Schedule'
import { Finance } from './features/Finance'
import { StudentHome } from './features/connections/StudentHome'
import { StudentLessonPanel } from './features/connections/StudentLesson'
const pages = [
  { path: '/cabinet', title: 'Главная', icon: House, page: Home },
  { path: '/schedule', title: 'Расписание', icon: CalendarDays, page: Schedule },
  { path: '/students', title: 'Ученики', icon: Users, page: Students },
  { path: '/finance', title: 'Финансы', icon: Wallet, page: Finance },
  { path: '/attention', title: 'Требует внимания', icon: Check, page: Tasks },
]
const studentPages = [
  { path: '/cabinet', title: 'Главная', icon: House, page: StudentHome },
  { path: '/schedule', title: 'Расписание', icon: CalendarDays, page: Schedule },
]
function Navigation({ workspace: w }: { workspace: Workspace }) {
  return (
    <header className="navigation" data-ui="navigation">
      <Link to="/cabinet" aria-label={productName + ' · Главная'}>
        <Brand />
      </Link>
      <nav className="sections" aria-label="Разделы" data-ui="sections">
        {(w.profile.role === 'student' ? studentPages : pages.slice(0, 4)).map(
          ({ path, title, icon: Icon }) => (
            <NavLink key={path} to={path} end>
              <Icon aria-hidden="true" />
              {title}
            </NavLink>
          ),
        )}
      </nav>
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
export type Presentation = {
  section: string
  page?: ComponentType
  lessonStudentField?: LessonStudentField
  studentDetails?: StudentDetails
  guardian?: Workspace['guardian']
  saveTopic?: Workspace['saveTopic']
  navigation: ComponentType
  inviteLink?: (token: string) => string
}
export default function Cabinet({
  profile,
  signOut,
  presentation,
}: {
  profile: Profile
  signOut: () => void
  presentation?: Presentation
}) {
  const location = useLocation()
  const { panel, id, open, close, overlay, instance } = usePanels()
  const api = useMemo(() => workspaceApi(profile.id), [profile.id])
  const learner = profile.role === 'student'
  const page = (learner ? studentPages : pages).find(
    (p) =>
      p.path ===
      (presentation?.section === '/' ? '/cabinet' : (presentation?.section ?? location.pathname)),
  )
  const Page = presentation?.page ?? page?.page
  const Nav = presentation?.navigation ?? Navigation
  const needStudents =
    !learner &&
    (page?.page === Home ||
      page?.page === Students ||
      (presentation && page?.page === Schedule) ||
      panel === 'new-lesson')
  const needLessons =
    !learner && (page?.page === Home || page?.page === Students || page?.page === Tasks)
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
  const customTitle = !!presentation
  useEffect(() => {
    if (!customTitle) document.title = (page?.title || 'Кабинет') + ' — ' + productName
    window.scrollTo(0, 0)
  }, [page, customTitle])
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
    inviteLink: presentation?.inviteLink,
    guardian: presentation?.guardian,
    saveTopic: presentation?.saveTopic,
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
          <Nav workspace={w} />
          <main
            className="wrap main"
            data-ui={(presentation?.section ?? page?.path)?.slice(1) || 'home'}
          >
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
                <Link className="link" to="/cabinet">
                  На главную
                </Link>
              </div>
            )}
          </main>
        </div>
        {((!pending && !failed) ||
          panel === 'settings' ||
          panel === 'new-student' ||
          panel === 'lesson') && (
          <>
            {learner && panel === 'lesson' && <StudentLessonPanel key={instance} id={id} />}
            {!learner && (
              <>
                {panel === 'student' && id && (
                  <StudentCard key={id} id={id} details={presentation?.studentDetails} />
                )}
                {panel === 'new-student' && <NewStudent key={instance} />}
                {panel === 'lesson' && <LessonPanel key={instance} id={id} overlay={overlay} />}
                {panel === 'new-lesson' &&
                  (profile.timezone || detectedZone ? (
                    <LessonForm key={instance} studentField={presentation?.lessonStudentField} />
                  ) : (
                    <ChooseTimeZone />
                  ))}
              </>
            )}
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
      </LessonUndoProvider>
    </WorkspaceContext.Provider>
  )
}
