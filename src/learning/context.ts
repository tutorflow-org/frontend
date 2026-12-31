import { createContext, useContext } from 'react'
import type { Profile } from '../api/client'
import type { library } from '../designbook/study'
import { read, ownerCards } from '../designbook/demo/store'
import { connection } from '../designbook/demo/people'
import { portraits } from '../designbook/demo/portraits'
import { useQuery } from '@tanstack/react-query'
import { useWorkspace } from '../shared/workspace'
import { expiredInvitation } from '../features/connections/invitation'

export type Note = (typeof library)[number] & { card: string; owner: string; sent: string }
export type LiveData = {
  profile: Profile
  notes: Note[]
  read: (key: string) => unknown
  write: (key: string, update: unknown) => void
}
export const LearningContext = createContext<LiveData | null>(null)
export const useLive = () => useContext(LearningContext)
export function useCards() {
  const live = useLive()
  if (live) return []
  const db = read()
  const pictures = portraits(db)
  return ownerCards(db, db.selected.tutor).map((c) => ({
    ...c,
    portrait: pictures.get(c.id),
    state: connection(db, c).state,
  }))
}
export function deliveryId() {
  const [hi, lo] = crypto.getRandomValues(new Uint32Array(2))
  return 1 + (hi! % 0x100000) * 0x100000000 + lo!
}

export function useConnectionState(id: string, enabled = true) {
  const { api, profile, now } = useWorkspace()
  const live = useLive()
  const q = useQuery({
    queryKey: ['workspace', 'connection', profile.id, id],
    queryFn: ({ signal }) => api.connection(id, signal),
    enabled: !!live && enabled,
    staleTime: 20000,
    refetchInterval: (query) => (query.state.data?.state === 'pending' ? 15000 : false),
    gcTime: 0,
  })
  if (q.isError) return 'unavailable'
  const state = q.data?.state
  return state === 'pending' && expiredInvitation(q.data?.expires_at ?? null, now)
    ? 'expired'
    : (state ?? 'loading')
}
