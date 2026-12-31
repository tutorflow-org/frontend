import type { Lesson } from '../../api/client'
import { students, uuid, type Work } from '../model'
import {
  awaitingReview,
  expired,
  sheetQuestion,
  pointsFor,
  fractionPrompt,
  type Question,
  type TestSheet,
} from '../study'
import { isOutstanding, ownerCards, read, save, todayIn, tutor } from './store'

export const guardian = {
  read(owner: string, id: string) {
    const card = ownerCards(read(), owner).find((c) => c.id === id)
    if (!card) return ''
    if (card.guardian !== undefined) return card.guardian
    if (owner === tutor && id === uuid(100)) return 'Елена Смирнова, elena@example.test'
    if (owner === tutor && id === uuid(102)) return 'Алексей Ким, alex@example.test'
    return ''
  },
  save(owner: string, id: string, text: string) {
    const db = read()
    const card = ownerCards(db, owner).find((c) => c.id === id)
    if (card && !card.archived_at) {
      card.guardian = text
      save(db)
    }
  },
}

export function lessonSummary(rows: Lesson[], now: number) {
  const conducted = rows.filter((x) => x.status === 'completed')
  const due = conducted.filter(isOutstanding)
  const upcoming = rows.filter((x) => x.status === 'planned' && Date.parse(x.ends_at) > now)
  return {
    conducted,
    due,
    upcoming,
    debt: due.reduce((sum, row) => sum + row.price, 0),
    unmarked: rows.filter((x) => x.status === 'planned' && Date.parse(x.ends_at) <= now),
  }
}

type Totals = { right: number; wrong: number; skipped: number }
export type Topic = Totals & { name: string }
export type Mistake = {
  number: number
  question: Question
  answer: string[]
  comment?: string
}
export type WorkResult = {
  mistakes: Mistake[]
  key: string
  title: string
  status: 'active' | 'pending' | 'done'
  date?: string
  sent?: string
  due?: string
  sheet?: number
  item?: Work
  subtitle?: string
  topics: Topic[]
}
const empty = (): Totals => ({ right: 0, wrong: 0, skipped: 0 })
export const total = (t: Totals) => t.right + t.wrong + t.skipped
export const percent = (t: Totals) => (total(t) ? Math.round((100 * t.right) / total(t)) : 0)

export function summarize(topics: Topic[]) {
  const byTopic = new Map<string, Topic>()
  const sum = empty()
  for (const t of topics) {
    const entry = byTopic.get(t.name) ?? { name: t.name, ...empty() }
    for (const key of ['right', 'wrong', 'skipped'] as const) {
      entry[key] += t[key]
      sum[key] += t[key]
    }
    byTopic.set(t.name, entry)
  }
  const rows = [...byTopic.values()].sort((a, b) => percent(a) - percent(b) || b.wrong - a.wrong)
  return {
    sum,
    rows,
    practice: rows.filter((t) => t.wrong + t.skipped >= 2 && t.right < total(t) * 0.8),
  }
}

function gradedTest(sheet: TestSheet, today: string): WorkResult {
  const paper = sheet.format === 'paper'
  const mistakes: Mistake[] = []
  const topics =
    sheet.done && !paper && sheet.format !== 'practice'
      ? sheet.items.flatMap((id, index) => {
          const question = sheetQuestion(sheet, id)
          const answer = sheet.saved[id] ?? []
          if (question.written && !sheet.reviews[id]?.length && answer.length) return []
          const result = { name: question.topic, ...empty() }
          if (pointsFor(sheet, id) > 0) result.right++
          else if (answer.some((v) => v.trim())) {
            result.wrong++
            mistakes.push({
              number: index + 1,
              question,
              answer,
              comment: sheet.reviews[id]?.at(-1)?.comment,
            })
          } else result.skipped++
          return result
        })
      : []
  return {
    key: 'quiz-' + sheet.id,
    sheet: sheet.id,
    title: sheet.title,
    topics,
    mistakes,
    status: sheet.done
      ? (paper && !sheet.checked) || awaitingReview(sheet).length
        ? 'pending'
        : 'done'
      : 'active',
    subtitle:
      paper && sheet.checked
        ? 'Проверено'
        : sheet.format === 'practice' && sheet.done
          ? 'Тренировка завершена'
          : expired(sheet, today)
            ? 'Срок прошёл'
            : sheet.started && !sheet.done
              ? 'В работе'
              : undefined,
    sent: sheet.sent,
    due: sheet.due || undefined,
    date: sheet.done ? sheet.submittedOn : sheet.due || undefined,
  }
}

// Completed practice examples only belong to the original demo cards.
// Each row holds one work and the marks for its questions.
const archive = [
  ['2026-12-19', 'Итоговая практика', '1101', '1110', '111', '111'],
  ['2026-12-16', 'Доли и проценты', '1010', '111-', '1111'],
  ['2026-12-12', 'Задачи с уравнениями', '10-', '110', '', '1111'],
  ['2026-12-09', 'Сравнение дробей', '', '0110', '111', '111'],
  ['2026-12-05', 'Входная работа', '100', '11', '10-', '11'],
] as const
const labels = ['Проценты', 'Дроби', 'Геометрия', 'Уравнения']
// Only for the offline archive. Live submissions always use their saved question and answer.
function sampleMistake(topic: string, row: number, index: number, number: number): Mistake {
  const id = -(row * 100 + number)
  const n = 2 + row * 4 + index
  function example(stem: string, answer: string | number, key: string | number) {
    return {
      number,
      question: { id, topic, stem, correct: [String(key)] },
      answer: [String(answer)],
    }
  }
  switch (topic) {
    case 'Проценты': {
      const price = 800 + n * 100
      const discount = (index + 2) * 5
      const saving = (price * discount) / 100
      return example(
        'Рюкзак стоил ' +
          price +
          ' рублей. На распродаже цену снизили на ' +
          discount +
          '%. Сколько рублей стоит рюкзак со скидкой?',
        saving,
        price - saving,
      )
    }
    case 'Дроби':
      return example(
        'Вычислите $\\frac{' + n + '}{' + (2 * n + 3) + '}+\\frac{1}{' + (2 * n + 3) + '}$.',
        n + 1 + '/' + (4 * n + 6),
        n + 1 + '/' + (2 * n + 3),
      )
    case 'Геометрия':
      return example(
        'Основание треугольника равно ' +
          2 * n +
          ' см, высота к нему равна 5 см. Найдите площадь треугольника в квадратных сантиметрах.',
        10 * n,
        5 * n,
      )
    default:
      return example('Решите уравнение $3(x-' + n + ')=12$.', 4 - n, 4 + n)
  }
}

export function practiceHistory(owner: string, card: string): WorkResult[] {
  const index = students.findIndex((_, i) => uuid(100 + i) === card)
  if (owner !== tutor || index < 0 || index === 7) return []
  return archive.slice(0, 5 - (index % 4)).map(([date, title, ...marks], row) => {
    const mistakes: Mistake[] = []
    let number = 0
    const topics = marks.flatMap((answers, i) => {
      if (!answers) return []
      const result = { name: labels[i]!, ...empty() }
      for (const [j, mark] of [...answers].entries()) {
        number++
        const flip = index > 0 && (index + i + j + row) % 4 === 0
        if (mark === '-') result.skipped++
        else if ((mark === '1') !== flip) result.right++
        else {
          result.wrong++
          mistakes.push(sampleMistake(result.name, row, j, number))
        }
      }
      return [result]
    })
    return { key: 'past-' + date, title, status: 'done', date, topics, mistakes }
  })
}

export function studentWork(
  owner: string,
  card: string,
  sheets: TestSheet[],
  fraction?: string,
  essay?: number,
): WorkResult[] {
  const original = owner === tutor ? students.findIndex((_, i) => uuid(100 + i) === card) : -1
  const today = todayIn('Europe/Moscow')
  const work = sheets
    .filter((s) =>
      s.assignment
        ? s.assignment.card === card && s.assignment.owner === owner
        : original >= 0 && s.people.includes(original),
    )
    .map((sheet) => gradedTest(sheet, today))
  if (original === 0 && fraction)
    work.push({
      key: 'fraction',
      item: 'fraction',
      mistakes:
        fraction && fraction !== '3/4'
          ? [
              {
                number: 1,
                question: { id: 0, topic: 'Дроби', stem: fractionPrompt, correct: ['3/4'] },
                answer: [fraction],
              },
            ]
          : [],
      title: 'Обыкновенные дроби',
      status: fraction ? 'done' : 'active',
      topics: fraction
        ? [
            {
              name: 'Дроби',
              right: +(fraction === '3/4'),
              wrong: +(fraction !== '3/4'),
              skipped: 0,
            },
          ]
        : [],
    })
  if (original === 2)
    work.push({
      key: 'reading',
      item: 'reading',
      mistakes: [],
      title: 'Сочинение',
      status: essay != null ? 'done' : 'pending',
      subtitle: essay != null ? essay + ' из 3 баллов' : undefined,
      topics: [],
    })
  return work.sort(
    (a, b) =>
      Number(a.status === 'done') - Number(b.status === 'done') ||
      (b.sent ?? '').localeCompare(a.sent ?? ''),
  )
}
