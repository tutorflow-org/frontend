import { useLive } from '../learning/context'
import { shift } from '../shared/time'
import { variants, type TaskLayout } from './demo/variants'
import { useEffect } from 'react'
import { showcase, todayIn } from './demo/store'
import { sampleById, type Format, type Reveal, type Template } from './demo/exam'
import { useSaved } from './demo/saved'
import { tutors, zone } from './model'

export type Question = TaskLayout & {
  original?: import('./demo/sourceMaterial').SourceMaterial
  id: number
  topic: string
  stem: string
  options?: string[]
  correct: string[]
  multiple?: boolean
}
export const fractionPrompt = 'Вычислите $\\frac{5}{6}-\\frac{1}{12}$.'
export const questions: Question[] =
  import.meta.env.BANK_API === 'server'
    ? []
    : [
        {
          id: 1,
          topic: 'Дроби',
          stem: 'Вычислите $\\frac{3}{4} + \\frac{1}{4}$.',
          options: ['1/2', '1', '2'],
          correct: ['1'],
        },
        {
          id: 2,
          topic: 'Уравнения',
          stem: 'Найдите больший корень уравнения $x^2-5x+6=0$.',
          correct: ['3'],
        },
        {
          id: 3,
          topic: 'Проценты',
          stem: 'Какие из этих чисел равны $25\\%$? Отметьте все подходящие варианты.',
          options: ['0,25', '1/4', '2,5', '1/5'],
          correct: ['0,25', '1/4'],
        },
        { id: 4, topic: 'Степени', stem: 'Вычислите $2^3\\cdot 2^2$.', correct: ['32'] },
        {
          id: 5,
          topic: 'Геометрия',
          stem: 'Катеты прямоугольного треугольника равны 3 и 4. Чему равна гипотенуза?',
          correct: ['5'],
        },
        {
          id: 6,
          topic: 'Уравнения',
          stem: 'Решите уравнение $\\sqrt{x+5}=4$.',
          options: ['9', '11', '21'],
          correct: ['11'],
        },
      ]
export const findQuestion = (id: number) =>
  sampleById.get(id) ?? questions.find((q) => q.id === id)!
export const library = [
  {
    id: 1,
    title: 'Памятка о дробях',
    work: -62,
    subject: 'Математика',
    author: tutors[0]!,
    kind: 'Конспект',
    date: 'Сегодня',
    content:
      '**Как прочитать дробь**\n\nЗнаменатель показывает, на сколько равных частей разделили целое. Числитель показывает, сколько таких частей взяли.\n\n$$\n\\frac{3}{4}=\\frac{1}{4}+\\frac{1}{4}+\\frac{1}{4}\n$$\n\n**Как записать ответ**\n\nЧтобы получить десятичную дробь, разделите числитель на знаменатель. Например, $3:4=0{,}75$. В бланк перенесите $0{,}75$.',
  },
  {
    id: 2,
    title: 'Как найти главную мысль',
    work: -61,
    subject: 'Русский язык',
    author: tutors[1]!,
    kind: 'Памятка',
    date: 'Вчера',
    content:
      '**Тема** отвечает на вопрос «О чём текст?». **Главная мысль** выражает то, что автор хочет об этом сказать.\n\n1. Найдите событие, которое изменило ход истории.\n2. Сравните начало и конец.\n3. Выразите вывод одним предложением.',
  },
  {
    id: 3,
    title: 'Квадратные уравнения',
    work: -62,
    subject: 'Математика',
    author: tutors[0]!,
    kind: 'Конспект',
    date: '21 декабря',
    content:
      '**Дискриминант**\n\nДля $ax^2+bx+c=0$, где $a\\ne0$, вычислите $D=b^2-4ac$. Если $D>0$, получаются два корня.\n\n$$\nx_{1,2}=\\frac{-b\\pm\\sqrt D}{2a}\n$$\n\nПри $D=0$ корни совпадают. Если $D<0$, действительных корней нет.',
  },
  {
    id: 4,
    title: 'Проценты и пропорции',
    work: undefined,
    subject: 'Математика',
    author: tutors[0]!,
    kind: 'Таблица',
    date: '18 декабря',
    content:
      '**Доли целого**\n\n- Половина — $50\\% = 0{,}5$.\n- Четверть — $25\\% = 0{,}25$.\n- Десятая часть — $10\\% = 0{,}1$.\n\nЧтобы найти $p$ процентов от числа $x$, умножьте $x$ на $\\frac{p}{100}$.',
  },
  {
    id: 5,
    title: 'Аргументы в сочинении',
    work: undefined,
    subject: 'Русский язык',
    author: tutors[1]!,
    kind: 'Памятка',
    date: '16 декабря',
    content:
      '**Тезис → пример → объяснение**\n\nСформулируйте тезис. Выберите эпизод из текста. Объясните, как именно поступок героя подтверждает тезис.',
  },
]
export type Assessment = { points: number; comment: string }
export type TestSheet = {
  scores?: Record<number, number>
  corrections?: Record<number, string[]>
  variant?: boolean
  selfStudy?: boolean
  sent?: string
  demoTeacher?: string
  source?: string
  format?: Format
  reveal?: Reveal
  copies?: Record<number, number>
  checked?: boolean

  assignment?: { owner: string; recipient: string; card: string; name: string; teacher: string }
  id: number
  title: string
  items: number[]
  people: number[]
  due: string
  saved: Record<number, string[]>
  marks: number[]
  started: boolean
  reviews: Record<number, Assessment[]>
  done: boolean
  submittedOn?: string
  cursor: number
}
export function makeSheet(
  id: number,
  title: string,
  items: number[],
  people: number[],
  due: string,
): TestSheet {
  const copies: Record<number, number> = {}
  const positions = items.map((item, index) => {
    if (items.indexOf(item) === index) return item
    const copy = -index - 1
    copies[copy] = item
    return copy
  })
  return {
    id,
    title,
    copies,
    items: positions,
    people,
    due,
    saved: {},
    marks: [],
    started: false,
    reviews: {},
    done: false,
    cursor: 0,
  }
}
export function sheetQuestion(sheet: TestSheet, position: number) {
  const question = findQuestion(sheet.copies?.[position] ?? position)
  const keys = sheet.corrections?.[position]
  if (sheet.selfStudy) {
    return { ...question, correct: sheet.done && sheet.reveal === 'end' ? (keys ?? []) : [] }
  }
  return keys ? { ...question, correct: keys } : question
}
// Compare decimal strings without rounding a long answer to a JS number.
export function decimalAnswer(value: string) {
  const text = value.trim().replace(/^[−–—‑﹣－]/u, '-')
  if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text)) return null
  const [whole = '', fractional = ''] = text.replace(/^[+-]/, '').split(/[.,]/)
  const integer = whole.replace(/^0+/, '') || '0'
  const fraction = fractional.replace(/0+$/, '')
  const sign = text.startsWith('-') && (integer !== '0' || fraction) ? '-' : ''
  return sign + integer + (fraction ? ',' + fraction : '')
}
export function normalizedAnswer(value: string) {
  return decimalAnswer(value) ?? value.trim().replace(/\s+/g, ' ').toLowerCase()
}
export function autoPoints(sheet: TestSheet, id: number) {
  const item = sheetQuestion(sheet, id)
  if (item.written) return 0
  if (sheet.selfStudy) return sheet.done ? (sheet.scores?.[id] ?? 0) : 0
  if (sheet.scores) return sheet.scores[id] ?? 0
  const right = item.correct
  const given = sheet.saved[id] ?? []
  if (item.unordered && given.length === 1)
    return Number([...(given[0] ?? '').replace(/[ ,]/g, '')].sort().join('') === right[0])
  if (item.pairs || item.digits || item.list)
    return Number(given.length === 1 && given[0] === right[0])
  if (item.word === 'phrase') return Number(given[0]?.toLowerCase().replace(/\s/g, '') === right[0])
  if (item.word === 'allowE')
    return Number(
      given[0]?.trim().toLowerCase().replaceAll('ё', 'е') === right[0]?.replaceAll('ё', 'е'),
    )
  if (!item.options && given.length === 1 && right.length === 1)
    return Number(normalizedAnswer(given[0]!) === normalizedAnswer(right[0]!))
  return Number(given.length === right.length && right.every((s) => given.includes(s)))
}
export function pointsFor(sheet: TestSheet, id: number) {
  return sheet.reviews[id]?.at(-1)?.points ?? autoPoints(sheet, id)
}
export function score(sheet: TestSheet) {
  return sheet.items.reduce((sum, id) => sum + pointsFor(sheet, id), 0)
}
export function gradedCount(sheet: TestSheet) {
  if (!sheet.selfStudy && sheet.format !== 'practice') return sheet.items.length
  return sheet.items.filter((id) => !sheetQuestion(sheet, id).written).length
}
export function awaitingScore(sheet: TestSheet) {
  return (
    (sheet.selfStudy || (sheet.sent && sheet.format !== 'paper')) &&
    sheet.done &&
    sheet.items.some((id) => !sheetQuestion(sheet, id).written && sheet.scores?.[id] == null)
  )
}
export function awaitingReview(s: TestSheet) {
  if (!s.done || s.selfStudy || s.format === 'practice' || s.format === 'paper') return []
  return s.items.filter(
    (id) => sheetQuestion(s, id).written && s.saved[id]?.length && !s.reviews[id]?.length,
  )
}
const exams: TestSheet[] = variants.map((v) => ({
  ...makeSheet(
    v.id,
    v.title,
    v.tasks.map((q) => q.id),
    [0],
    '',
  ),
  variant: true,
  format: 'test',
  reveal: 'end',
}))
const baseDay = todayIn(zone)
const homework: TestSheet[] = [
  {
    ...makeSheet(1, 'Графики и производная', [5108, 5111, 5112], [0], shift(baseDay, 1)),
    format: 'test',
    reveal: 'end',
  },
  {
    demoTeacher: tutors[1],
    ...makeSheet(-61, 'Работа с текстом', [5423, 5424, 5425, 5426], [0], shift(baseDay, 2)),
    format: 'test',
    reveal: 'end',
  },
  {
    ...makeSheet(-62, 'Вычисления и уравнения', [5306, 5308, 5309], [0], shift(baseDay, 4)),
    format: 'practice',
    reveal: 'instant',
  },
]
const initial = showcase ? homework : [...homework, ...exams]
function restoreAssignments(rows: TestSheet[]) {
  // Replace only the untouched example shipped before the exam desk was added.
  const restored = rows.map((s) =>
    s.id === 1 &&
    !s.assignment &&
    s.title === 'Дроби и проценты' &&
    !s.started &&
    !s.done &&
    !s.marks.length &&
    !Object.keys(s.saved).length
      ? homework[0]!
      : s,
  )
  return [...restored, ...initial.filter((exam) => !rows.some((r) => r.id === exam.id))]
}
export function sheetTeacher(sheet: TestSheet) {
  if (sheet.selfStudy) return 'Самостоятельный вариант'
  return sheet.assignment?.teacher ?? sheet.demoTeacher ?? tutors[0]!
}
export const toggleIndex = (list: number[], id: number) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
export function expired(sheet: TestSheet, today: string) {
  return !!sheet.assignment && !!sheet.due && !sheet.done && sheet.due < today
}
export function closeExpired(sheets: TestSheet[], today: string) {
  let changed = false
  const next = sheets.map((s) => {
    if (!s.started || s.format === 'paper' || !expired(s, today)) return s
    changed = true
    return { ...s, done: true, submittedOn: s.due }
  })
  return changed ? next : sheets
}
export function useStudy() {
  const online = !!useLive()
  const [collections, setCollections] = useSaved<Record<string, Template[]>>('collections', {})
  const [sheets, setSheets] = useSaved('sheets', initial, restoreAssignments)
  useEffect(() => {
    if (online) return
    function sync() {
      const today = todayIn(zone)
      setSheets((list) => closeExpired(list, today))
    }
    const first = window.setTimeout(sync, 0)
    const timer = window.setInterval(sync, 15000)
    window.addEventListener('focus', sync)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(timer)
      window.removeEventListener('focus', sync)
    }
  }, [setSheets, online])
  const [writing, saveWriting] = useSaved<Record<number, Record<number, string[]>>>('writing', {})
  const [draft, compose] = useSaved('draft', [2, 4, 5])
  const [title, rename] = useSaved('title', 'Алгебра и геометрия')
  const [favorites, favorite] = useSaved('favorites', [3])
  const [opened, read] = useSaved('opened', [3, 4, 5])
  const [feedback, grade] = useSaved<{ points: number; comment: string } | null>('feedback', null)
  const [seen, markSeen] = useSaved<string[]>('seen', [])
  function resetStudy() {
    saveWriting({})
    setCollections({})
    setSheets(initial)
    compose([2, 4, 5])
    rename('Алгебра и геометрия')
    favorite([3])
    read([3, 4, 5])
    grade(null)
    markSeen([])
  }
  const personal = sheets
    .filter((sheet) => sheet.people.includes(0))
    .sort((a, b) => (a.due || 'z').localeCompare(b.due || 'z'))
  return {
    sheets,
    writing,
    saveWriting,
    collections,
    setCollections,
    setSheets,
    personal,
    active: personal.filter((x) => !x.done && !x.variant),
    draft,
    compose,
    title,
    rename,
    feedback,
    grade,
    favorites,
    favorite,
    opened,
    read,
    seen,
    markSeen,
    resetStudy,
  }
}
