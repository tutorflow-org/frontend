import { Failure, workspaceApi, type Models, type Profile } from '../api/client'
import { changes, project, type Snapshot } from './model'
import { deliveryId, type Member } from './context'

type Data = Snapshot['data']
type State = { base: Snapshot; draft: Data; error?: string; pending: boolean }
type Batch = { more?: boolean; body: Models['LearningChange']; key: string; target: Data }

export class LearningSync {
  private state: State
  private api: ReturnType<typeof workspaceApi>
  private listeners = new Set<() => void>()
  private timer?: number
  private inflight?: Promise<void>
  private batch?: Batch
  private generation = 0
  constructor(
    private profile: Profile,
    view: Models['LearningView'],
    private bank: Models['PracticeBank'],
    private publish: (view: Models['LearningView']) => void,
  ) {
    const base = project(profile, view, bank)
    this.api = workspaceApi(profile.id)
    this.state = { base, draft: base.data, pending: false }
  }
  get = () => this.state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  private notify(state: State) {
    this.state = state
    for (const listener of this.listeners) listener()
  }
  receive(view: Models['LearningView']) {
    if (this.state.pending || this.state.base.remote === view) return
    const base = project(this.profile, view, this.bank)
    this.notify({ base, draft: base.data, pending: false })
  }
  read = (key: string) => this.state.draft[key as keyof Data]
  write = (key: string, action: unknown) => {
    const current = this.read(key)
    const value = typeof action === 'function' ? action(current) : action
    if (Object.is(current, value)) return
    const draft = { ...this.state.draft, [key]: value }
    this.notify({ ...this.state, draft, pending: true })
    window.clearTimeout(this.timer)
    if (!this.state.error)
      this.timer = window.setTimeout(() => void this.flush().catch(() => {}), 250)
  }
  flush = (): Promise<void> => {
    window.clearTimeout(this.timer)
    if (this.inflight) return this.inflight
    this.inflight = this.run().finally(() => {
      this.inflight = undefined
    })
    return this.inflight
  }
  send = async (member: Member, material: Models['Note']) => {
    await this.flush()
    const { base, draft } = this.state
    this.batch = {
      target: draft,
      key: crypto.randomUUID(),
      body: {
        revision: base.remote.revision,
        changes: [
          {
            card: member.card,
            recipient: member.recipient,
            revision: 0,
            id: deliveryId(),
            material,
          },
        ],
      },
    }
    this.notify({ ...this.state, pending: true })
    await this.flush()
  }
  private async run() {
    const generation = this.generation
    while (this.state.pending) {
      const { base, draft } = this.state
      if (!this.batch) {
        const next = changes(this.profile, base, draft)
        if (!next) {
          this.notify({ base, draft: base.data, pending: false })
          return
        }
        this.batch = { ...next, target: draft, key: crypto.randomUUID() }
      }
      const batch = this.batch
      try {
        const view = await this.api.changeLearning(batch.body, batch.key)
        if (generation !== this.generation) return
        const saved = project(this.profile, view, this.bank)
        this.batch = undefined
        const newer = batch.more || this.state.draft !== batch.target
        const next = newer ? this.state.draft : saved.data
        this.notify({ base: saved, draft: next, pending: newer })
        this.publish(view)
      } catch (error) {
        if (generation === this.generation) {
          const message =
            error instanceof Failure ? error.message : 'Связь потеряна. Изменения ещё не сохранены.'
          this.notify({ ...this.state, error: message })
        }
        throw error
      }
    }
  }
  dispose = () => {
    window.clearTimeout(this.timer)
    this.generation++
  }
}
