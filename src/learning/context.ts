import { createContext, useContext, useState } from 'react'
import type { Profile, Models } from '../api/client'
import type { library } from '../designbook/study'
import { read, ownerCards } from '../designbook/demo/store'
import { connection } from '../designbook/demo/people'
import { portraits } from '../designbook/demo/portraits'

export type Note = (typeof library)[number]
export type Member = Models['LearningMember']
export type LiveData = {
  profile: Profile
  members: Member[]
  notes: Note[]
  read: (key: string) => unknown
  write: (key: string, update: unknown) => void
  flush: () => Promise<void>
  send: (member: Member, note: Models['Note']) => Promise<void>
}
export const LearningContext = createContext<LiveData | null>(null)
export const useLive = () => useContext(LearningContext)
export function useCards() {
  const live = useLive()
  const [opened] = useState(Date.now)
  if (live)
    return live.members.map((m) => ({
      id: m.card,
      name: m.name,
      link: m.recipient ?? undefined,
      archived_at: m.archived,
      portrait: m.portrait ?? undefined,
      state: m.recipient
        ? 'connected'
        : !m.expires
          ? 'none'
          : Date.parse(m.expires) <= opened
            ? 'expired'
            : 'pending',
    }))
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
