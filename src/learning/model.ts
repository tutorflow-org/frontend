import type { Models, Profile } from '../api/client'
import { initialLayout } from '../designbook/homeModel'
import { sampleById, samples, type Sample, type Template } from '../designbook/demo/exam'
import { variantTasks } from '../designbook/demo/variants'
import { questions, makeSheet, findQuestion, type TestSheet } from '../designbook/study'
import { pretty } from '../shared/time'
import type { Note } from './context'

type View = Models['LearningView']
type Change = Models['DeliveryChange']
type Settings = Models['LearningSettings']
type Progress = Models['AnswerProgress']
type Paper = { id: number; title: string; items: number[] }
type RecordView = Paper &
  Partial<TestSheet> & {
    revision: number
    owner: string
    card: string
    recipient: string
    material?: Models['Note']
    sent: string
  }
type Data = {
  sheets: TestSheet[]
  portrait: number | null
  dark: boolean
  writing: NonNullable<Settings['writing']>
  collections: Record<string, Template[]>
  layouts: Record<Profile['role'], typeof initialLayout>
  favorites: number[]
  opened: number[]
  seen: string[]
}
export type Snapshot = {
  remote: View
  data: Data
  notes: Note[]
}
export function installBank(bank: Models['PracticeBank']) {
  const papers = bank.variants as unknown as Paper[]
  const all = bank.questions as unknown as Sample[]
  if (
    !all.every(
      (q) => Number.isSafeInteger(q.id) && typeof q.topic === 'string' && Array.isArray(q.correct),
    )
  )
    throw Error('Не удалось прочитать задания')
  const exam = new Set(papers.flatMap((v) => v.items))
  questions.splice(0, questions.length, ...all.filter((q) => !q.exam))
  variantTasks.splice(0, variantTasks.length, ...all.filter((q) => exam.has(q.id)))
  samples.splice(0, samples.length, ...all.filter((q) => q.exam && !exam.has(q.id)))
  sampleById.clear()
  for (const q of all) if (q.exam) sampleById.set(q.id, q)
}
function progress(s: TestSheet): Progress {
  return {
    started: s.started || s.done,
    done: s.done,
    cursor: s.cursor,
    marks: s.marks,
    saved: s.saved,
  }
}
export function project(profile: Profile, view: View, bank: Models['PracticeBank']): Snapshot {
  const settings = view.settings
  const owner = profile.id
  const sheets: TestSheet[] = []
  const notes: Note[] = []
  for (const record of view.deliveries as unknown as RecordView[]) {
    const member = view.members.find((m) => m.card === record.card)
    const teacher = profile.role === 'tutor' ? profile.display_name : (member?.name ?? 'Репетитор')
    if (record.material) {
      notes.push({
        ...record.material,
        id: record.id,
        author: teacher,
        work: undefined,
        date: pretty(record.sent),
        kind: 'Конспект',
      })
      continue
    }
    if (!record.items.length || record.items.some((q) => !findQuestion(q)))
      throw Error('В банке отсутствует задание выданной работы')
    sheets.push({
      ...makeSheet(record.id, record.title, record.items, [0], record.due ?? ''),
      ...progress(record as TestSheet),
      source: record.source,
      reveal: record.reveal,
      format: record.format,
      submittedOn: record.submittedOn,
      scores: record.scores,
      corrections: record.corrections,
      checked: record.checked,
      reviews: record.reviews ?? {},
      assignment: {
        owner: record.owner,
        card: record.card,
        recipient: record.recipient,
        teacher,
        name: member?.name ?? 'Ученик',
      },
    })
  }
  if (profile.role === 'student')
    for (const v of bank.variants as unknown as Paper[]) {
      const result = view.attempts[String(v.id)] as Partial<TestSheet> | undefined
      const saved = settings.practice?.[v.id]
      sheets.push({
        ...makeSheet(v.id, v.title, v.items, [0], ''),
        ...saved,
        variant: true,
        format: 'test',
        reveal: 'end',
        scores: result?.scores ?? {},
        corrections: result?.corrections,
      })
    }
  return {
    remote: view,
    notes,
    data: {
      portrait: settings.portrait,
      dark: settings.dark,
      writing: settings.writing ?? {},
      opened: settings.opened ?? [],
      favorites: settings.favorites ?? [],
      seen: settings.seen ?? [],
      sheets,
      collections: {
        [owner]: (settings.templates ?? []).map((t) => ({
          ...t,
          position: t.position ?? undefined,
        })),
      },
      layouts: {
        student: initialLayout,
        tutor: initialLayout,
        [profile.role]: { ...initialLayout, ...settings.layout },
      },
    },
  }
}
function preferences(profile: Profile, d: Data): Settings {
  return {
    portrait: d.portrait,
    dark: d.dark,
    layout: d.layouts[profile.role],
    templates: d.collections[profile.id] ?? [],
    writing: d.writing,
    opened: d.opened,
    favorites: d.favorites,
    seen: d.seen,
    practice: Object.fromEntries(
      d.sheets.filter((s) => s.variant && s.started).map((s) => [s.id, progress(s)]),
    ),
  }
}
export function changes(
  profile: Profile,
  base: Snapshot,
  next: Data,
): { body: Models['LearningChange']; more: boolean } | null {
  const items: Change[] = []
  let more = false
  const previous = new Map(base.data.sheets.map((s) => [s.id, s]))
  const revisions = new Map(base.remote.deliveries.map((r) => [r.id, Number(r.revision)]))
  const settings = preferences(profile, next)
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y)
  const changed = !same(preferences(profile, base.data), settings)
  for (const sheet of next.sheets) {
    if (!sheet.assignment) continue
    const old = previous.get(sheet.id)
    if (!old) {
      items.push({
        id: sheet.id,
        revision: 0,
        card: sheet.assignment.card,
        recipient: sheet.assignment.recipient,
        source: sheet.source,
        due: sheet.due,
        reveal: sheet.reveal,
      })
      continue
    }
    const id = { id: sheet.id, revision: revisions.get(sheet.id)! }
    if (profile.role === 'student') {
      if (!same(progress(old), progress(sheet))) items.push({ ...id, progress: progress(sheet) })
    } else if (old.due !== sheet.due) items.push({ ...id, due: sheet.due })
    else if (!old.checked && sheet.checked) items.push({ ...id, checked: true })
    else {
      // The API accepts one change per delivery revision. Queue any further reviews.
      let queued = false
      for (const q of sheet.items) {
        const history = sheet.reviews[q]
        const prev = old.reviews[q]?.length ?? 0
        if (history && history.length > prev) {
          if (queued || history.length > prev + 1) more = true
          if (!queued) items.push({ ...id, grade: history[prev], question: q })
          queued = true
        }
      }
    }
  }
  if (!changed && !items.length) return null
  return {
    more: more || items.length > 150,
    body: {
      revision: base.remote.revision,
      settings: changed ? settings : undefined,
      changes: items.slice(0, 150),
    },
  }
}
