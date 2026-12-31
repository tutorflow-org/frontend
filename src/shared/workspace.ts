import { createContext, useContext } from 'react'
import type { Lesson, Profile, Student } from '../api/client'
import type { workspaceApi } from '../api/client'

export type Panel =
  | 'lesson'
  | 'student'
  | 'new-lesson'
  | 'new-student'
  | 'settings'
  | 'share'
  | 'library'
  | 'material'
  | 'assign'
  | 'homework'
export type PanelOptions = {
  id?: string
  date?: string
  start?: string
  student?: string
  lesson?: string
  edit?: boolean
}
export interface Workspace {
  api: ReturnType<typeof workspaceApi>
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
  inviteLink?: (token: string) => string
  saveTopic?: (owner: string, id: string, value: string, following: boolean) => boolean
  guardian?: {
    read: (owner: string, id: string) => string
    save: (owner: string, id: string, text: string) => void
  }
}
export const WorkspaceContext = createContext<Workspace | null>(null)
export function useWorkspace() {
  const context = useContext(WorkspaceContext)
  if (!context) throw new Error('Кабинет недоступен')
  return context
}
