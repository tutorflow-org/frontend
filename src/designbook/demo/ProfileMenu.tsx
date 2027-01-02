import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ChevronDown, ChevronRight, LogOut, Settings2, SlidersHorizontal, X } from 'lucide-react'
import { Link } from 'react-router'
import { AccountPhoto } from '../../features/accountTools/AccountTools'
import { useLive } from '../../learning/context'
import { clock, timezoneLabel } from '../../shared/time'
import { useWorkspace } from '../../shared/workspace'
import { zoneName } from '../../shared/zoneNames'
import { Avatar } from '../../ui/primitives'
import { Easel, Nest, Scholar, Timepiece } from '../../ui/fenloop/Marks'
import { usePickerPosition } from '../../ui/usePickerPosition'
import { useBook } from '../state'
import { account, read, showcase } from './store'
import './profileMenu.css'

export function ProfileMenu({ showTools }: { showTools: () => void }) {
  const { profile, zone, now, open, logout } = useWorkspace()
  const live = useLive()
  const { show } = useBook()
  const { anchor, bind } = usePickerPosition('end')
  const [visible, toggle] = useState(false)
  const child = profile.role === 'student'
  const role = child ? 'Ученик' : 'Репетитор'
  const instant = new Date(now).toISOString()
  const initials = <Avatar name={profile.display_name} personId={profile.id} />
  const avatar = live ? <AccountPhoto fallback={initials} /> : initials
  return (
    <div ref={anchor} className="v-profile-anchor">
      <Dialog.Root open={visible} onOpenChange={toggle}>
        <Dialog.Trigger className="v-account" aria-label={'Меню профиля, ' + profile.display_name}>
          {avatar}
          <span className="v-account-label">
            <b>{profile.display_name}</b>
            <small>{role}</small>
          </span>
          <ChevronDown size={17} />
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="v-profile-shade" />
          <Dialog.Content
            className="v-profile-menu"
            data-ui="profile-menu"
            ref={bind}
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              ;(event.target as HTMLElement).focus({ preventScroll: true })
            }}
          >
            <Dialog.Title className="sr-only">Профиль</Dialog.Title>
            <div className="v-profile-intro">
              {avatar}
              <div>
                <h3>{profile.display_name}</h3>
                <small>{role}</small>
                {visible && !live && !showcase && (
                  <small>{account(read(), profile.id).email}</small>
                )}
              </div>
              <Dialog.Close aria-label="Закрыть" className="v-icon">
                <X size={18} />
              </Dialog.Close>
            </div>
            <div className="v-profile-zone">
              <Timepiece size={19} />
              <span>{zoneName(zone)}</span>
              <time dateTime={instant}>
                {clock(instant, zone)} {timezoneLabel(instant, zone)}
              </time>
            </div>
            <Dialog.Close className="v-profile-item" onClick={() => open('settings')}>
              <Settings2 />
              Настройки профиля
              <ChevronRight />
            </Dialog.Close>
            <Dialog.Close
              className="v-profile-item"
              onClick={() => show({ kind: 'layout', role: profile.role })}
            >
              <Nest />
              Настроить главную
              <ChevronRight />
            </Dialog.Close>
            {!live && !showcase && (
              <Dialog.Close className="v-profile-item" onClick={showTools}>
                <SlidersHorizontal />
                Управление деморежимом
                <ChevronRight />
              </Dialog.Close>
            )}
            {!live && (
              <Link className="v-profile-item" to={child ? '/tutor/home' : '/student/home'}>
                {child ? <Easel /> : <Scholar />}Вид {child ? 'репетитора' : 'ученика'}
                <ChevronRight />
              </Link>
            )}
            {!showcase && (
              <div className="v-profile-exit">
                {live ? (
                  <Dialog.Close className="v-profile-item" onClick={logout}>
                    <LogOut />
                    Выйти
                  </Dialog.Close>
                ) : (
                  <Link className="v-profile-item" to="/access">
                    <LogOut />
                    Войти в другой аккаунт
                  </Link>
                )}
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
