import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { ChevronRight, KeyRound, LogOut, Mail, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { productName } from '../../config'
import { useLive } from '../../learning/context'
import { useWorkspace } from '../../shared/workspace'
import { Chime, Timepiece } from '../../ui/fenloop/Marks'
import { Confirm, Sheet, useEditorExit } from '../../ui/primitives'
import { CloseAccount } from '../accountTools/AccountTools'
import { Histories } from '../accountTools/Histories'
import { Reminders } from '../notifications/Reminders'
import { ProfileForm } from './Profile'
import { SecurityForm } from './SecurityForm'
import './settings.css'

const sections = [
  { id: 'profile', title: 'Основные', Icon: UserRound },
  { id: 'notifications', title: 'Уведомления', Icon: Chime },
  { id: 'security', title: 'Безопасность', Icon: ShieldCheck },
  { id: 'history', title: 'История связей', Icon: Timepiece },
] as const

type Section = (typeof sections)[number]['id']
type Destination = Section | 'logout'
const securityModes = {
  password: 'Изменить пароль',
  email: 'Изменить почту',
  reset: 'Восстановить пароль',
}

function Security({ onDirty }: { onDirty: (dirty: boolean) => void }) {
  const { profile } = useWorkspace()
  const live = useLive()
  const cache = useQueryClient()
  const [mode, setMode] = useState<keyof typeof securityModes | 'close'>()
  const [message, setMessage] = useState('')
  function finish(message: string) {
    onDirty(false)
    setMessage(message)
    setMode(undefined)
    if (mode === 'reset' && message)
      void cache.invalidateQueries({ queryKey: ['workspace', 'profile'] })
  }

  return (
    <section
      className="stack settings-security"
      data-ui="security-settings"
      aria-label="Безопасность"
    >
      {mode === 'close' ? (
        <CloseAccount back={() => finish('')} />
      ) : mode ? (
        <>
          <h3>{securityModes[mode]}</h3>
          <SecurityForm
            key={mode}
            {...(mode === 'reset'
              ? { mode }
              : { mode, accountId: profile.id, recover: () => setMode('reset') })}
            back={() => finish('')}
            done={finish}
            onDirty={onDirty}
          />
        </>
      ) : (
        <>
          <header className="settings-intro">
            <h3>Безопасность</h3>
            <p>После смены пароля или почты на других устройствах понадобится войти снова.</p>
          </header>
          {message && (
            <p role="status" className="settings-success">
              {message}
            </p>
          )}
          <div className="settings-options">
            <button type="button" onClick={() => setMode('password')}>
              <KeyRound size={20} /> Изменить пароль <ChevronRight size={18} />
            </button>
            <button type="button" onClick={() => setMode('email')}>
              <Mail size={20} /> Изменить почту <ChevronRight size={18} />
            </button>
          </div>
          {live && (
            <button type="button" className="link danger" onClick={() => setMode('close')}>
              <Trash2 size={17} /> Удалить аккаунт
            </button>
          )}
        </>
      )}
    </section>
  )
}

export function Settings() {
  const live = useLive()
  const { profile, logout, close, notify } = useWorkspace()
  const [params] = useSearchParams()
  const [section, select] = useState<Section>(live && params.has('history') ? 'history' : 'profile')
  const [dirty, setDirty] = useState(false)
  const [pending, confirm] = useState<Destination>()
  const exit = useEditorExit(close)
  function navigate(next: Destination) {
    confirm(undefined)
    setDirty(false)
    if (next === 'logout') logout()
    else select(next)
  }
  function choose(next: Destination) {
    if (next === section) return
    if (dirty) confirm(next)
    else navigate(next)
  }

  return (
    <Sheet
      focusTitle
      title="Настройки"
      id="settings"
      isLeaving={exit.isLeaving}
      close={close}
      dirty={dirty}
    >
      <nav className="settings-nav" aria-label="Разделы настроек">
        {sections.map(({ id, title, Icon }) =>
          live || id === 'profile' || id === 'security' ? (
            <button
              key={id}
              type="button"
              aria-current={section === id ? 'page' : undefined}
              onClick={() => choose(id)}
            >
              <Icon size={20} />
              {title}
            </button>
          ) : null,
        )}
      </nav>
      <div className="settings-content" key={section} data-ui={'settings-' + section}>
        {section === 'profile' && (
          <ProfileForm
            accountId={profile.id}
            defaults={profile}
            onDirty={setDirty}
            close={() => {
              notify('Профиль сохранён')
              exit.saved()
            }}
          />
        )}
        {section === 'notifications' && <Reminders />}
        {section === 'history' && <Histories />}
        {section === 'security' && <Security onDirty={setDirty} />}
      </div>
      <button type="button" className="settings-logout" onClick={() => choose('logout')}>
        <LogOut size={18} /> Выйти из {productName}
      </button>
      {pending && (
        <Confirm
          title="Есть несохранённые изменения"
          body="Если продолжить, введённые данные будут потеряны."
          ok={pending === 'logout' ? 'Выйти без сохранения' : 'Перейти без сохранения'}
          onNo={() => confirm(undefined)}
          onYes={() => navigate(pending)}
        />
      )}
    </Sheet>
  )
}
