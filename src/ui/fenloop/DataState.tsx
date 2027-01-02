import type { ReactNode } from 'react'
import { RefreshCw, LoaderCircle, Inbox, PencilLine } from 'lucide-react'
import './dataState.css'

type Props = { children: ReactNode } & (
  { kind: 'error'; retry: () => void } | { kind: 'loading' | 'empty' | 'dirty' }
)
const icons = { loading: LoaderCircle, error: RefreshCw, empty: Inbox, dirty: PencilLine }
export function DataState(props: Props) {
  const Icon = icons[props.kind]
  return (
    <div
      className="fl-data-state"
      data-kind={props.kind}
      role={props.kind === 'error' ? 'alert' : 'status'}
    >
      <Icon size={20} aria-hidden />
      <span>{props.children}</span>
      {props.kind === 'error' && (
        <button type="button" onClick={props.retry}>
          Повторить загрузку
        </button>
      )}
    </div>
  )
}
