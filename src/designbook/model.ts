import type { Lesson, StudentLesson, CalendarLesson } from '../api/client'
import { shift, localStart, clock, pretty, dateOf, cap } from '../shared/time'

export const today = '2026-12-23'
export const zone = 'Europe/Moscow'
export const now = Date.parse(localStart(today, '14:15', zone))
export const invitationExpiry = localStart(shift(today, 7), '14:15', zone)
export const students = [
  'Анна Смирнова',
  'Миша Орлов',
  'Соня Ким',
  'Лев Белов',
  'Саша Власова',
  'Кирилл Ли',
  'Полина Козлова',
  'Роман Егоров',
]
export const studentChoices = students.map((name, i) => ({
  name,
  id: uuid(i + 100),
  portrait: i,
}))
export type Role = 'tutor' | 'student'
export type ExampleState = 'ready' | 'loading' | 'empty' | 'error'
export type Work = 'fraction' | 'reading'
export type Panel =
  | { kind: 'lesson'; row: CalendarLesson }
  | { kind: 'plan'; conflict?: boolean; student?: number; date?: string; time?: string }
  | { kind: 'student'; index: number }
  | { kind: 'work'; item: Work; role: Role }
  | { kind: 'payment'; paid: boolean; other?: boolean }
  | { kind: 'search' }
  | { kind: 'move'; row: Lesson }
  | { kind: 'read'; id: number }
  | { kind: 'assign'; student?: number; template?: string }
  | { kind: 'quiz'; id: number; inspect?: boolean; initialQuestion?: number }
  | { kind: 'layout'; role: Role }
  | { kind: 'profile'; role: Role }
  | { kind: 'inbox'; role: Role }
  | { kind: 'material' }
export const states = [
  { id: 'ready', label: 'С данными' },
  { id: 'empty', label: 'Пусто' },
  { id: 'loading', label: 'Загрузка' },
  { id: 'error', label: 'Ошибка' },
] as const
export const dayLabel = (date: string) =>
  cap(pretty(date, { weekday: 'long', day: 'numeric', month: 'long' }))
export const span = (row: CalendarLesson) =>
  clock(row.starts_at, zone) +
  '–' +
  clock(row.ends_at, zone) +
  (dateOf(row.ends_at, zone) === lessonDate(row) ? '' : ' (+1 день)')
export const lessonDate = (row: CalendarLesson) => dateOf(row.starts_at, zone)
export function portrait(row: CalendarLesson) {
  if ('tutor_name' in row) return undefined
  const index = studentChoices.findIndex((person) => person.id === row.student_id)
  return index < 0 ? undefined : index
}
export function uuid(id: number) {
  return '10000000-0000-4000-8000-' + String(id).padStart(12, '0')
}
export function lesson(
  index: number,
  date: string,
  time: string,
  duration = 60,
  price = 1500,
  id = 1,
): Lesson {
  const start = localStart(date, time, zone)
  const end = Date.parse(start) + duration * 60000
  return {
    id: uuid(id),
    student_id: uuid(index + 100),
    student_name: students[index]!,
    starts_at: start,
    ends_at: new Date(end).toISOString(),
    status: 'planned',
    requires_mark: end <= now,
    price,
    paid_on: null,
    payment_version: null,
    series_id: null,
    series_index: null,
    series_timezone: null,
    series_date: null,
    series_days: null,
    series_until: null,
    series_start_time: null,
    series_duration: null,
    series_price: null,
    is_exception: false,
    student_archived: false,
    version: uuid(id + 300),
  }
}
export const tutorPlan: Lesson[] = [
  {
    ...lesson(3, shift(today, -2), '11:00', 60, 1800, 1010),
    status: 'completed',
    requires_mark: false,
  },
  lesson(1, shift(today, -1), '16:30', 45, 1200, 1011),
  lesson(0, today, '14:00', 60, 1500, 1012),
  { ...lesson(1, today, '15:30', 45, 1200, 1013), series_id: uuid(1234) },
  lesson(2, today, '17:00', 60, 1800, 1014),
  lesson(3, today, '18:30', 90, 1800, 1015),
  lesson(3, shift(today, 1), '12:00', 60, 1800, 1016),
  lesson(0, shift(today, 1), '16:00', 60, 1500, 1017),
  // A full Friday exercises the compact day list and its link to the entire schedule.
  lesson(4, shift(today, 2), '09:00', 60, 1500, 1023),
  lesson(5, shift(today, 2), '10:15', 60, 1500, 1024),
  lesson(6, shift(today, 2), '11:30', 45, 1200, 1025),
  lesson(7, shift(today, 2), '12:30', 60, 1500, 1026),
  lesson(2, shift(today, 2), '14:00', 60, 1800, 1018),
  lesson(1, shift(today, 2), '17:00', 45, 1200, 1019),
  lesson(3, shift(today, 2), '19:00', 60, 1800, 1020),
  { ...lesson(2, shift(today, 3), '13:00', 60, 1800, 1021), status: 'cancelled' },
  lesson(0, shift(today, 5), '12:00', 60, 1500, 1022),
]
export const tutors = ['Мария Волкова', 'Илья Соколов']
function studentSlot(
  id: number,
  index: number,
  date: string,
  time: string,
  overlaps = false,
): StudentLesson {
  const start = localStart(date, time, zone)
  return {
    id: uuid(id),
    tutor_id: uuid(index + 200),
    tutor_name: tutors[index]!,
    starts_at: start,
    ends_at: new Date(Date.parse(start) + 3600000).toISOString(),
    status: 'planned',
    overlaps,
  }
}
export const studentPlan: StudentLesson[] = [
  studentSlot(2011, 0, today, '14:00'),
  studentSlot(2012, 1, today, '18:00'),
  studentSlot(2013, 0, shift(today, 1), '16:00', true),
  studentSlot(2014, 1, shift(today, 1), '16:30', true),
  studentSlot(2015, 1, shift(today, 3), '15:00'),
]
export function publicPlan(plan: Lesson[]) {
  const rows = studentPlan.filter((item) => item.tutor_id !== uuid(200))
  // Anna is already connected for the entire sample week. Project only the fields of StudentLessonView.
  const mine = plan.filter(
    (l): l is Lesson & { status: StudentLesson['status'] } =>
      !l.student_archived &&
      l.student_id === uuid(100) &&
      (l.status === 'planned' || l.status === 'completed' || l.status === 'cancelled'),
  )
  const all: StudentLesson[] = [
    ...rows,
    ...mine.map((l) => ({
      id: l.id,
      tutor_id: uuid(200),
      tutor_name: tutors[0]!,
      starts_at: l.starts_at,
      ends_at: l.ends_at,
      status: l.status,
      overlaps: false,
    })),
  ]
  return all
    .map((l) => ({
      ...l,
      overlaps: all.some(
        (r) =>
          l.status === 'planned' &&
          r.status === 'planned' &&
          l.tutor_id !== r.tutor_id &&
          Date.parse(l.starts_at) < Date.parse(r.ends_at) &&
          Date.parse(r.starts_at) < Date.parse(l.ends_at),
      ),
    }))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
}
export const exercises = {
  fraction: { name: 'Обыкновенные дроби', due: 'Сегодня до 18:00', date: today, tutor: tutors[0]! },
  reading: {
    name: 'Главная мысль текста',
    due: 'До 25 декабря, 17:00',
    date: shift(today, 2),
    tutor: tutors[1]!,
  },
}
export const contrast = (a: string, b: string) => {
  const luminance = (value: string) =>
    [0.2126, 0.7152, 0.0722].reduce((n, k, i) => {
      const v = parseInt(value.slice(1 + i * 2, 3 + i * 2), 16) / 255
      return n + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    }, 0)
  const x = luminance(a),
    y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
