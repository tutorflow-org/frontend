import { createContext, useContext, useState, useRef, useEffect, type ReactNode } from 'react'
import { useLive } from '../learning/context'
import { useSaved } from './demo/saved'
import { useLocation } from 'react-router'
import { read, student, tutor, todayIn } from './demo/store'
import { initialLayout } from './homeModel'
import { useStudy, expired } from './study'
import {
  zone,
  tutorPlan,
  studentChoices,
  publicPlan,
  type Panel,
  type Role,
  type Work,
} from './model'
import type { ConnectionState } from '../ui/fenloop/ConnectionStatus'

const originalConnections: Record<string, ConnectionState> = {
  [studentChoices[3]!.id]: 'none',
  [studentChoices[7]!.id]: 'none',
}

function useSession() {
  const [role, setRole] = useState<Role>(() =>
    location.hash.split('/')[0] === '#student' ? 'student' : 'tutor',
  )
  const study = useStudy()
  const [layouts, setLayouts] = useSaved('layouts', {
    tutor: initialLayout,
    student: initialLayout,
  })
  const [plan, setPlan] = useState(tutorPlan)
  const [panel, show] = useState<Panel | null>(null)
  const [answers, answer] = useSaved<Partial<Record<Work, string>>>('answers', {})
  const [reviewed, review] = useSaved('reviewed', false)
  const [paid, setPaid] = useState(false)
  const [connections, setConnections] = useState(originalConnections)
  const connectionFor = (index: number) => connections[studentChoices[index]!.id] ?? 'connected'
  const changeConnection = (index: number, state: ConnectionState) => {
    setConnections((prev) => ({ ...prev, [studentChoices[index]!.id]: state }))
  }
  const [toast, setToast] = useState('')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  function notify(message: string) {
    setToast(message)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 2800)
  }
  function reset() {
    setLayouts({ tutor: initialLayout, student: initialLayout })
    setPlan(tutorPlan)
    study.resetStudy()
    answer({})
    review(false)
    setPaid(false)
    setConnections(originalConnections)
    show(null)
    notify('Примеры восстановлены')
  }
  return {
    role,
    setRole,
    layouts,
    setLayouts,
    plan,
    studentPlan: publicPlan(plan),
    study,
    setPlan,
    panel,
    show,
    answers,
    answer,
    reviewed,
    review,
    paid,
    setPaid,
    connectionFor,
    changeConnection,
    notify,
    reset,
    toast,
  }
}
const Context = createContext<ReturnType<typeof useSession> | null>(null)
export function Session({ children }: { children: ReactNode }) {
  const value = useSession()
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export function useBook() {
  const context = useContext(Context)
  const live = useLive()
  const { pathname } = useLocation()
  if (!context) throw Error('Нужен Session')
  const [, role, section] = pathname.split('/')
  if ((role !== 'tutor' && role !== 'student') || !section || section === 'tasks') return context
  const db = live ? null : read(),
    owner = live?.profile.id ?? db!.selected[role]
  const original = role === 'student' ? owner === student : owner === tutor
  const sheets = live
    ? context.study.sheets
    : context.study.sheets.filter(({ assignment: a, variant, demoTeacher, started }) =>
        role === 'tutor' && ((variant && !started) || demoTeacher)
          ? false
          : !a
            ? original
            : role === 'tutor'
              ? a.owner === owner
              : a.recipient === owner && db!.cards.some((c) => c.id === a.card && c.link === owner),
      )
  const today = todayIn(zone)
  const personal = sheets
    .filter((x) => x.assignment || x.people.includes(0))
    .sort((a, b) => (a.due || 'z').localeCompare(b.due || 'z'))
  return {
    ...context,
    role,
    study: {
      ...context.study,
      sheets,
      personal,
      active: personal
        .filter((x) => !x.done && !x.variant && !expired(x, today))
        .sort((a, b) => Number(b.started) - Number(a.started)),
    },
  } as typeof context
}
