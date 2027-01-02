import {
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
  type InputHTMLAttributes,
} from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { LoaderCircle, X } from 'lucide-react'
import './kit.css'

export type Tone = 'blue' | 'mint' | 'peach' | 'lilac' | 'rose' | 'neutral'
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'quiet' | 'outline' | 'plain' | 'danger'
  busy?: boolean
}
export function Action({
  children,
  variant = 'primary',
  className = '',
  busy = false,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={'fl-btn ' + className}
      data-variant={variant}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy && <LoaderCircle className="fl-spin" aria-hidden />}
      {children}
    </button>
  )
}
export function Tag({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return (
    <span className="fl-tag" data-tone={tone}>
      {children}
    </span>
  )
}
export function Face({ name, portrait }: { name: string; portrait?: number }) {
  const picture = portrait != null && portrait >= 0 && portrait < 4 ? portrait : undefined
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toLocaleUpperCase('ru')
  return (
    <span className="fl-face" aria-hidden data-portrait={picture}>
      {picture == null ? initials : null}
    </span>
  )
}
export function Segments<T extends string>({
  label,
  options,
  value,
  choose,
}: {
  label: string
  options: readonly { id: T; label: ReactNode }[]
  value: T
  choose: (key: T) => void
}) {
  return (
    <div className="fl-segments" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          type="button"
          key={option.id}
          aria-pressed={option.id === value}
          onClick={() => choose(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
export function Field({
  label,
  error,
  hint,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  const fallback = useId()
  const key = id ?? fallback
  return (
    <div className="fl-field">
      <label htmlFor={key}>{label}</label>
      <input
        id={key}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? key + '-info' : undefined}
        {...props}
      />
      {(error || hint) && (
        <small id={key + '-info'} role={error ? 'alert' : undefined}>
          {error || hint}
        </small>
      )}
    </div>
  )
}
export function EmptyState({
  title,
  children,
  art,
  error = false,
}: {
  title: string
  children?: ReactNode
  art?: ReactNode
  error?: boolean
}) {
  return (
    <div className="fl-empty" data-ui="empty" role={error ? 'alert' : 'status'}>
      {art}
      <strong>{title}</strong>
      {children}
    </div>
  )
}
export function DialogPanel({
  title,
  children,
  onClose,
  compact = false,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  compact?: boolean
}) {
  const back = useRef<HTMLElement | null>(null)
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fl-overlay" />
        <Dialog.Content
          className={'fl-panel' + (compact ? ' fl-compact' : '')}
          aria-describedby={undefined}
          onEscapeKeyDown={(event) => {
            if (document.activeElement?.matches('[role="combobox"][aria-expanded="true"]'))
              event.preventDefault()
          }}
          onOpenAutoFocus={(event) => {
            back.current = document.activeElement as HTMLElement
            const focus = (event.target as HTMLElement).querySelector<HTMLElement>(
              '[data-initial-focus]',
            )
            if (focus) {
              event.preventDefault()
              focus.focus()
            }
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            const el = back.current
            if (el?.isConnected && el !== document.body) el.focus({ preventScroll: true })
            else document.getElementById('book-title')?.focus({ preventScroll: true })
          }}
        >
          <div className="fl-panel-head">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Action variant="plain" aria-label="Закрыть" className="fl-square">
                <X />
              </Action>
            </Dialog.Close>
          </div>
          <div className="fl-panel-body">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
