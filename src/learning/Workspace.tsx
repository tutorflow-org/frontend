import { useState, useLayoutEffect, useEffect, useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { workspaceApi, type Models, type Profile } from '../api/client'
import Cabinet from '../Cabinet'
import { Navigation, Theme } from '../designbook/demo/Navigation'
import { cabinetStyle, pages, paths } from '../designbook/demo/Demo'
import { StudentOverview } from '../designbook/demo/StudentOverview'
import { LessonStudent } from '../designbook/demo/DemoSchedule'
import { PortraitPicker } from '../designbook/demo/PortraitProvider'
import { PortraitContext } from '../shared/portraits'
import { Face } from '../ui/fenloop/Controls'
import { Session, useBook } from '../designbook/state'
import { Details } from '../designbook/Details'
import { LearningContext, useLive } from './context'
import { installBank } from './model'
import { LearningSync } from './sync'
import '../designbook/book.css'
import '../designbook/mobile.css'
import '../designbook/studio.css'
import '../designbook/desk.css'
import '../designbook/home.css'
import './workspace.css'

type Props = { profile: Profile; signOut: () => void }
const learningKey = (id: string) => ['workspace', 'learning', id] as const

export default function Workspace(props: Props) {
  const { profile } = props
  const loc = useLocation()
  const api = workspaceApi(profile.id)
  const learning = useQuery({
    queryKey: learningKey(profile.id),
    queryFn: ({ signal }) => api.learning(signal),
    refetchInterval: 20000,
  })
  const catalog = useQuery({
    queryKey: ['workspace', 'bank', profile.id],
    queryFn: ({ signal }) => api.bank(signal),
    staleTime: Infinity,
  })
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => {
    if (!catalog.data) return
    installBank(catalog.data)
    const frame = requestAnimationFrame(() => setReady(true))
    return () => {
      cancelAnimationFrame(frame)
      installBank({ questions: [], variants: [] })
    }
  }, [catalog.data])
  const [root, section] = loc.pathname.slice(1).split('/')
  const allowed =
    profile.role === 'tutor' ? Object.keys(pages) : ['home', 'schedule', 'work', 'materials']
  if (root !== profile.role || !section || !allowed.includes(section)) {
    const page = root === 'students' ? 'people' : root && allowed.includes(root) ? root : 'home'
    return <Navigate to={'/' + profile.role + '/' + page + loc.search} state={loc.state} replace />
  }
  if (learning.isLoadingError || catalog.isLoadingError)
    return (
      <main className="empty" role="alert">
        Не удалось загрузить кабинет.
        <button
          className="btn"
          onClick={() => {
            void learning.refetch()
            void catalog.refetch()
          }}
        >
          Повторить
        </button>
      </main>
    )
  if (!ready || !catalog.data || !learning.data)
    return (
      <main className="empty" role="status">
        Загружаем кабинет…
      </main>
    )
  return (
    <Connected
      {...props}
      bank={catalog.data}
      data={learning.data}
      section={section as keyof typeof pages}
      offline={learning.isRefetchError}
    />
  )
}

function Connected({
  profile,
  signOut,
  bank,
  data,
  section,
  offline,
}: Props & {
  bank: Models['PracticeBank']
  data: Models['LearningView']
  section: keyof typeof pages
  offline: boolean
}) {
  const cache = useQueryClient()
  const [sync] = useState(
    () =>
      new LearningSync(profile, data, bank, (view) => {
        void cache.cancelQueries({ queryKey: learningKey(profile.id) })
        cache.setQueryData(learningKey(profile.id), view)
      }),
  )
  const state = useSyncExternalStore(sync.subscribe, sync.get)
  const { draft, base, error, pending } = state
  const dark = draft.dark
  useLayoutEffect(() => sync.receive(data), [sync, data])
  useEffect(() => {
    function unload(e: BeforeUnloadEvent) {
      if (sync.get().pending) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', unload)
    return () => {
      sync.dispose()
      window.removeEventListener('beforeunload', unload)
    }
  }, [sync])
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
  const members = base.remote.members
  return (
    <LearningContext.Provider
      value={{
        profile,
        members,
        notes: base.notes,
        read: sync.read,
        write: sync.write,
        send: sync.send,
        flush: sync.flush,
      }}
    >
      <style>{cabinetStyle}</style>
      <Theme.Provider
        value={{
          dark,
          toggle: () => sync.write('dark', !dark),
          refresh: () => void cache.invalidateQueries({ queryKey: learningKey(profile.id) }),
        }}
      >
        <PortraitContext.Provider
          value={{
            Picture: Face,
            Picker: PortraitPicker,
            save: (id, picture) => {
              if (id === profile.id) sync.write('portrait', picture)
            },
            get: (id) => {
              if (id === profile.id) return draft.portrait ?? undefined
              return (
                members.find((m) =>
                  profile.role === 'tutor' ? m.card === id || m.recipient === id : m.owner === id,
                )?.portrait ?? undefined
              )
            },
          }}
        >
          <Session>
            <Cabinet
              profile={profile}
              signOut={signOut}
              presentation={{
                navigation: Navigation,
                lessonStudentField: LessonStudent,
                studentDetails: StudentOverview,
                section: paths[section] ?? '/' + section,
                page: pages[section],
              }}
            />
            <Panels />
          </Session>
        </PortraitContext.Provider>
      </Theme.Provider>
      {error ? (
        <div className="sync-error" role="alert">
          {error}
          <button className="btn" onClick={() => void sync.flush().catch(() => {})}>
            Повторить
          </button>
          <button className="link" onClick={() => window.location.reload()}>
            Загрузить с сервера
          </button>
        </div>
      ) : pending ? (
        <span className="sync-status" role="status">
          Сохраняем…
        </span>
      ) : offline ? (
        <span className="sync-status" role="alert">
          Не удалось обновить кабинет
        </span>
      ) : null}
    </LearningContext.Provider>
  )
}

function Panels() {
  const { panel, show, toast, study, setRole } = useBook()
  const live = useLive()!
  const role = live.profile.role
  useLayoutEffect(() => setRole(role), [setRole, role])
  const missing =
    (panel?.kind === 'quiz' && !study.sheets.some((s) => s.id === panel.id)) ||
    (panel?.kind === 'read' && !live.notes.some((n) => n.id === panel.id))
  useEffect(() => {
    if (missing) show(null)
  }, [missing, show])
  return (
    <>
      {panel && !missing && panel.kind !== 'search' && <Details panel={panel} />}
      <div className="bk-toast" role="status">
        {toast}
      </div>
    </>
  )
}
