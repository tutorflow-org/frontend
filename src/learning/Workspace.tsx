import { lazy, useState, useLayoutEffect, useEffect, type ComponentType } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { Profile } from '../api/client'
import Cabinet from '../Cabinet'
import { Navigation, Theme } from '../designbook/demo/Navigation'
import { paths } from './sections'
import { cabinetStyle } from '../designbook/demo/cabinetStyle'
import { Home, Attention } from '../designbook/demo/Home'
import { Directory } from '../designbook/demo/Directory'
import { DemoSchedule, LessonStudent } from '../designbook/demo/DemoSchedule'
import { FinanceDashboard } from '../designbook/demo/FinanceDashboard'
import { Materials } from '../features/materials/Materials'
import { Homework } from '../features/homework/Homework'
import { Notifications } from '../features/notifications/Notifications'
import { Session, useBook } from '../designbook/state'
import { initialLayout } from '../designbook/homeModel'
import { HomeSettings } from '../designbook/HomeSettings'
import { LearningContext, useLive } from './context'
import '../designbook/book.css'
import '../designbook/mobile.css'
import '../designbook/studio.css'
import '../designbook/desk.css'
import '../designbook/home.css'
import './workspace.css'

type Props = { profile: Profile; signOut: () => void }

const StudentOverview = lazy(async () => ({
  default: (await import('../designbook/demo/StudentOverview')).StudentOverview,
}))
const tests = lazy(async () => ({
  default: (await import('../features/assessments/Assessments')).Assessments,
}))
const progress = lazy(async () => ({
  default: (await import('../features/progress/Progress')).Progress,
}))
const support = lazy(async () => ({
  default: (await import('../features/accountTools/Support')).Support,
}))
const admin = lazy(async () => ({
  default: (await import('../features/accountTools/Support')).Admin,
}))
const common = {
  home: Home,
  schedule: DemoSchedule,
  work: Homework,
  materials: Materials,
  notifications: Notifications,
  progress,
  support,
  admin,
}
const routes: Record<Profile['role'], Record<string, ComponentType>> = {
  tutor: {
    ...common,
    attention: Attention,
    people: Directory,
    bank: tests,
    finance: FinanceDashboard,
  },
  student: { ...common, tests },
}
const aliases: Record<string, string> = { students: 'people', homework: 'work', cabinet: 'home' }
function preferences(id: string) {
  const values: Record<string, unknown> = {
    dark: false,
    layouts: { student: initialLayout, tutor: initialLayout },
    sheets: [],
    collections: {},
    writing: {},
    draft: [],
    title: '',
    favorites: [],
    opened: [],
    feedback: null,
    seen: [],
    answers: {},
    reviewed: false,
  }
  try {
    const saved = JSON.parse(localStorage.getItem('fenloop:display:' + id) ?? 'null')
    values.dark = saved?.dark === true
    if (saved?.layouts?.student && saved.layouts.tutor) values.layouts = saved.layouts
  } catch {
    /* Storage is optional. */
  }
  return values
}

export default function Workspace({ profile, signOut }: Props) {
  const loc = useLocation()
  const [values, set] = useState(() => preferences(profile.id))
  const dark = values.dark === true
  const { layouts } = values
  useEffect(() => {
    try {
      localStorage.setItem('fenloop:display:' + profile.id, JSON.stringify({ dark, layouts }))
    } catch {
      /* Keep preferences in memory. */
    }
  }, [dark, layouts, profile.id])
  function write(key: string, update: unknown) {
    set((prev) => ({ ...prev, [key]: typeof update === 'function' ? update(prev[key]) : update }))
  }
  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.add('fl-theme')
    root.dataset.workbench = 'true'
    root.dataset.theme = dark ? 'dark' : 'light'
    return () => {
      root.classList.remove('fl-theme')
      delete root.dataset.workbench
      delete root.dataset.theme
    }
  }, [dark])

  const { role } = profile
  const [, root, section] = loc.pathname.split('/')
  const page = section && Object.hasOwn(routes[role], section) ? routes[role][section] : undefined
  if (root !== role || !section || !page) {
    const requested = root === role ? section : root
    const name = requested && Object.hasOwn(aliases, requested) ? aliases[requested] : requested
    const target = name && Object.hasOwn(routes[role], name) ? name : 'home'
    return (
      <Navigate to={'/' + role + '/' + target + loc.search + loc.hash} state={loc.state} replace />
    )
  }
  return (
    <LearningContext.Provider value={{ profile, notes: [], read: (key) => values[key], write }}>
      <style>{cabinetStyle}</style>
      <Theme.Provider value={{ dark, toggle: () => write('dark', !dark), refresh: () => {} }}>
        <Session>
          <Cabinet
            profile={profile}
            signOut={signOut}
            presentation={{
              serverFilters: true,
              navigation: Navigation,
              lessonStudentField: LessonStudent,
              studentDetails: StudentOverview,
              section: section === 'work' ? '/homework' : (paths[section] ?? '/' + section),
              page,
            }}
          />
          <Panels />
        </Session>
      </Theme.Provider>
    </LearningContext.Provider>
  )
}
function Panels() {
  const { panel, show, toast, setRole } = useBook()
  const role = useLive()!.profile.role
  useLayoutEffect(() => setRole(role), [setRole, role])
  return (
    <>
      {panel?.kind === 'layout' && <HomeSettings role={role} onClose={() => show(null)} />}
      <div className="bk-toast" role="status">
        {toast}
      </div>
    </>
  )
}
