import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { X } from 'lucide-react'
import { useSave } from '../../shared/useCommand'
import { useWorkspace } from '../../shared/workspace'
import { Notice } from '../../ui/primitives'
import { ConflictNotice, confirmSlots } from './ConflictNotice'

type Cancellation = { id: string; version: string }
type Undo = {
  offer: (cancelled: Cancellation) => void
  clear: () => void
  lessonId?: string
  pending: boolean
  prompt: ReactNode
}
const UndoContext = createContext<Undo | null>(null)
export function useLessonUndo() {
  const state = useContext(UndoContext)
  if (!state) throw new Error('Возврат занятия недоступен')
  return state
}

export function LessonUndoProvider({ children }: { children: ReactNode }) {
  const { api, zone, notify } = useWorkspace()
  const [params] = useSearchParams()
  const [target, setTarget] = useState<Cancellation>()
  const cmd = useSave()
  useEffect(() => {
    if (!target || cmd.pending || cmd.error) return
    const timeout = setTimeout(() => setTarget(undefined), 10000)
    return () => clearTimeout(timeout)
  }, [target, cmd.pending, cmd.error])
  function clear() {
    setTarget(undefined)
    cmd.clear()
  }
  function offer(cancelled: Cancellation) {
    notify('')
    cmd.clear()
    setTarget(cancelled)
  }
  const conflicts = cmd.error?.conflicts ?? []
  function restore() {
    if (!target) return
    void cmd.run(
      api.restoreLesson(target.id, {
        status: 'cancelled',
        version: target.version,
        confirmed_overlaps: confirmSlots(conflicts),
      }),
      () => {
        clear()
        notify('Занятие возвращено в расписание')
      },
    )
  }
  const prompt = target && (
    <div className="lesson-undo" data-ui="lesson-undo">
      <div role="status">
        Занятие отменено
        <button type="button" disabled={cmd.pending} onClick={restore}>
          {conflicts.length ? 'Вернуть с пересечением' : 'Вернуть'}
        </button>
        <button type="button" aria-label="Скрыть возврат" onClick={clear}>
          <X size={15} />
        </button>
      </div>
      {conflicts.length ? (
        <ConflictNotice conflicts={conflicts} zone={zone} />
      ) : (
        <Notice error={cmd.error} retryOriginal={cmd.retryOriginal} />
      )}
    </div>
  )
  return (
    <UndoContext.Provider
      value={{ offer, clear, lessonId: target?.id, pending: cmd.pending, prompt }}
    >
      {children}
      {target && !params.has('panel') && <div className="toast">{prompt}</div>}
    </UndoContext.Provider>
  )
}
