import { uuid } from '../model'
import { student, type Store } from './store'

// Keep the original examples for existing workspaces. A linked account always
// controls its image, including an explicit choice of initials.
const samples = new Map([0, 1, 2, 3, 2, 3, 0, 1].map((face, i) => [uuid(100 + i), face]))

export function portraits(db: Store) {
  const pictures = new Map<string, number | undefined>()
  for (const { profile, portrait } of db.accounts) {
    pictures.set(
      profile.id,
      portrait === undefined && profile.id === student ? 0 : (portrait ?? undefined),
    )
  }
  for (const card of db.cards) {
    pictures.set(card.id, card.link ? pictures.get(card.link) : samples.get(card.id))
  }
  return pictures
}
