import type { Models } from '../../api/client'
import { clock, dateOf, localStart, pretty } from '../../shared/time'

export type Work = Models['TeacherWork'] | Models['StudentWork']
export type Details = Models['TeacherDetails'] | Models['StudentDetails']
export const statusLabels: Record<Work['status'], string> = {
  assigned: 'Выдано',
  submitted: 'На проверке',
  revision: 'На доработке',
  graded: 'Проверено',
  cancelled: 'Отменено',
}

export function gradeLabel(work: Work, grade: string | null) {
  if (grade === null) return ''
  if (work.grading === 'mark') return 'Оценка ' + Number(grade)
  if (work.grading === 'points')
    return work.maximum === null ? grade : Number(grade) + ' из ' + Number(work.maximum)
  return Number(grade) === 1 ? 'Зачтено' : 'Не зачтено'
}

export type StudentFilter = 'needed' | 'overdue'

// Срок ограничивает сдачу и замену, но не отменяет уже принятый ответ.
export function studentState(work: Work, now: number) {
  const pending = work.status === 'assigned' || work.status === 'revision'
  const expired = !!work.due_at && Date.parse(work.due_at) <= now
  const needed = pending && !work.archived && !expired
  const overdue = pending && !work.archived && expired
  const action =
    work.status === 'revision'
      ? 'На доработке'
      : work.completion === 'check'
        ? 'Отметить выполнение'
        : 'Прислать решение'
  return { needed, overdue, expired, action: needed ? action : null }
}

export function workStatus(work: Work, now: number) {
  const label = statusLabels[work.status]
  const state = studentState(work, now)
  const student = 'student_id' in work ? null : state
  const action = student?.action
  return {
    label,
    result: gradeLabel(work, work.grade),
    hint: student && work.archived ? 'Занятия приостановлены' : action !== label ? action : null,
    overdue: state.overdue,
  }
}

export function moment(value: string, zone: string) {
  return (
    pretty(dateOf(value, zone), { day: 'numeric', month: 'long', year: 'numeric' }) +
    ' в ' +
    clock(value, zone)
  )
}

export function workTimeLabel(value: string, zone: string, today: string) {
  const date = dateOf(value, zone)
  const year = date.slice(0, 4)
  const suffix = year === today.slice(0, 4) ? '' : ' ' + year
  return pretty(date) + suffix + ', ' + clock(value, zone)
}

export function returnDeadline(value: string | null, now: number) {
  return value && Date.parse(value) > now ? value : null
}

export function canReview(work: Work, mode: 'grade' | 'return') {
  if (!('student_id' in work) || work.archived || work.disconnected || work.status === 'cancelled')
    return false
  if (!work.connection_id) return mode === 'grade'
  return work.status === 'submitted' || work.status === 'graded'
}

export function answerUnavailable(work: Work, now: number) {
  if ('student_id' in work) return 'Доступна только история.'
  if (work.archived) return 'Занятия приостановлены. Доступна только история.'
  if (work.status === 'cancelled') return 'Задание отменено.'
  if (work.status === 'graded') return 'Работа уже проверена.'
  if (studentState(work, now).expired)
    return work.status === 'submitted'
      ? 'Срок сдачи истёк. На проверке осталось последнее отправленное решение.'
      : 'Срок сдачи истёк.'
  return ''
}

// Сохранение черновика в другой вкладке не меняет версию самой работы.
export function draftChanged(before: Details, after: Details) {
  if (!('draft' in before && 'draft' in after)) return false
  const first = before.draft
  const last = after.draft
  return (
    first?.text !== last?.text ||
    first?.files.length !== last?.files.length ||
    !!first?.files.some((id, i) => id !== last?.files[i])
  )
}

export function dueInput(value: string | null, zone: string) {
  return value ? dateOf(value, zone) + 'T' + clock(value, zone) : ''
}

export function deadline(value: string, zone: string, original: string | null = null) {
  if (!value) return null
  if (original && dueInput(original, zone) === value) return original
  return localStart(value.slice(0, 10), value.slice(11), zone)
}
