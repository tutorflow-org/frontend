import type { Models } from '../../api/client'

export type Entry = Models['AssessmentView']
export type Card = Models['AuthorCard']
export type Issue = Models['StudentTestView'] | Models['TutorTestView']
export type Attempt = Models['AttemptView']
export type ExamItem = Models['ExamItem']
export type Answer = Models['AnswerInput']
export const pageSize = 12
export const kinds: Record<Card['kind'], string> = {
  short: 'Краткий ответ',
  single: 'Один вариант',
  multiple: 'Несколько вариантов',
  free: 'Развёрнутый ответ',
  file: 'Файл',
}
export function blankCard(): Card {
  return {
    kind: 'short',
    blocks: [{ kind: 'text', value: '' }],
    options: [],
    keys: [],
    max_points: 1,
    manual: false,
  }
}

export function asInput(card: Card): Models['AssessmentInput']['cards'][number] {
  if (card.bank_version_id) return { bank_version_id: card.bank_version_id }
  if (card.external_id) return { external_id: card.external_id }
  const {
    kind,
    title,
    blocks,
    keys,
    options,
    manual,
    max_points,
    correct_feedback,
    partial_feedback,
    incorrect_feedback,
  } = card
  return {
    kind,
    title,
    blocks,
    keys,
    options,
    manual,
    max_points,
    correct_feedback,
    partial_feedback,
    incorrect_feedback,
  }
}

export function examProblems(
  template: Models['TemplateView'],
  selected: ExamItem[],
  full: boolean,
) {
  const missing = full
    ? template.maxima.map((_, i) => i + 1).filter((n) => !selected.some((q) => q.position === n))
    : []
  const incompatible = template.groups.flatMap((group) => {
    const members = selected.filter((q) => group.includes(q.position))
    return members.length &&
      (!members[0]!.passage || members.some((q) => q.passage !== members[0]!.passage))
      ? members.map((q) => q.position)
      : []
  })
  return { missing, incompatible }
}

export function canRecheck(card: Models['PublicCard']): card is Card {
  return (
    'keys' in card &&
    !card.origin &&
    !(card as Card).manual &&
    card.kind !== 'free' &&
    card.kind !== 'file'
  )
}
export function answerValid(kind: Card['kind'], answer: Answer) {
  const count = answer.selected?.length ?? 0
  const files = answer.files?.length ?? 0
  const text = answer.text ?? ''
  if (kind === 'single' || kind === 'multiple')
    return count > 0 && (kind === 'multiple' || count === 1) && !files && !text
  if (kind === 'short') return !!text.trim() && text.length <= 500 && !count && !files
  return !count && files <= 5 && (kind === 'file' ? files > 0 && !text : files > 0 || !!text.trim())
}

export function timeLeft(until: string, now: number) {
  const seconds = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000))
  const two = (v: number) => String(v).padStart(2, '0')
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(two)
    .join(':')
}
export function issueStatus(issue: Models['IssueSummary'], now: number) {
  if (issue.cancelled_at) return 'Отменён'
  if (issue.archived) return 'В архиве'
  if (issue.active_attempt) return 'В работе'
  if (issue.needs_review) return 'На проверке'
  if (issue.best != null) return 'Проверен'
  if (issue.due_at && Date.parse(issue.due_at) <= now) return 'Срок истёк'
  return 'Выдан'
}
export function statusOf(attempt: Attempt) {
  if (attempt.stopped_at) return 'Остановлена'
  if (!attempt.submitted_at) return 'В работе'
  if (attempt.pending) return 'На проверке — ' + attempt.pending
  return attempt.score + ' из ' + attempt.max_points
}
