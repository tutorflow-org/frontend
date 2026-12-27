import type { ReactNode } from 'react'
import { ArrowUpRight, RefreshCw, WifiOff } from 'lucide-react'
import { Scholar as GraduationCap, Easel as Presentation } from '../ui/fenloop/Marks'
import { Action, EmptyState, Segments, Tag } from '../ui/fenloop/Controls'
import type { ExampleState } from './model'
import { useBook } from './state'

export function RoleSwitch() {
  const { role, setRole } = useBook()
  return (
    <Segments
      label="Роль в примере"
      options={[
        {
          id: 'tutor',
          label: (
            <>
              <Presentation />
              Репетитор
            </>
          ),
        },
        {
          id: 'student',
          label: (
            <>
              <GraduationCap />
              Ученик
            </>
          ),
        },
      ]}
      value={role}
      choose={setRole}
    />
  )
}
export function Jump({ id, children }: { id: string; children: ReactNode }) {
  return (
    <a className="bk-jump" href={'#' + id}>
      {children}
      <ArrowUpRight size={16} aria-hidden />
    </a>
  )
}
export function Title({
  title,
  sub,
  children,
  draft = false,
}: {
  title: string
  sub?: string
  children?: ReactNode
  draft?: boolean
}) {
  return (
    <div className="bk-title">
      <div>
        <div className="bk-row">
          <h1 id="book-title" tabIndex={-1}>
            {title}
          </h1>
          {draft && <Tag tone="lilac">Концепт</Tag>}
        </div>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  )
}
export function Guide({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="bk-guide">
      <strong>{title}</strong>
      <div>{children}</div>
    </aside>
  )
}
export function Example({
  state,
  retry,
  empty,
  children,
}: {
  state: ExampleState
  retry: () => void
  empty: ReactNode
  children: ReactNode
}) {
  if (state === 'loading')
    return (
      <div className="bk-skeleton" role="status" aria-label="Загрузка">
        <i />
        <i />
        <i />
        <span>Загружаем данные…</span>
      </div>
    )
  if (state === 'error')
    return (
      <EmptyState error title="Не удалось загрузить данные" art={<WifiOff size={34} />}>
        <span>Проверьте соединение и попробуйте ещё раз.</span>
        <Action variant="quiet" onClick={retry}>
          <RefreshCw />
          Повторить
        </Action>
      </EmptyState>
    )
  if (state === 'empty') return <>{empty}</>
  return <>{children}</>
}
