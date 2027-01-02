// Production bundle and HTTP client, with all requests intercepted before leaving the browser.
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

const origin = 'https://assessments.test'
const uuid = () => crypto.randomUUID()
const tutor = uuid(),
  learner = uuid(),
  student = uuid(),
  connection = uuid(),
  lesson = uuid(),
  batch = uuid(),
  test = uuid(),
  issue = uuid(),
  attempt = uuid()
const errors = []
const covered = new Set()
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const timestamp = new Date().toISOString()
const material = uuid(),
  original = uuid(),
  compiled = uuid(),
  bankCard = uuid(),
  prior = uuid(),
  newVersion = uuid(),
  otherIssue = uuid(),
  otherVersion = uuid()
const authorCard = {
  title: 'Проверочная карточка',
  blocks: [{ kind: 'text', value: 'Тестовое условие' }],
  options: [],
  keys: ['1'],
  max_points: 1,
  kind: 'short',
  manual: false,
}
const sample = {
  title: 'Пример',
  version_id: prior,
  kind: 'card',
  id: bankCard,
  subject: 'Математика',
  instruction: '',
  tags: [],
  cards: [authorCard],
  count: 1,
  ready: true,
  incomplete: [],
  duplicates: [],
  exam_revision: null,
}
const template = {
  revision: 'ru-2027',
  exam: 'ЕГЭ',
  written: [27],
  year: 2027,
  subject: 'Русский язык',
  minutes: 210,
  maxima: Array(27).fill(1),
  groups: [[1, 2, 3]],
  specs_url: 'https://example.test/spec',
}
let entry, assigned, run, correctedKeys
const answerWrites = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
async function noOverflow(page) {
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(scroll).toBeLessThanOrEqual(1)
}
async function open(role, width, path) {
  const studentView = role === 'student'
  const id = studentView ? learner : tutor
  const page = await browser.newPage({
    locale: 'ru-RU',
    viewport: { width, height: width === 390 ? 844 : 768 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url()),
      p = url.pathname,
      m = req.method()
    if (url.origin !== origin) {
      errors.push('Unexpected host ' + url.origin)
      return route.abort()
    }
    if (!p.startsWith('/api/')) {
      const asset = p.startsWith('/assets/') || p.startsWith('/fenloop/') ? p : '/index.html'
      return route.fulfill({ path: fileURLToPath(new URL('../dist' + asset, import.meta.url)) })
    }
    const reply = (json) => route.fulfill({ json })
    if (p === '/api/me/profile')
      return reply({
        id,
        role,
        name: 'Вера',
        display_name: 'Вера',
        timezone: 'Europe/Moscow',
        has_photo: false,
      })
    if (req.headers()['x-expected-account'] !== id) errors.push('Account header ' + p)
    if (
      /^\/api\/(?:assessments|assessment-corrections|assessment-rechecks|exams|(?:student\/)?test-issues)(?:\/|$)/.test(
        p,
      )
    )
      covered.add(
        m + ' ' + p.replace(/[a-f0-9-]{36}/g, ':id').replace(/answers\/\d+$/, 'answers/:number'),
      )
    const preview = p === '/api/assessment-rechecks/preview'
    if (m !== 'GET' && !preview && !req.headers()['idempotency-key'])
      errors.push('Missing command key ' + p)
    const data = req.postData() ? req.postDataJSON() : null
    if (p === '/api/students')
      return reply([{ id: student, name: 'Миша Тестов', price: 1200, duration: 60 }])
    if (p === '/api/students/' + student + '/connection')
      return reply({ state: 'connected', id: connection, student_name: 'Миша' })
    if (p === '/api/lessons') {
      expect(url.searchParams.get('scope')).toBe('assignable')
      expect(url.searchParams.get('student_id')).toBe(student)
      const current = {
        student_id: student,
        starts_at: timestamp,
        id: lesson,
        assignment_connection_id: connection,
      }
      return reply([current, { ...current, id: uuid(), assignment_connection_id: uuid() }])
    }
    if (p === '/api/notifications') return reply({ unread: 0, items: [] })
    if (p === '/api/exams/templates') return reply([template])
    if (p === '/api/exams/ru-2027') return reply(template)
    if (p === '/api/exams/ru-2027/questions')
      return reply(
        url.searchParams.get('position') === '2'
          ? [
              {
                id: original,
                position: 2,
                code: 'ABC123',
                content: 'Условие для проверки импорта',
                passage: 'Текст для проверки импорта',
                revision: 'test',
                checked_on: '2026-01-01',
                source: 'https://example.test/',
              },
            ]
          : [],
      )
    if (p === '/api/exams/ru-2027/assemble') {
      expect(data).toEqual({ questions: [original], full: false })
      return reply({ id: compiled })
    }
    if (p === '/api/assessments/' + compiled) {
      if (m === 'DELETE') {
        expect(url.searchParams.get('version_id')).toBe(prior)
        return reply({ id: compiled })
      }
      return reply({
        ...sample,
        kind: 'test',
        id: compiled,
        title: 'Тренировка по русскому языку',
        exam_revision: template.revision,
      })
    }
    if (p === '/api/assessments/' + bankCard) {
      if (m === 'PUT') {
        expect(data.version_id).toBe(prior)
        sample.version_id = newVersion
        sample.cards = data.cards
        return reply({ id: bankCard })
      }
      return reply(sample)
    }
    if (p === '/api/assessment-corrections') {
      const target = { issue_id: otherIssue, version_id: otherVersion }
      if (m === 'GET') {
        expect(url.searchParams.get('source')).toBe(prior)
        return reply([{ ...target, positions: [1], started: false }])
      }
      expect(data).toEqual({
        source: prior,
        replacement: newVersion,
        targets: [{ ...target, position: 1 }],
      })
      return reply({ id: uuid(), results: { [otherIssue]: 'updated' } })
    }
    if (p === '/api/materials')
      return reply([
        {
          id: material,
          kind: 'link',
          title: 'Тестовая ссылка',
          size: 1,
          library: true,
          deleted: false,
        },
      ])
    if (p === '/api/assessments' && m === 'GET') return reply(entry ? [entry] : [])
    if (p === '/api/assessments' && m === 'POST') {
      entry = {
        ...data,
        id: test,
        version_id: uuid(),
        count: data.cards.length,
        ready: true,
        incomplete: [],
        duplicates: [],
        duration: null,
        exam_revision: null,
      }
      return reply({ id: test })
    }
    if (p === '/api/assessments/' + test && m === 'GET') return reply(entry)
    if (p === '/api/assessments/' + test + '/assign') {
      expect(data.recipients).toEqual([{ student_id: student, connection_id: connection }])
      expect(data.lesson_id).toBe(lesson)
      expect(data.version_id).toBe(entry.version_id)
      assigned = {
        ...data,
        id: issue,
        student_id: student,
        batch_id: batch,
        attempt_count: 0,
        needs_review: false,
        title: entry.title,
        instruction: entry.instruction,
        count: entry.count,
        revision: 1,
        issued_at: timestamp,
        corrected_at: null,
        cancelled_at: null,
        archived: false,
        exam_revision: null,
      }
      return reply({ id: batch })
    }
    const base = studentView ? '/api/student/test-issues' : '/api/test-issues'
    if (p === base) return reply(assigned ? [assigned] : [])
    if (p === base + '/' + otherIssue)
      return reply({
        ...assigned,
        id: otherIssue,
        version_id: otherVersion,
        title: 'Задание из карточки',
        attempts: [],
        cards: [authorCard],
      })
    if (p === base + '/' + issue + '/files/' + material)
      return route.fulfill({ contentType: 'text/plain', body: 'https://example.test/material' })
    if (p === base + '/' + issue + '/limits') {
      expect(data.revision).toBe(assigned.revision)
      expect(data.limit).toBe(3)
      assigned = { ...assigned, ...data, revision: data.revision + 1 }
      return reply({ id: issue })
    }
    if (p === base + '/' + issue + '/cancel') {
      assigned.cancelled_at = timestamp
      return reply({ id: issue })
    }
    if (p === base + '/' + issue) {
      const cards = studentView
        ? run
          ? entry.cards.map(({ kind, blocks, options, max_points }) => ({
              kind,
              blocks,
              options,
              max_points,
            }))
          : []
        : entry.cards.map((card, i) =>
            i === 0 && correctedKeys ? { ...card, keys: correctedKeys } : card,
          )
      return reply({ ...assigned, cards, attempts: run ? [run] : [] })
    }
    if (p === base + '/' + issue + '/start') {
      run = {
        id: attempt,
        number: 1,
        started_at: timestamp,
        deadline: new Date(Date.now() + 900000).toISOString(),
        submitted_at: null,
        stopped_at: null,
        answers: {},
        grades: {},
        score: null,
        pending: 0,
        earned: 0,
        max_points: 2,
        percent: null,
        revision: 1,
        comment: null,
      }
      assigned.active_attempt = attempt
      assigned.attempt_count = 1
      return reply({ id: attempt })
    }
    const attemptPath = base + '/' + issue + '/attempts/' + attempt
    if (p.startsWith(attemptPath + '/answers/')) {
      const position = p.split('/').at(-1)
      answerWrites.push({ key: req.headers()['idempotency-key'], revision: data.revision })
      if (answerWrites.length === 1) return route.abort('failed')
      if (data.revision !== run.revision)
        return route.fulfill({
          status: 409,
          json: {
            code: 'assessment_changed',
            detail: 'Данные изменились. Проверьте текущую версию.',
          },
        })
      if (data.answer) run.answers[position] = data.answer
      else delete run.answers[position]
      run.revision++
      return reply({ id: attempt })
    }
    if (p === attemptPath + '/submit') {
      expect(data.allow_empty).toBe(true)
      expect(run.answers['1'].text).toBe('5')
      assigned.active_attempt = null
      run.submitted_at = timestamp
      run.grades = {
        1: { points: 1, history: [], manual: false, comment: null },
        2: { points: 0, history: [], manual: false, comment: null },
      }
      run.score = run.earned = 1
      run.percent = 50
      run.revision++
      return reply({ id: attempt })
    }
    if (p === attemptPath + '/grade') {
      expect(data.revision).toBe(run.revision)
      run.grades[data.position] = { ...data, manual: true, history: [] }
      run.revision++
      return reply({ id: attempt })
    }
    if (preview)
      return reply({
        token: 'a'.repeat(64),
        items: [
          {
            issue_id: issue,
            attempt_id: attempt,
            manual: true,
            before: 1,
            after: 1,
            revision: run.revision,
          },
        ],
      })
    if (p === '/api/assessment-rechecks') {
      expect(data.token).toBe('a'.repeat(64))
      expect(data.position).toBe(1)
      expect(data.keys).toEqual(['5', 'пять'])
      correctedKeys = data.keys
      return reply({ id: entry.version_id })
    }
    errors.push('Unexpected ' + m + ' ' + p)
    return route.fulfill({ status: 404, json: {} })
  })
  await page.goto(origin + path)
  await expect(page.locator('[data-ui=assessments]')).toBeVisible()
  return page
}
try {
  const owner = await open('tutor', 1366, '/tutor/bank?student=' + student)
  await button(owner, 'Собрать тест').click()
  await owner.getByLabel('Название', { exact: true }).fill('Сложение')
  await owner.getByLabel('Условие', { exact: true }).fill('Сколько будет 2 + 3?')
  await owner.getByLabel(/Верные ответы/).fill('5')
  await button(owner, 'Рисунок или файл').click()
  await button(owner, 'Тестовая ссылка').click()
  await button(owner, 'Новый вопрос').click()
  await owner.getByLabel('Условие', { exact: true }).fill('Сколько будет 2 + 4?')
  await owner.getByLabel(/Верные ответы/).fill('6')
  await noOverflow(owner)
  await owner.setViewportSize({ width: 390, height: 844 })
  await noOverflow(owner)
  await button(owner, 'В банк заданий').click()
  await expect(owner.getByRole('alertdialog')).toBeVisible()
  await owner.keyboard.press('Escape')
  await expect(owner.getByLabel('Название', { exact: true })).toHaveValue('Сложение')
  await owner.setViewportSize({ width: 1920, height: 1080 })
  await noOverflow(owner)
  await button(owner, 'Сохранить в банк').click()
  await button(owner, 'Выдать тест').click()
  const links = owner.getByLabel('Привязать к занятию')
  await expect(links.locator('option')).toHaveCount(2)
  await links.selectOption(lesson)
  await owner.getByLabel('Число попыток').fill('2')
  await owner.getByLabel('Минут на попытку').fill('15')
  const noDue = owner.getByRole('checkbox', { name: 'Без срока' })
  await expect(noDue).toBeChecked()
  await noDue.uncheck()
  await button(owner, 'Открыть календарь, Дата сдачи').click()
  await expect(owner.locator('.date-pop')).toBeVisible()
  await owner.keyboard.press('Escape')
  await button(owner, 'Выбрать время сдачи').click()
  await expect(owner.locator('.time-pop')).toBeVisible()
  await owner.keyboard.press('Escape')
  await noDue.check()
  await expect(owner.locator('input[name=due-time]')).toHaveCount(0)
  await button(owner, 'Выдать тест').click()
  await expect(owner.locator('[data-ui=issued-test]')).toContainText('Сложение')
  await button(owner, 'ЕГЭ и ОГЭ').click()
  await expect(owner.locator('[data-ui=assessments]')).toContainText('пока нет проверенных заданий')
  await noOverflow(owner)
  await button(owner, '2').click()
  await owner.locator('[data-ui=exam-question]').getByRole('button', { name: 'Добавить' }).click()
  await button(owner, 'Сохранить в банк').click()
  await expect(owner.getByText('Тренировка по русскому языку')).toBeVisible()
  await button(owner, 'Удалить из банка').click()
  await button(owner, 'Удалить').click()
  await expect(button(owner, 'Собрать тест')).toBeVisible()
  await owner.goto(origin + '/tutor/bank?entry=' + bankCard + '&mode=edit')
  await owner.getByRole('textbox', { name: 'Условие', exact: true }).fill('Исправленное условие')
  await button(owner, 'Сохранить в банк').click()
  await owner.getByRole('combobox', { name: 'Вопрос' }).selectOption('1')
  await owner.getByRole('button', { name: /Заменить в выбранных тестах/ }).click()
  await expect(owner.getByText('Обновлено', { exact: true })).toBeVisible()
  await owner.close()
  const child = await open('student', 390, '/student/tests')
  await child.locator('[data-ui=issued-test]').click()
  await expect(child.getByText('Сколько будет 2 + 3?')).toHaveCount(0)
  await button(child, 'Начать тест').click()
  await button(child, 'Начать').click()
  await expect(child.getByRole('timer')).toBeVisible()
  await button(child, 'Файл 2').click()
  await expect(child.getByRole('link', { name: 'Открыть example.test' })).toHaveAttribute(
    'href',
    'https://example.test/material',
  )
  await child.getByLabel('Краткий ответ', { exact: true }).fill('5')
  await button(child, 'Дальше').click()
  await button(child, 'Сохранить и перейти').click()
  await expect(child.getByText(/Не удалось получить ответ/)).toBeVisible()
  await expect(child.getByLabel('Краткий ответ', { exact: true })).toHaveValue('5')
  const second = await open('student', 1366, '/student/tests?issue=' + issue)
  await second.getByLabel('Краткий ответ', { exact: true }).fill('4')
  await button(second, 'Сохранить ответ').click()
  await expect(second.getByText(/Ответ сохранён. До сдачи/)).toBeVisible()
  await second.getByLabel('Краткий ответ', { exact: true }).fill('8')
  await button(child, 'Сохранить и перейти').click()
  await expect(child.locator('[data-ui=answer-conflict]')).toContainText('4')
  await expect(child.getByLabel('Краткий ответ', { exact: true })).toHaveValue('5')
  await expect(button(child, 'Сохранить и перейти')).toBeDisabled()
  await noOverflow(child)
  await button(child, 'Оставить мой вариант').click()
  expect(run.answers['1'].text).toBe('4')
  await button(child, 'Сохранить и перейти').click()
  await expect(child.getByText('Сколько будет 2 + 4?')).toBeVisible()
  expect(answerWrites.map((write) => write.revision)).toEqual([1, 1, 1, 2])
  expect(answerWrites[2].key).toBe(answerWrites[0].key)
  expect(answerWrites[3].key).not.toBe(answerWrites[0].key)
  await button(second, 'Сохранить ответ').click()
  await expect(second.locator('[data-ui=answer-conflict]')).toContainText('5')
  await button(second, 'Принять сохранённый ответ').click()
  await expect(second.getByLabel('Краткий ответ', { exact: true })).toHaveValue('5')
  await expect(button(second, 'Сохранить ответ')).toBeDisabled()
  expect(answerWrites).toHaveLength(5)
  await second.close()
  await noOverflow(child)
  await button(child, 'Сдать тест').click()
  await button(child, 'Сдать с пропусками').click()
  await expect(child.getByText('1 из 2, 50%')).toBeVisible()
  await expect(child.getByText(/Ключ (автора|проверки)/)).toHaveCount(0)
  await noOverflow(child)
  await child.close()
  const reviewer = await open('tutor', 390, '/tutor/bank?issue=' + issue)
  await button(reviewer, 'Файл 2').click()
  await expect(reviewer.getByRole('link', { name: 'Открыть example.test' })).toHaveAttribute(
    'href',
    'https://example.test/material',
  )
  await button(reviewer, 'Изменить оценку').click()
  await reviewer.getByLabel('Комментарий к ответу').fill('Верное решение')
  await button(reviewer, 'Сохранить').first().click()
  await expect(reviewer.getByText('Верное решение')).toBeVisible()
  await button(reviewer, 'Перепроверить ключ').click()
  await reviewer.getByLabel(/Новый ключ/).fill('5\nпять')
  await button(reviewer, 'Посмотреть изменения').click()
  await noOverflow(reviewer)
  await button(reviewer, 'Применить ключ и перепроверить').click()
  await expect(button(reviewer, 'Перепроверить ключ')).toBeVisible()
  await reviewer.getByText('Ключ проверки').click()
  await expect(reviewer.getByText('5, пять')).toBeVisible()
  await button(reviewer, 'Перепроверить ключ').click()
  await expect(reviewer.getByLabel(/Новый ключ/)).toHaveValue('5\nпять')
  await button(reviewer, 'Отмена').click()
  await button(reviewer, 'Срок и попытки').click()
  await reviewer.getByLabel('Число попыток').fill('3')
  await button(reviewer, 'Сохранить ограничения').click()
  await expect(reviewer.getByText('Попытки 1 из 3')).toBeVisible()
  await button(reviewer, 'Отменить тест').click()
  await reviewer.getByRole('alertdialog').getByRole('button', { name: 'Отменить тест' }).click()
  await expect(reviewer.getByText('Отменён', { exact: true })).toBeVisible()
  await reviewer.close()
  expect(errors).toEqual([])
  expect([...covered]).toHaveLength(25)
  console.log('Assessments: 25 intercepted operations passed')
} finally {
  await browser.close()
}
