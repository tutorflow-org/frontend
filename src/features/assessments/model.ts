import type { Models } from '../../api/client'

export type Entry = Models['AssessmentView']
export type Card = Models['AuthorCard']
export type Issue = Models['StudentTestView'] | Models['TutorTestView']
export type Attempt = Models['AttemptView']
export type ExamItem = Models['ExamItem']
export type Answer = Models['AnswerInput']
export const pageSize = 12
const plural = new Intl.PluralRules('ru')
export function quantity(n: number, one: string, few: string, many: string) {
  const form = plural.select(n)
  const word = form === 'one' ? one : form === 'few' || form === 'other' ? few : many
  return n.toLocaleString('ru-RU') + ' ' + word
}
export const pointsLabel = (n: number) => quantity(n, 'балл', 'балла', 'баллов')

export function questionState(
  attempt: Pick<Attempt, 'answers' | 'submitted_at' | 'grades'> | undefined,
  position: number,
  maximum: number,
) {
  const answered = !!attempt?.answers[position]
  if (!attempt?.submitted_at) return answered ? 'saved' : 'empty'
  const points = attempt.grades[position]?.points
  if (points == null) return 'pending'
  if (!answered && points === 0) return 'skipped'
  if (points === maximum) return 'full'
  return points > 0 ? 'partial' : 'zero'
}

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
export function answerValid(
  kind: Card['kind'],
  answer: Answer,
  origin?: Models['PublicCard']['origin'],
) {
  const count = answer.selected?.length ?? 0
  const files = answer.files?.length ?? 0
  const text = answer.text ?? ''
  if (kind === 'single' || kind === 'multiple')
    return count > 0 && (kind === 'multiple' || count === 1) && !files && !text
  if (kind === 'short') {
    const value = text.trim()
    if (!value || text.length > 500 || count || files) return false
    const mode = origin?.mode
    if (mode === 'number') return /^[+−-]?(?:[0-9]+(?:[.,][0-9]+)?|[.,][0-9]+)$/.test(value)
    if (mode === 'digits' || mode === 'seq') return /^[0-9]+$/.test(value)
    if (mode === 'single' || mode === 'multi' || mode === 'pairs') {
      if (
        !/^[1-9]+$/.test(value) ||
        [...value].some((n) => Number(n) > (origin?.list?.length ?? 0))
      )
        return false
      return mode === 'pairs'
        ? value.length === origin?.pairs?.length
        : new Set(value).size === value.length && (mode !== 'single' || value.length === 1)
    }
    return true
  }
  if (
    answer.paths?.length &&
    (origin?.template !== 'oge-math' || origin.position !== 22 || kind !== 'free')
  )
    return false
  if (origin?.themes?.length && (answer.theme == null || !origin.themes[answer.theme])) return false
  return (
    !count &&
    files <= 5 &&
    (kind === 'file' ? files > 0 && !text : files > 0 || !!text.trim() || !!answer.paths?.length)
  )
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

export const studentStates = {
  Выдан: { state: 'assigned', action: 'Начать' },
  'В работе': { state: 'started', action: 'Продолжить' },
  'На проверке': { state: 'submitted', action: 'Мои ответы' },
  Проверен: { state: 'graded', action: 'Результат' },
  'Срок истёк': { state: 'overdue', action: 'Подробнее' },
  Отменён: { state: 'cancelled', action: 'Подробнее' },
  'В архиве': { state: 'archived', action: 'Подробнее' },
}
export function statusOf(attempt: Attempt) {
  if (attempt.stopped_at) return 'Остановлена'
  if (!attempt.submitted_at) return 'В работе'
  if (attempt.pending) return 'На проверке — ' + attempt.pending
  return attempt.score + ' из ' + attempt.max_points
}
