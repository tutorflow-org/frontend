import type { Models } from '../../api/client'

export function photoError(file: Pick<File, 'type' | 'size'>) {
  if (file.type !== 'image/png' && file.type !== 'image/jpeg')
    return 'Выберите фотографию в формате JPEG или PNG.'
  if (!file.size) return 'Файл пуст. Выберите другую фотографию.'
  if (file.size > 5_000_000) return 'Фотография больше 5 МБ. Выберите файл поменьше.'
  return ''
}

export const isUuid = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)

export function resultLabel({ grade, grading, maximum }: Models['HistoryView']['results'][number]) {
  if (grade == null) return 'Без оценки'
  if (grading === 'mark') return 'Оценка ' + grade
  if (grading === 'points') return maximum == null ? grade : grade + ' из ' + maximum
  if (grading === 'pass') return Number(grade) === 1 ? 'Зачтено' : 'Не зачтено'
  return grade
}

export function ticketStatus(status: string) {
  if (status === 'closed') return 'Закрыто'
  if (status === 'answered') return 'Есть ответ'
  return 'Открыто'
}

export function requestKey(previous: { signature: string; key: string } | null, payload: unknown) {
  const signature = JSON.stringify(payload)
  return previous?.signature === signature ? previous : { signature, key: crypto.randomUUID() }
}
