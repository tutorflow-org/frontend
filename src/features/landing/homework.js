import { tutorFeatures } from './features.js'
const section = document.querySelector('.homework')
const $ = (selector, root = section) => root.querySelector(selector)
const teacher = $('#teacher-side'),
  student = $('#student-side')
const panel = document.querySelector('#panel'),
  content = $('.content', panel)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const mark = document.querySelector('.rail .identity').outerHTML
const icons = {
  send: 'M21 3 3 10l7.5 3.4L14 21l7-18ZM10.5 13.4 21 3',
  paper: 'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h4',
  clip: 'M20 11 11 20a6 6 0 0 1-8-9l8-8a4.5 4.5 0 0 1 6.5 6.2l-8 8a2.3 2.3 0 0 1-3.2-3.3l7.6-7.5',
  edit: 'm4 15 11-11a3.5 3.5 0 0 1 5 5L9 20l-6 1 1-6ZM13 6l5 5',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM8 3v4m8-4v4M3 11h18',
  choice: 'm6 9 6 6 6-6',
  bank: 'M3 5q5-2 9 1 4-3 9-1v14q-4-2-9 1-4-3-9-1V5Zm9 1v14',
  comment: 'M6 4h12q3 0 3 3v8q0 3-3 3h-7l-6 4v-4q-2 0-2-3V7q0-3 3-3Zm1 5h10M7 13h7',
}
const ic = (name) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24">' +
  (icons[name] ? '<path d="' + icons[name] + '"/>' : '<use href="#' + name + '"/>') +
  '</svg>'
const esc = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const tasks = [
  {
    topic: 'Дроби',
    subject: 'Математика',
    q: 'Пиццу разделили на 4 равные части. Одну съели. Какая часть осталась?',
    answers: ['1/4', '1/2', '3/4'],
    key: 2,
    art: 'pizza',
    file: 'Памятка о дробях',
    note: 'Знаменатель показывает, на сколько равных частей разделили целое. Числитель показывает, сколько таких частей взяли. Например, если из шести долек яблока осталось пять, это 5/6 яблока.',
  },
  {
    topic: 'Линейные уравнения',
    subject: 'Математика',
    q: 'Реши уравнение и выбери значение x.',
    answers: ['3', '4', '7'],
    key: 1,
    art: 'equation',
    file: 'Как решать уравнения',
    note: 'Сделай одно и то же действие с обеими частями уравнения. Сначала вычти свободное слагаемое, потом раздели на коэффициент при x. Проверь ответ подстановкой.',
  },
  {
    topic: 'Past Simple',
    subject: 'Английский язык',
    q: 'Выбери глагол, который подходит по смыслу и времени.',
    answers: ['went', 'go', 'goes'],
    key: 0,
    art: 'word',
    file: 'Past Simple. Краткое правило',
    note: 'Слово yesterday указывает на прошлое. Для утвердительного предложения в Past Simple используй вторую форму глагола. Например, see превращается в saw, а go — в went.',
  },
  {
    topic: 'Скорость',
    subject: 'Физика',
    q: 'Велосипедист ехал полчаса со скоростью 18 км/ч. Сколько километров он проехал?',
    answers: ['6 км', '9 км', '36 км'],
    key: 1,
    art: 'speed',
    file: 'Путь и скорость',
    note: 'Чтобы найти путь, умножь скорость на время. Если скорость дана в километрах в час, вырази время в часах. Например, 15 минут — это 1/4 часа.',
  },
]
const names = ['Аня Смирнова', 'Миша Орлов', 'Соня Ким', 'Лев Белов']
document.getElementById('schedule').addEventListener('new-pupil', ({ detail }) => {
  names[detail.person] = detail.name
})
const due = ['Завтра, 18:00', 'Через 2 дня, 18:00', 'Через неделю', 'Без срока']
const copies = {
  teacher: [
    'Попробуйте в демо выдать задание и решить его от лица ученика.',
    'Задание уже у ученика. Откройте его кабинет, чтобы решить пример и сдать работу.',
    'Ответ уже проверен. Напишите ученику, что получилось и над чем ещё поработать.',
    'Ученик видит результат и ваш комментарий у себя в кабинете.',
  ],
  student: [
    'Так задание увидит ученик. Откройте материал и попробуйте решить пример.',
    'Задание и материал уже в кабинете. Выберите ответ и сдайте работу.',
    'Результат виден сразу. Переключитесь на кабинет репетитора, чтобы оставить комментарий.',
    'Ответ, результат и комментарий репетитора собраны в одном месте.',
  ],
}
let role = 'teacher',
  phase = 0,
  recipient = 0,
  deadline = 0,
  task,
  material,
  answer = -1,
  comment = ''
const newTask = (i) => {
  const item = tasks[i]
  task = { ...item, answers: [...item.answers] }
  material = { title: item.file, text: item.note }
  phase = 0
  answer = -1
  comment = ''
}
// Each example lesson keeps its own draft and feedback during this visit.
const lessonWork = new Map()
let linkedLesson = { id: 'pupil-0', person: 0, topic: 'Дроби' }
function resetTask() {
  const examples = { 'Линейные уравнения': 1, 'Past Simple': 2, 'Скорость и расстояние': 3 }
  newTask(linkedLesson?.draftIndex ?? examples[linkedLesson?.topic] ?? 0)
  recipient = linkedLesson?.person ?? 0
  deadline = 0
}
function loadLesson(lesson) {
  if (lesson.id === linkedLesson?.id && lesson.person === linkedLesson.person) return
  if (linkedLesson)
    lessonWork.set(linkedLesson.id, {
      phase,
      recipient,
      deadline,
      task,
      material,
      answer,
      comment,
      person: linkedLesson.person,
    })
  linkedLesson = {
    id: lesson.id,
    person: lesson.person,
    topic: lesson.topic,
    draftIndex: lesson.draftIndex,
  }
  const saved = lessonWork.get(lesson.id)
  if (saved && saved.person === lesson.person) {
    ;({ phase, recipient, deadline, task, material, answer, comment } = saved)
  } else resetTask()
  render()
}
resetTask()
const button = (id, label, style = '', attrs = '') =>
  '<button type="button" class="' +
  style +
  '" data-hw="' +
  id +
  '" ' +
  attrs +
  '>' +
  label +
  '</button>'
const profile = (i, name) => {
  const face = i < 4 ? ' data-face="' + i + '"' : ''
  return (
    '<span class="portrait"' +
    face +
    ' aria-hidden="true">' +
    (i < 4 ? '' : esc(name[0])) +
    '</span><span>' +
    esc(name) +
    '</span>'
  )
}
function meta(label, cmd, editable) {
  return editable
    ? button(cmd, label + ic('choice'), 'hw-meta')
    : '<span class="hw-meta">' + label + '</span>'
}
function illustration() {
  if (task.art === 'pizza')
    return '<img class="pizza" src="/fenloop/pizza.webp" width="440" height="440" alt="Из четырёх равных кусочков пиццы остались три">'
  if (task.art === 'equation') return '<div class="formula">2x + 3 = 11</div>'
  if (task.art === 'speed') return '<div class="formula">S = v · t</div>'
  if (task.art === 'word')
    return '<div class="formula english" lang="en">I ___ to school yesterday.</div>'
  return ''
}
function quiz(isTeacher, editable) {
  const answered = phase >= 2,
    interactive = !isTeacher && !answered
  const tools = editable
    ? '<div class="question-tools">' +
      button('bank', ic('bank') + 'Из банка', 'hw-bank') +
      button(
        'edit',
        ic('edit'),
        'hw-icon',
        'aria-label="Изменить задание" title="Изменить задание"',
      ) +
      '</div>'
    : ''
  const options = task.answers
    .map((v, i) => {
      const right = (isTeacher || answered) && i === task.key
      const wrong = answered && answer === i && !right
      const selected = interactive && answer === i
      const label = esc(v) + (right ? ic('tick') : wrong ? ic('close') : '')
      if (interactive)
        return button(
          'answer',
          label,
          'hw-option',
          'data-option="' + i + '" aria-pressed="' + selected + '"',
        )
      return (
        '<span class="hw-option ' +
        (right ? 'correct' : wrong ? 'wrong' : '') +
        '">' +
        label +
        '</span>'
      )
    })
    .join('')
  const tip = answered
    ? answer === task.key
      ? 'Верно!'
      : 'Есть ошибка'
    : isTeacher
      ? 'Верный ответ'
      : 'Выберите ответ'
  return (
    '<div class="hw-question"><div class="question-head"><span class="subject-badge">' +
    esc(task.subject) +
    '</span><span class="qtopic">' +
    esc(task.topic) +
    '</span>' +
    tools +
    '</div>' +
    '<div class="hw-problem">' +
    illustration() +
    '<div class="hw-condition"><strong>' +
    esc(task.q) +
    '</strong><span class="hw-tip">' +
    tip +
    '</span>' +
    '<div class="options" role="group" aria-label="' +
    tip +
    '">' +
    options +
    '</div></div></div></div>'
  )
}
function paper(editable) {
  if (!material)
    return editable ? button('attach', ic('clip') + 'Прикрепить материал', 'hw-attach') : ''
  return (
    '<div class="material">' +
    button(
      'open-note',
      '<i>' + ic('paper') + '</i><span>' + esc(material.title) + '</span>',
      'open-note',
    ) +
    (editable
      ? button(
          'remove',
          ic('close'),
          'hw-icon',
          'aria-label="Открепить материал" title="Открепить материал"',
        )
      : '') +
    '</div>'
  )
}
function footer(isTeacher) {
  const send = (title, key, icon = 'send', extra = '') =>
    button(key, ic(icon) + title, 'hw-action', extra)
  const reset = button('again', ic('replay') + 'Заново', 'hw-again')
  if (isTeacher) {
    if (!phase)
      return (
        '<span class="auto-mark">' +
        ic('tick') +
        'Автопроверка</span>' +
        send('Выдать задание', 'assign')
      )
    if (phase === 2) return reset + send('Оставить отзыв', 'review', 'comment')
    return reset + send('К ученику', 'to-student', 'bank')
  }
  if (phase < 2)
    return (
      '<span class="auto-mark">' +
      ic('tick') +
      'Автопроверка</span>' +
      send('Сдать работу', 'submit', 'send', answer < 0 ? 'disabled' : '')
    )
  return (
    (phase === 3 ? reset : '<span class="auto-mark">' + ic('tick') + 'Работа сдана</span>') +
    send('К репетитору', 'to-teacher', 'bank')
  )
}
function screen(isTeacher) {
  const editable = isTeacher && phase === 0
  const tutor =
    '<span class="portrait teacher-avatar" aria-hidden="true">АВ</span><span>Анна В.</span>'
  const user = isTeacher ? tutor : profile(recipient, names[recipient].split(' ')[0])
  const name = isTeacher ? profile(recipient, names[recipient]) : tutor
  const caption = isTeacher
    ? phase >= 2
      ? 'Проверка работы'
      : 'Домашняя работа'
    : 'Домашняя работа'
  const status = (
    isTeacher
      ? ['Черновик', 'Выдано', 'Сдано', 'Проверено']
      : ['Пример', 'К выполнению', 'Сдано', 'Проверено']
  )[phase]
  const score = phase >= 2 ? (answer === task.key ? '1 из 1' : '0 из 1') : status
  return (
    '<div class="hw-shell"><div class="hw-top">' +
    mark +
    '<span class="crumb">' +
    (isTeacher ? (phase >= 2 ? 'Проверка' : 'Задания') : 'Мои задания') +
    '</span><div class="user-chip">' +
    user +
    '</div></div>' +
    '<div class="hw-inner"><div class="worktitle"><h3>' +
    caption +
    '</h3><span class="progress-label ' +
    (phase >= 2 ? (answer === task.key ? 'pass' : 'miss') : '') +
    '">' +
    score +
    '</span></div>' +
    '<div class="hw-metas">' +
    meta(name, 'person', editable) +
    meta(ic('calendar') + due[deadline], 'due', editable) +
    '</div>' +
    quiz(isTeacher, editable) +
    (phase >= 2 && task.explanation
      ? '<p class="hw-solution"><strong>Разбор. </strong>' + esc(task.explanation) + '</p>'
      : '') +
    '<div class="hw-resources">' +
    paper(editable) +
    (phase === 3 ? button('read-review', ic('comment') + 'Отзыв', 'hw-review') : '') +
    '</div>' +
    '<div class="hw-actions">' +
    footer(isTeacher) +
    '</div></div></div>'
  )
}
function render() {
  teacher.innerHTML = screen(true)
  student.innerHTML = screen(false)
  showRole(role)
  section.dispatchEvent(
    new CustomEvent('work-state', {
      detail: {
        recipient,
        lesson: linkedLesson && { ...linkedLesson },
        topic: task.topic,
        state: ['Черновик', 'Выдано', 'Сдано', 'Проверено'][phase],
      },
    }),
  )
}
function showRole(next) {
  const change = role !== next
  role = next
  const isTutor = role === 'teacher'
  teacher.inert = !isTutor
  student.inert = isTutor
  section.dataset.role = role
  for (const btn of section.querySelectorAll('[data-role-pick]'))
    btn.setAttribute('aria-pressed', String(btn.dataset.rolePick === role))
  $('.role-copy').textContent = copies[role][phase]
  if (change && !reduced.matches) {
    $('.pilot').animate(
      [
        { transform: 'none' },
        { transform: 'translate(-12%,-10%) rotate(5deg)', offset: 0.42 },
        { transform: 'none' },
      ],
      { duration: 940, easing: 'ease-in-out' },
    )
  }
}
function announce(message) {
  $('.hw-live').textContent = message
}
function switchCabinet(next, notice) {
  render()
  showRole(next)
  announce(notice)
  const side = role === 'teacher' ? teacher : student,
    rect = $('.hw-stage').getBoundingClientRect()
  side.focus({ preventScroll: true })
  if (rect.bottom > innerHeight + 8 || rect.top < 0) {
    $('.hw-stage').scrollIntoView({
      block: 'center',
      behavior: reduced.matches ? 'instant' : 'smooth',
    })
  }
}
function celebrate() {
  if (reduced.matches) return
  const emitter = $('.hw-confetti')
  emitter.replaceChildren()
  for (let i = 0; i < 26; i++) {
    const chip = document.createElement('i'),
      a = (i * Math.PI * 2) / 26
    chip.style.background = ['#f96727', '#93e232', '#8644f2', '#ffba26', '#3474ff'][i % 5]
    emitter.append(chip)
    const x = Math.cos(a) * (64 + (i % 5) * 14),
      y = Math.sin(a) * (46 + (i % 4) * 22)
    chip
      .animate(
        [
          { opacity: 0 },
          { opacity: 1, offset: 0.12 },
          { opacity: 0, transform: 'translate(' + x + 'px,' + y + 'px) rotate(' + i * 75 + 'deg)' },
        ],
        { duration: 820 + (i % 4) * 80, easing: 'ease-out' },
      )
      .finished.then(() => chip.remove())
  }
}
function sheet(title, body) {
  content.innerHTML = '<h2 id="panelTitle">' + title + '</h2>' + body
  panel.dataset.type = 'homework'
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
}
function choose(title, options, onPick) {
  sheet(
    title,
    '<div class="hw-list">' +
      options
        .map(
          (entry, i) =>
            '<button type="button" class="hw-pick" data-pick="' + i + '">' + entry + '</button>',
        )
        .join('') +
      '</div>',
  )
  for (const btn of content.querySelectorAll('.hw-pick'))
    btn.onclick = () => {
      onPick(+btn.dataset.pick)
      panel.close()
      render()
    }
}
function inputDialog(title, markup, submitLabel, onSave, afterSave = render) {
  sheet(
    title,
    '<form class="hw-form">' +
      markup +
      '<p class="hw-error" role="alert"></p><button class="dialog-btn" type="submit">' +
      submitLabel +
      '</button></form>',
  )
  const form = $('form', content)
  form.onsubmit = (e) => {
    e.preventDefault()
    const fields = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()]))
    if (Object.values(fields).some((x) => !x)) {
      $('.hw-error', form).textContent = 'Заполните все поля.'
      return
    }
    const error = onSave(fields)
    if (error) {
      $('.hw-error', form).textContent = error
      return
    }
    panel.close()
    afterSave()
  }
}
// The lesson and the assistant use the same validated editor.
function editQuestion(item, onSave, afterSave = render) {
  const choices = item.answers
    .map(
      (v, i) =>
        '<div class="edit-answer"><input type="radio" name="key" value="' +
        i +
        '" aria-label="Ответ ' +
        (i + 1) +
        ' верный" ' +
        (i === item.key ? 'checked' : '') +
        '><input required name="v' +
        i +
        '" aria-label="Вариант ' +
        (i + 1) +
        '" maxlength="24" value="' +
        esc(v) +
        '"></div>',
    )
    .join('')
  const extra = item.explanation
    ? '<label>Разбор после сдачи<textarea name="explanation" rows="2" required maxlength="250">' +
      esc(item.explanation) +
      '</textarea></label>'
    : ''
  inputDialog(
    'Изменить задание',
    '<label>Вопрос<textarea name="q" rows="3" maxlength="145" required>' +
      esc(item.q) +
      '</textarea></label><p>Отметьте верный вариант ответа.</p>' +
      choices +
      extra +
      (item.art
        ? '<label class="keep-art"><input type="checkbox" name="art" checked>Оставить иллюстрацию или формулу</label>'
        : ''),
    'Сохранить',
    (fields) => {
      const values = [fields.v0, fields.v1, fields.v2]
      if (new Set(values.map((v) => v.toLowerCase())).size !== 3)
        return 'Варианты ответа должны отличаться.'
      onSave({
        ...item,
        q: fields.q,
        answers: values,
        key: +fields.key,
        art: fields.art ? item.art : '',
        explanation: fields.explanation,
      })
    },
    afterSave,
  )
}
function attach() {
  inputDialog(
    'Материал к уроку',
    '<label>Название<input name="title" maxlength="44" value="' +
      esc(task.file) +
      '" required></label><label>Текст памятки<textarea name="text" rows="5" maxlength="1000" required>' +
      esc(task.note) +
      '</textarea></label>',
    'Прикрепить',
    (f) => {
      material = f
    },
  )
}
function viewResource(review) {
  sheet(
    review ? 'Комментарий репетитора' : esc(material.title),
    '<p class="resource-text">' + esc(review ? comment : material.text) + '</p>',
  )
  if (!review && role === 'teacher' && phase === 0) {
    const edit = document.createElement('button')
    edit.className = 'dialog-btn'
    edit.textContent = 'Изменить материал'
    edit.onclick = () =>
      inputDialog(
        'Материал к уроку',
        '<label>Название<input name="title" maxlength="44" value="' +
          esc(material.title) +
          '" required></label><label>Текст памятки<textarea name="text" rows="5" maxlength="1000" required>' +
          esc(material.text) +
          '</textarea></label>',
        'Сохранить',
        (f) => {
          material = f
        },
      )
    content.append(edit)
  }
}
function review() {
  const message =
    answer === task.key
      ? 'Верно! На следующем уроке расскажи, как получилось это решить.'
      : 'Посмотри ещё раз на условие. Давай разберём решение вместе на уроке.'
  inputDialog(
    'Комментарий к работе',
    '<p>' +
      esc(names[recipient]) +
      ' · ' +
      esc(task.answers[answer]) +
      '</p><label>Отзыв<textarea name="comment" rows="4" maxlength="400" required>' +
      message +
      '</textarea></label>',
    'Отправить отзыв',
    (fields) => {
      comment = fields.comment
      phase = 3
    },
    () => switchCabinet('student', 'Отзыв появился у ученика'),
  )
}
function again() {
  resetTask()
  switchCabinet('teacher', 'Новый черновик')
}
function bank() {
  choose(
    'Банк заданий',
    tasks.map(
      (t) =>
        '<span class="bank-row"><strong>' +
        esc(t.topic) +
        '</strong><small>' +
        esc(t.explanation ? t.q : t.subject) +
        '</small></span>' +
        ic('bank'),
    ),
    (i) => newTask(i),
  )
  const create = document.createElement('button')
  create.className = 'dialog-btn ai-from-bank'
  create.innerHTML = ic('ai-spark') + 'Открыть ИИ-помощника'
  create.onclick = () => {
    panel.close()
    section.dispatchEvent(new Event('visit-assistant'))
  }
  $('#panelTitle', content).after(create)
}
const commands = {
  person: () =>
    choose(
      'Кому выдать задание',
      names.map((n, i) => profile(i, n)),
      (i) => {
        recipient = i
      },
    ),
  due: () =>
    choose('Срок сдачи', due, (i) => {
      deadline = i
    }),
  bank,
  edit: () =>
    editQuestion(task, (updated) => {
      task = updated
      answer = -1
    }),
  attach,
  'open-note': () => viewResource(false),
  'read-review': () => viewResource(true),
  remove: () => {
    material = null
    render()
    announce('Материал откреплён')
  },
  assign: () => {
    phase = 1
    answer = -1
    switchCabinet('student', 'Задание выдано. Открыт кабинет ученика.')
  },
  answer: (btn) => {
    answer = +btn.dataset.option
    student
      .querySelectorAll('[data-option]')
      .forEach((n) => n.setAttribute('aria-pressed', String(n === btn)))
    $('[data-hw="submit"]', student).disabled = false
  },
  submit: () => {
    if (answer < 0) return
    phase = 2
    switchCabinet(
      'student',
      answer === task.key
        ? 'Верный ответ, один балл'
        : 'В ответе ошибка. Верный вариант ' + task.answers[task.key],
    )
    if (answer === task.key) celebrate()
  },
  'to-teacher': () => switchCabinet('teacher', 'Кабинет репетитора'),
  'to-student': () => switchCabinet('student', 'Кабинет ученика'),
  review,
  again,
}
section.addEventListener('click', (e) => {
  const pick = e.target.closest('[data-role-pick]')
  if (pick) {
    showRole(pick.dataset.rolePick)
    const stage = $('.hw-stage')
    if (
      stage.getBoundingClientRect().bottom > innerHeight + 8 &&
      stage.offsetHeight < innerHeight - 20
    ) {
      stage.scrollIntoView({ block: 'end', behavior: reduced.matches ? 'instant' : 'smooth' })
    }
    return
  }
  const action = e.target.closest('[data-hw]')
  if (action && commands[action.dataset.hw]) commands[action.dataset.hw](action)
})
const jump = () => tutorFeatures.open('homework')
function visit(mode) {
  if (mode?.lesson) loadLesson(mode.lesson)
  showRole('teacher')
  jump()
  if (mode === 'check' && phase < 2) {
    sheet(
      'Пока нет ответа',
      '<p>Чтобы увидеть проверку, откройте задание от лица ученика, выберите вариант и сдайте работу.</p><div class="row"><button id="sample-answer" class="dialog-btn">В кабинет ученика</button></div>',
    )
    $('#sample-answer', content).onclick = () => {
      panel.close()
      showRole('student')
      jump()
    }
  }
}
const imports = new WeakMap()
section.addEventListener('edit-draft', ({ detail }) => {
  editQuestion(detail.item, detail.save, detail.refresh)
})
section.addEventListener('use-draft', ({ detail: item }) => {
  if (!imports.has(item)) {
    const draftIndex = tasks.push({ ...item, answers: [...item.answers] }) - 1
    imports.set(item, {
      id: 'draft-' + draftIndex,
      person: item.person,
      topic: item.topic,
      draftIndex,
    })
  }
  visit({ lesson: imports.get(item) })
  announce('Задание добавлено в кабинет репетитора.')
})
section.addEventListener('assistant-info', () => {
  sheet(
    'Как устроено демо',
    '<p>Выберите тему и класс, чтобы получить пример задания. «Ещё вариант» меняет вопрос. Карандаш открывает редактор вопроса, ответов и разбора.</p><p class="note">Здесь используются локальные шаблоны и банк примеров. Запросы к ИИ не отправляются.</p><h3>Что увидит ученик</h3><p>Нажмите «В домашнюю работу», выберите ученика и проверьте памятку. После выдачи ученик сможет открыть её и решить задание. Разбор появится после сдачи.</p>',
  )
})
document.querySelector('.schedule').addEventListener('visit-homework', (e) => visit(e.detail))
section.addEventListener('student-work', ({ detail }) => {
  if (detail.lesson) visit({ lesson: detail.lesson })
  else if (detail.person === recipient) visit()
  else {
    const topic =
      detail.topic ||
      { физика: 'Скорость и расстояние', 'английский язык': 'Past Simple' }[
        detail.subject.toLowerCase()
      ] ||
      'Дроби'
    visit({ lesson: { id: 'pupil-' + detail.person, person: detail.person, topic } })
  }
})
render()
const observer = new IntersectionObserver(
  (entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      section.classList.add('present')
      observer.disconnect()
    }
  },
  { rootMargin: '0px 0px -14% 0px' },
)
observer.observe(section)
