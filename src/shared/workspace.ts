import { createContext, useContext, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Lesson, Profile, Student } from '../api/client'
import { Failure } from '../api/client'

export type Panel = 'lesson' | 'student' | 'new-lesson' | 'new-student' | 'settings'
export type PanelOptions = {
  id?: string
  date?: string
  start?: string
  student?: string
  edit?: boolean
}
export interface Workspace {
  saved: { current: boolean }
  profile: Profile
  students: Student[]
  lessons: Lesson[]
  zone: string
  now: number
  today: string
  open: (panel: Panel, options?: PanelOptions, replace?: boolean) => void
  close: () => void
  notify: (text: string) => void
  logout: () => void
}
export const WorkspaceContext = createContext<Workspace | null>(null)
export function useWorkspace() {
  const context = useContext(WorkspaceContext)
  if (!context) throw new Error('Кабинет недоступен')
  return context
}
export function useCommand() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Failure>()
  const key = useRef<string | null>(null)
  const busy = useRef(false)
  const qc = useQueryClient()
  async function run<T>(
    send: (id: string) => Promise<T>,
    after: (result: T) => void,
    refresh = true,
  ) {
    if (busy.current) return
    busy.current = true
    setError(undefined)
    setPending(true)
    try {
      key.current ??= crypto.randomUUID()
      const result = await send(key.current)
      key.current = null
      if (refresh) await qc.invalidateQueries({ queryKey: ['workspace'] })
      after(result)
    } catch (e) {
      if (e instanceof Failure && e.status < 500) key.current = null
      setError(
        e instanceof Failure
          ? e
          : new Failure(
              0,
              'offline',
              'Не удалось получить ответ. Проверьте соединение и повторите действие.',
            ),
      )
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  return { pending, error, run, clear: () => setError(undefined) }
}
