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
  if (work.grading === 'mark') return 'Оценка ' + grade
  if (work.grading === 'points') return grade + ' из ' + work.maximum
  return Number(grade) === 1 ? 'Зачтено' : 'Не зачтено'
}

export function moment(value: string, zone: string) {
  return (
    pretty(dateOf(value, zone), { day: 'numeric', month: 'long', year: 'numeric' }) +
    ' в ' +
    clock(value, zone)
  )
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

export function dueInput(value: string | null, zone: string) {
  return value ? dateOf(value, zone) + 'T' + clock(value, zone) : ''
}

export function deadline(value: string, zone: string, original: string | null = null) {
  if (!value) return null
  if (original && dueInput(original, zone) === value) return original
  return localStart(value.slice(0, 10), value.slice(11), zone)
}
