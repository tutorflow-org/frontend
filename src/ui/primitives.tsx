import { PortraitContext } from '../shared/portraits'
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useBlocker, useBeforeUnload } from 'react-router'
import * as Dialog from '@radix-ui/react-dialog'
import * as Alert from '@radix-ui/react-alert-dialog'
import { X, ArrowLeft, Inbox } from 'lucide-react'
import type { Failure } from '../api/client'
import { productName } from '../config'

export function Brand() {
  return (
    <span className="brand" data-ui="brand">
      {productName === 'Fenloop' ? (
        <img src="/fenloop/fenloop.svg" alt="" width="34" height="30" />
      ) : (
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <rect width="36" height="36" rx="10" fill="currentColor" />
          <path fill="white" d="M7 9h23l-2.8 5H20l-7 13h-6l7-13H4.4z" />
          <path fill="white" d="M22.2 17h5.7l-5.3 10H17z" opacity=".68" />
        </svg>
      )}
      <span>{productName}</span>
    </span>
  )
}
export function Avatar({ name, personId }: { name: string; personId?: string }) {
  const images = useContext(PortraitContext)
  if (images)
    return <images.Picture name={name} portrait={personId ? images.get(personId) : undefined} />
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toLocaleUpperCase('ru')
  return (
    <span aria-hidden="true" className={'avatar shade-' + (name.charCodeAt(0) % 4)}>
      {initials || '?'}
    </span>
  )
}
export function Empty({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="empty" data-ui="empty">
      <Inbox size={29} />
      <strong>{title}</strong>
      {action}
    </div>
  )
}
export function Notice({ error, retryOriginal }: { error?: Failure; retryOriginal?: () => void }) {
  return error ? (
    <div className="notice" role="alert">
      {error.message}{' '}
      {error.fields &&
        Object.entries(error.fields).map(([field, text]) =>
          text === error.message ? null : <span key={field}>{text}</span>,
        )}
      {retryOriginal && (
        <button className="btn" type="button" onClick={retryOriginal}>
          Повторить отправку прежних данных
        </button>
      )}
    </div>
  ) : null
}
export function Confirm({
  title,
  body,
  ok,
  onYes,
  onNo,
}: {
  title: string
  body: string
  ok: string
  onYes: () => void
  onNo: () => void
}) {
  return (
    <Alert.Root
      open
      onOpenChange={(v) => {
        if (!v) onNo()
      }}
    >
      <Alert.Portal>
        <Alert.Overlay className="shade alert-shade" />
        <Alert.Content className="alert" data-ui="confirm">
          <Alert.Title>{title}</Alert.Title>
          <Alert.Description>{body}</Alert.Description>
          <div className="actions">
            <Alert.Cancel className="btn">Остаться</Alert.Cancel>
            <button className="btn dark" onClick={onYes}>
              {ok}
            </button>
          </div>
        </Alert.Content>
      </Alert.Portal>
    </Alert.Root>
  )
}
export function useEditorExit(close: () => void) {
  const leaving = useRef(false)
  return {
    saved: () => {
      leaving.current = true
      close()
    },
    isLeaving: () => leaving.current,
  }
}

export function Sheet({
  focusTitle = false,
  isLeaving,
  title,
  headerActions,
  children,
  dirty = false,
  back,
  close,
  id,
}: {
  title: ReactNode
  focusTitle?: boolean
  headerActions?: ReactNode
  children: ReactNode
  isLeaving?: () => boolean
  dirty?: boolean
  back?: () => void
  close: () => void
  id: string
}) {
  const unblock = useRef(false)
  const blocker = useBlocker(() => !!dirty && !unblock.current && !isLeaving?.())
  const [discard, setDiscard] = useState(false)
  const previous = useRef<HTMLElement | null>(null)
  useBeforeUnload((e) => {
    if (dirty && !unblock.current && !isLeaving?.()) e.preventDefault()
  })
  useEffect(() => {
    unblock.current = false
  }, [dirty, unblock])
  function dismiss() {
    if (dirty) {
      setDiscard(true)
      return
    }
    close()
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) dismiss()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content
          className="sheet"
          data-ui={id}
          aria-describedby={undefined}
          onEscapeKeyDown={(e) => {
            if (document.activeElement?.matches('[role="combobox"][aria-expanded="true"]'))
              e.preventDefault()
          }}
          onOpenAutoFocus={(event) => {
            previous.current = document.activeElement as HTMLElement
            const root = event.currentTarget as HTMLElement
            const field =
              !focusTitle && matchMedia('(min-width:761px)').matches
                ? root.querySelector<HTMLElement>('input, textarea, select')
                : null
            const target = field || root.querySelector<HTMLElement>('h2')
            if (target) {
              event.preventDefault()
              target.focus({ preventScroll: true })
            }
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            const node = previous.current
            if (node?.isConnected && node !== document.body) node.focus({ preventScroll: true })
            else document.getElementById('page-title')?.focus({ preventScroll: true })
          }}
        >
          <div className="sheet-header">
            {back && (
              <button className="icon-btn" aria-label="Назад" onClick={back}>
                <ArrowLeft />
              </button>
            )}
            <Dialog.Title tabIndex={-1}>{title}</Dialog.Title>
            {headerActions}
            <button className="icon-btn" aria-label="Закрыть" onClick={dismiss}>
              <X />
            </button>
          </div>
          {children}
          {(discard || blocker.state === 'blocked') && (
            <Confirm
              title="Выйти без сохранения?"
              body="Введённые изменения будут потеряны."
              ok="Выйти"
              onNo={() => {
                setDiscard(false)
                blocker.reset?.()
              }}
              onYes={() => {
                unblock.current = true
                setDiscard(false)
                if (blocker.state === 'blocked') blocker.proceed()
                else close()
              }}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Heading({
  title,
  sub,
  action,
}: {
  title: string
  sub?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="page-heading">
      <div>
        <h1 tabIndex={-1} id="page-title">
          {title}
        </h1>
        {sub && <div className="subtitle">{sub}</div>}
      </div>
      {action}
    </div>
  )
}
