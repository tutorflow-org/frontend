import study from './studentStudy.css?inline'
import tasks from './tasks.css?inline'
import finance from './finance.css?inline'
import { FinanceDashboard } from './FinanceDashboard'
import works from './works.css?inline'
import { useContext, useState, useEffect, useLayoutEffect } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Profile } from '../../api/client'
import { api } from '../../api/client'
import Cabinet from '../../Cabinet'
import * as Dialog from '@radix-ui/react-dialog'
import { Access } from '../../features/accounts/Access'
import { Invitation } from '../../features/connections/InvitePage'
import { inviteFor, Navigation, Theme } from './Navigation'
import { Home, Attention } from './Home'
import { PortraitProvider } from './PortraitProvider'
import { DemoSchedule, LessonStudent } from './DemoSchedule'
import { Directory } from './Directory'
import { StudentOverview } from './StudentOverview'
import { guardian } from './studentReport'
import { Activities } from './Activities'
import {
  saveTopic,
  account,
  code,
  key,
  newProfile,
  read,
  samplePassword,
  save,
  temporary,
  uid,
} from './store'
import { actor, setActor } from './accounts'
import ui from '../../styles/ui.css?inline'
import workspace from '../../styles/workspace.css?inline'
import calendar from '../../styles/calendar.css?inline'
import mobile from '../../styles/mobile.css?inline'
import skin from './workbench.css?inline'
import overview from './studentOverview.css?inline'
import { useBook } from '../state'
import { ArrowLeft } from 'lucide-react'

export const cabinetStyle = [
  ui,
  workspace,
  calendar,
  mobile,
  skin,
  overview,
  works,
  finance,
  tasks,
  study,
].join('\n')
export const pages = {
  home: Home,
  finance: FinanceDashboard,
  schedule: DemoSchedule,
  attention: Attention,
  people: Directory,
  students: Directory,
  materials: Activities,
  bank: Activities,
  work: Activities,
}
export const paths: Record<string, string> = {
  home: '/',
  people: '/students',
  students: '/students',
  schedule: '/schedule',
  attention: '/attention',
  finance: '/finance',
}
export function Demo({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  const { pathname } = useLocation()
  const root = pathname.split('/')[1]!
  const [epoch, update] = useState(0)
  const [lost, warn] = useState(temporary)
  useLayoutEffect(() => {
    document.documentElement.dataset.workbench = 'true'
    const error = () => warn(true)
    window.addEventListener('demo-storage', error)
    return () => {
      delete document.documentElement.dataset.workbench
      window.removeEventListener('demo-storage', error)
    }
  }, [])
  return (
    <Theme.Provider value={{ dark, toggle, refresh: () => update((v) => v + 1) }}>
      <style>{cabinetStyle}</style>
      {lost && (
        <div role="alert" className="v-storage">
          Хранилище браузера недоступно. Изменения сохранятся до перезагрузки.
        </div>
      )}
      <PortraitProvider>
        <Session key={root + epoch} root={root} />
      </PortraitProvider>
    </Theme.Provider>
  )
}
function Session({ root }: { root: string }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, networkMode: 'always', staleTime: 15000 } },
      }),
  )
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === key) void client.invalidateQueries()
    }
    window.addEventListener('storage', sync)
    return () => {
      client.clear()
      window.removeEventListener('storage', sync)
    }
  }, [client])
  return (
    <QueryClientProvider client={client}>
      {root === 'tutor' || root === 'student' ? (
        <Workspace role={root} />
      ) : (
        <Entrance join={root === 'join'} />
      )}
    </QueryClientProvider>
  )
}
function Workspace({ role }: { role: Profile['role'] }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const name = pathname.split('/')[2] || 'home'
  const { setRole } = useBook()
  const { refresh } = useContext(Theme)
  const [expired, expire] = useState(false)
  useEffect(() => {
    const pause = () => expire(true)
    window.addEventListener('demo-expired', pause)
    return () => window.removeEventListener('demo-expired', pause)
  }, [])
  const [initial] = useState(() => {
    const db = read(),
      id = db.selected[role]
    setActor(id)
    return account(db, id).profile
  })
  const { data: profile } = useQuery({
    queryKey: ['workspace', 'profile'],
    queryFn: ({ signal }) => api.profile(signal),
    initialData: initial,
  })
  useLayoutEffect(() => {
    setRole(role)
  }, [role, setRole])
  const tail = pathname.split('/')[3]
  if (name === 'invite' && role === 'tutor')
    return (
      <Navigate
        replace
        to={
          '/tutor/people' + (tail ? '?panel=student&id=' + encodeURIComponent(tail) : '?invite=1')
        }
      />
    )
  if (name === 'schedule' && tail)
    return <Navigate replace to={'/' + role + '/schedule?day=' + encodeURIComponent(tail)} />
  const section =
    role === 'student' && !['home', 'schedule', 'work', 'materials'].includes(name) ? 'home' : name
  const page = Object.hasOwn(pages, section) ? pages[section as keyof typeof pages] : undefined
  return (
    <>
      <Cabinet
        profile={profile}
        signOut={() => void navigate('/access', { replace: true })}
        presentation={{
          navigation: Navigation,
          lessonStudentField: LessonStudent,
          studentDetails: StudentOverview,
          guardian,
          saveTopic,
          section: paths[section] ?? '/' + section,
          page,
          inviteLink: inviteFor,
        }}
      />
      {expired && (
        <Dialog.Root open>
          <Dialog.Portal>
            <Dialog.Content
              className="renew v-entry"
              aria-describedby={undefined}
              onEscapeKeyDown={(e) => e.preventDefault()}
              onInteractOutside={(e) => e.preventDefault()}
            >
              <Dialog.Title className="sr-only">Сеанс завершён</Dialog.Title>
              <div>
                <Access
                  renew
                  ready={() => {
                    expire(false)
                    if (actor() !== profile.id) {
                      void navigate('/' + account(read(), actor()).profile.role + '/home', {
                        replace: true,
                      })
                      refresh()
                    }
                  }}
                />
                <section className="v-sandbox">
                  <p>
                    {account(read(), profile.id).email}
                    <br />
                    Начальный пароль — {samplePassword}
                  </p>
                  <button className="link" onClick={() => expire(false)}>
                    Вернуться в деморежим
                  </button>
                </section>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  )
}
function Entrance({ join }: { join: boolean }) {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const cache = useQueryClient()
  const token = hash.slice(1)
  const [profile, signIn] = useState<Profile>()
  const [previewId, setPreviewId] = useState('')
  const db = read()
  const [opened] = useState(Date.now)
  const card = join
    ? db.cards.find(
        (c) =>
          c.token === token && !c.archived_at && (!c.expires || Date.parse(c.expires) > opened),
      )
    : undefined
  const tutor = db.accounts.find((a) => a.profile.id === db.selected.tutor)
  useEffect(() => {
    document.title = join ? 'Приглашение — Fenloop' : 'Вход — Fenloop'
  }, [join])
  async function reload() {
    const p = await api.profile()
    if (!join) {
      await navigate('/' + p.role + '/home', { replace: true })
      return
    }
    signIn(p)
    await cache.invalidateQueries({ queryKey: ['invitation'] })
  }
  function preview() {
    const db = read()
    const card = db.cards.find((c) => c.token === token && !c.archived_at)
    if (!card) return
    let id = card.link
    if (!id) {
      const profile = newProfile('student', card.name)
      id = profile.id
      db.accounts.push({ profile, email: 'learner-' + uid().slice(0, 8) + '@example.test' })
    }
    db.selected.student = id
    db.selected.tutor = card.owner
    save(db)
    setActor(id)
    setPreviewId(id)
    signIn(account(db, id).profile)
  }
  return (
    <div className="v-entry">
      <Link to="/tutor/home" className="v-back">
        <ArrowLeft size={18} />
        Кабинет репетитора
      </Link>
      <div>
        {join ? (
          <Invitation
            key={token + previewId}
            tutorId={card?.owner}
            home={profile?.role === 'tutor' ? '/tutor/home' : '/student/home'}
            profile={profile}
            reload={reload}
          />
        ) : (
          <Access ready={reload} />
        )}
        <section className="v-sandbox">
          {card && !profile && (
            <button className="btn dark" onClick={preview}>
              Войти как {card.name}
            </button>
          )}
          <strong>Демонстрационный режим</strong>
          <p>
            Используйте вымышленные данные. Код вместо письма — <b>{code}</b>.
          </p>
          {!join && tutor && !tutor.verifier && (
            <p>
              {tutor.email}
              <br />
              Пароль — {samplePassword}
            </p>
          )}
          <Link className="link" to="/overview">
            В дизайн-бук
          </Link>
        </section>
      </div>
    </div>
  )
}
