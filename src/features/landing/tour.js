import { onPageReady } from './ready.js'
const section = document.querySelector('#demo')
const $ = (selector) => section.querySelector(selector)
const page = $('.tour-page')
const roles = Array.from(section.querySelectorAll('.tour-roles button'))
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const lessons = [
  {
    name: 'Аня Смирнова',
    face: 0,
    time: '15:00',
    subject: 'Математика',
    topic: 'Площадь прямоугольника',
    task: 'Длина прямоугольника 8 см, ширина 5 см. Чему равна его площадь в см²?',
    material:
      'Умножь длину на ширину. Например, у прямоугольника со сторонами 3 см и 4 см площадь равна 3 × 4 = 12 см².',
    answer: '40',
    unit: 'см²',
    hint: 'Вспомни формулу площади. Попробуй умножить 8 на 5.',
    success: 'Верно! Площадь равна 8 × 5 = 40 см².',
  },
  {
    name: 'Миша Орлов',
    face: 1,
    time: '14:00',
    subject: 'Английский язык',
    topic: 'Past Simple',
    task: 'Поставь глагол go в нужную форму. Yesterday I ___ to the park.',
    material:
      'Yesterday указывает на прошедшее время. У неправильных глаголов своя форма Past Simple. Например, see — saw, go — went.',
    answer: 'went',
    unit: '',
    hint: 'Посмотри в памятке вторую форму глагола go.',
    success: 'Отлично! Yesterday I went to the park.',
  },
  {
    name: 'Соня Ким',
    face: 2,
    time: '12:00',
    subject: 'Физика',
    topic: 'Скорость и расстояние',
    task: 'Велосипедист едет со скоростью 18 км/ч. Сколько километров он проедет за полчаса?',
    material:
      'Чтобы найти расстояние, умножь скорость на время. Если скорость указана в км/ч, вырази время в часах. Полчаса — это 0,5 часа.',
    answer: '9',
    unit: 'км',
    hint: 'Полчаса — это 0,5 часа. Умножь 18 на 0,5.',
    success: 'Всё верно! За полчаса велосипедист проедет 9 км.',
  },
]
const paths = {
  all: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4M8 14h1m4 0h1m-6 3.5h1',
  review: 'M8 5H5q-1 0-1 1v14q0 1 1 1h14q1 0 1-1V6q0-1-1-1h-3M8 3h8v4H8ZM8 14l3 3 5-6',
  done: 'M21 12a9 9 0 1 1-9-9q2 0 3.5.65M8 11l4 4 9-10',
  back: 'm14.5 5-7 7 7 7',
  memo: 'M6 3h8l5 5v13H5V3ZM14 3v6h5M9 13h6m-6 4h4',
  next: 'm9 5 7 7-7 7',
  send: 'M21 3 3 10l8 3 3 8ZM11 13 21 3',
  pending: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
}
const icon = (key) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[key] + '"/></svg>'
const avatar = (x) => '<span class="portrait" data-face="' + x.face + '" aria-hidden="true"></span>'
const date = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
const status = { draft: 'К выдаче', sent: 'У ученика', review: 'На проверке', done: 'Проверено' }
const labels = {
  draft: 'Открыть<span> урок</span>',
  sent: 'К ученику',
  review: 'Проверить',
  done: 'Итоги',
}
let entries, index, screen, filter, student
function escapeText(text) {
  const node = document.createElement('span')
  node.textContent = text
  return node.innerHTML
}
// Distinct tasks for the lesson created during onboarding.
const personalTasks = {
  Математика: {
    topic: 'Периметр квадрата',
    task: 'Сторона квадрата равна 6 см. Чему равен его периметр в сантиметрах?',
    material:
      'Периметр — это сумма длин всех сторон. У квадрата четыре равные стороны, поэтому длину одной стороны можно умножить на 4.',
    answer: '24',
    unit: 'см',
    hint: 'Сколько сторон у квадрата? Сложи длины всех сторон.',
    success: 'Верно! Периметр квадрата равен 6 × 4 = 24 см.',
  },
  'Английский язык': {
    topic: 'Present Simple',
    task: 'Поставь глагол read в нужную форму. She ___ a book every evening.',
    material:
      'В Present Simple после he, she или it к глаголу обычно добавляется окончание -s. Например, he runs, she plays.',
    answer: 'reads',
    unit: '',
    hint: 'Вспомни, какое окончание нужно после she.',
    success: 'Верно! She reads a book every evening.',
  },
  Физика: {
    topic: 'Средняя скорость',
    task: 'Автобус проехал 120 км за 2 часа. Чему равна его средняя скорость в км/ч?',
    material:
      'Раздели весь путь на время в дороге. Например, путь в 90 км за 3 часа даёт среднюю скорость 30 км/ч.',
    answer: '60',
    unit: 'км/ч',
    hint: 'Раздели пройденное расстояние на время.',
    success: 'Верно! 120 км за 2 часа — это 60 км/ч.',
  },
}
const cleanWork = () => ({ state: 'draft', reply: '', comment: '', feedback: null, draft: '' })
function putLesson(profile) {
  const task = personalTasks[profile.subject]
  if (!task) return
  const old = entries[3]
  const work =
    old && old.subject === profile.subject && old.name === profile.name ? old : cleanWork()
  entries[3] = { ...work, ...task, ...profile, face: 3 }
}
section.addEventListener('personalize-lesson', ({ detail }) => {
  putLesson(detail)
  index = 3
  student = false
  filter = 'all'
  screen = 'home'
  render(false)
  window.dispatchEvent(new Event('redraw'))
})
section.addEventListener('visit-my-lesson', () => {
  if (entries[3]) {
    index = 3
    student = false
    filter = 'all'
    screen = 'home'
    render(false)
  }
  section.dispatchEvent(new Event('visit-tour'))
})
function reset() {
  const personal = entries?.[3]
  entries = lessons.map((lesson, i) => ({
    ...lesson,
    state: ['draft', 'review', 'done'][i],
    reply: ['', 'goed', '9'][i],
    comment: i === 2 ? lesson.success : '',
    feedback: null,
    draft: '',
  }))
  if (personal) entries.push({ ...personal, ...cleanWork() })
  index = personal ? 3 : 0
  filter = 'all'
  student = false
  screen = 'home'
}
function correct(x) {
  const value = x.reply.toLowerCase().trim()
  if (!x.unit) return value === x.answer
  const normalized = value.replace(/см2$/, 'см²')
  const number = (normalized.endsWith(x.unit) ? normalized.slice(0, -x.unit.length) : normalized)
    .trim()
    .replace(',', '.')
  return /^\d+(?:\.\d+)?$/.test(number) && Number(number) === Number(x.answer)
}
const action = (key, title, kind = '') =>
  '<button type="button" class="tour-action ' +
  kind +
  '" data-cmd="' +
  key +
  '">' +
  title +
  '</button>'
const home = () =>
  '<button class="tour-back" data-cmd="home">' + icon('back') + 'Все уроки</button>'
function overview() {
  const filters = [
    ['all', 'Все уроки'],
    ['review', 'На проверку'],
    ['done', 'Завершено'],
  ]
  const subset = (key) => entries.filter((x) => key === 'all' || x.state === key)
  const stats = filters
    .map(
      ([key, label]) =>
        '<button data-filter="' +
        key +
        '" aria-pressed="' +
        (key === filter) +
        '"><span>' +
        icon(key) +
        '</span><b>' +
        subset(key).length +
        '</b>' +
        label +
        '</button>',
    )
    .join('')
  const rows = subset(filter)
    .sort((a, b) => Number(b.face === 3) - Number(a.face === 3))
    .map(
      (x) =>
        '<button class="tour-row" data-lesson="' +
        x.face +
        '" data-state="' +
        x.state +
        '"><time>' +
        x.time +
        '</time>' +
        avatar(x) +
        '<span class="tour-person">' +
        escapeText(x.name) +
        '<small>' +
        x.subject +
        '</small></span><span class="tour-topic">' +
        x.topic +
        '</span>' +
        '<span class="tour-open">' +
        (x.state === 'done' ? icon('done') : '') +
        labels[x.state] +
        '</span></button>',
    )
    .join('')
  return (
    '<div class="tour-heading"><h3>' +
    (entries[3] ? 'Кабинет · ' + escapeText(entries[3].teacher) : 'Сегодня в работе') +
    '</h3><span>' +
    date +
    '</span></div>' +
    '<div class="tour-stats" role="group" aria-label="Фильтр уроков">' +
    stats +
    '</div>' +
    '<div class="tour-list">' +
    (rows ||
      '<div class="tour-empty">Все работы проверены.' +
        action('home', 'Все уроки', 'quiet') +
        '</div>') +
    '</div>'
  )
}
function pupil(x) {
  return (
    '<label class="tour-pupil">' +
    avatar(x) +
    '<select aria-label="Выберите ученика">' +
    entries
      .map(
        (y, i) =>
          '<option value="' +
          i +
          '" ' +
          (i === index ? 'selected' : '') +
          '>' +
          escapeText(y.name) +
          '</option>',
      )
      .join('') +
    '</select><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></label>'
  )
}
function assignment(x) {
  const memo =
    '<button class="tour-memo" data-cmd="memo">' +
    icon('memo') +
    'Памятка' +
    icon('next') +
    '</button>'
  return '<div class="tour-task"><h4>' + x.topic + '</h4><p>' + x.task + '</p>' + memo + '</div>'
}
function solve(x) {
  if (x.state === 'draft') {
    return (
      '<div class="tour-info">' +
      icon('pending') +
      '<p>Задания пока нет. Репетитор ещё не отправил его в кабинет.</p></div>' +
      action('teacher', 'Открыть урок репетитора')
    )
  }
  const question = assignment(x)
  if (x.state === 'sent') {
    const note = x.comment ? '<p class="tour-advice"></p>' : ''
    return (
      question +
      note +
      '<form class="tour-answer"><label><input aria-label="Ваш ответ" required autocomplete="off" maxlength="45" ' +
      (x.unit ? 'inputmode="decimal" ' : '') +
      'placeholder="Ваш ответ"><span>' +
      x.unit +
      '</span></label>' +
      '<button type="submit" class="tour-action">' +
      icon('send') +
      'Сдать работу</button></form>'
    )
  }
  const reviewed = x.state === 'done'
  return (
    question +
    '<div class="tour-feedback"><b>Мой ответ</b><span class="tour-reply"></span>' +
    (reviewed ? '<p class="tour-advice"></p>' : '<p>Ответ отправлен, ждём проверки.</p>') +
    '</div>' +
    action('teacher', reviewed ? 'Итоги у репетитора' : 'Проверить ответ')
  )
}
function teach(x) {
  const question = assignment(x)
  if (x.state === 'draft' || x.state === 'sent') {
    const draft = x.state === 'draft'
    return (
      question +
      '<div class="tour-foot"><span>' +
      icon(draft ? 'memo' : 'pending') +
      (draft ? 'Памятка прикреплена' : 'Задание у ученика') +
      '</span>' +
      (draft
        ? action('assign', icon('send') + 'Выдать задание')
        : action('student', 'Перейти к ученику')) +
      '</div>'
    )
  }
  const checked = x.state === 'done'
  const result =
    '<div class="tour-feedback"><b>Ответ ученика</b><span class="tour-reply"></span>' +
    '<span class="tour-correct" data-match="' +
    correct(x) +
    '">' +
    (correct(x) ? icon('done') + 'Верно' : 'Верный ответ — ' + x.answer + ' ' + x.unit) +
    '</span>' +
    (checked ? '<p class="tour-advice"></p>' : '') +
    '</div>'
  if (checked) return question + result + action('student', 'Посмотреть у ученика', 'quiet')
  const retry = action('return', 'На доработку', correct(x) ? 'quiet' : '')
  const accept =
    '<button type="submit" class="tour-action ' +
    (correct(x) ? '' : 'quiet') +
    '">' +
    icon('done') +
    'Принять работу</button>'
  return (
    question +
    result +
    '<form class="tour-comment"><textarea rows="2" maxlength="150" aria-label="Комментарий к работе" placeholder="Комментарий к работе"></textarea>' +
    '<div class="tour-foot">' +
    (correct(x) ? retry + accept : accept + retry) +
    '</div></form>'
  )
}
function detail(x) {
  const top = student
    ? pupil(x)
    : home() + '<div class="tour-owner">' + avatar(x) + escapeText(x.name) + '</div>'
  return (
    '<div class="tour-context">' +
    top +
    '<span class="tour-status" data-state="' +
    x.state +
    '">' +
    (student && x.state === 'sent'
      ? 'К выполнению'
      : student && x.state === 'draft'
        ? 'По плану'
        : status[x.state]) +
    '</span></div>' +
    '<div class="tour-subject">' +
    (student ? '' : '<span>' + escapeText(x.name.split(' ')[0]) + ' · </span>') +
    x.subject +
    ' · ' +
    x.time +
    '</div>' +
    (student ? solve(x) : teach(x))
  )
}
function material(x) {
  return (
    '<button class="tour-back" data-cmd="lesson">' +
    icon('back') +
    'К заданию</button>' +
    '<div class="tour-paper">' +
    icon('memo') +
    '<small>Памятка к уроку</small><h3>' +
    x.topic +
    '</h3><p>' +
    x.material +
    '</p></div>'
  )
}
function render(focus = true) {
  const x = entries[index]
  section.dataset.viewer = student ? 'student' : 'teacher'
  roles.forEach((b, i) => b.setAttribute('aria-pressed', String(student === (i === 1))))
  page.dataset.screen = screen
  page.dataset.phase =
    screen === 'lesson' && ['draft', 'sent'].includes(x.state) && !x.comment ? 'work' : ''
  page.innerHTML = screen === 'home' ? overview() : screen === 'memo' ? material(x) : detail(x)
  const reply = $('.tour-reply'),
    note = $('.tour-advice'),
    field = $('.tour-answer input'),
    comment = $('.tour-comment textarea')
  if (reply) reply.textContent = x.reply
  if (note) note.textContent = 'Комментарий репетитора — ' + x.comment
  if (field) field.value = x.draft
  if (comment) comment.value = x.feedback ?? (correct(x) ? x.success : x.hint)
  page.scrollTop = 0
  page.setAttribute(
    'aria-label',
    screen === 'home'
      ? 'Сегодня в работе'
      : screen === 'memo'
        ? 'Памятка'
        : (student ? 'Ученик. ' : 'Репетитор. ') + x.name + '. ' + x.topic,
  )
  if (focus) {
    if (!reduce.matches) {
      page.getAnimations().forEach((a) => a.cancel())
      page.animate(
        [
          { opacity: 0.25, transform: 'translateY(9px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 315, easing: 'ease-out' },
      )
    }
    const target = typeof focus === 'string' ? $(focus) : page
    target?.focus({ preventScroll: true })
    const box = $('.tour-lid').getBoundingClientRect()
    if (box.top < 0 || box.bottom > innerHeight)
      $('.tour-lid').scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }
}
function go(to, asStudent = student) {
  student = asStudent
  screen = to
  render()
}
function notify() {
  section.dispatchEvent(new Event('ring'))
}
function feedback(accept) {
  const x = entries[index]
  const note = $('.tour-comment textarea').value.trim()
  const changedDecision = accept ? note === x.hint : note === x.success
  x.comment = note && !changedDecision ? note : accept ? 'Работа принята.' : 'Попробуй ещё раз.'
  x.feedback = null
  x.state = accept ? 'done' : 'sent'
  x.draft = accept ? '' : x.reply
  notify()
  go('lesson', !accept)
}
page.addEventListener('input', (e) => {
  if (e.target.matches('input')) {
    e.target.setCustomValidity('')
    entries[index].draft = e.target.value
  }
  if (e.target.matches('textarea')) entries[index].feedback = e.target.value
})
page.addEventListener('change', (e) => {
  if (!e.target.matches('select')) return
  index = Number(e.target.value)
  render('.tour-pupil select')
})
page.addEventListener('submit', (e) => {
  e.preventDefault()
  if (e.target.matches('.tour-comment')) {
    feedback(true)
    return
  }
  const input = $('.tour-answer input')
  if (!input.value.trim()) {
    input.setCustomValidity('Введите ответ.')
    input.reportValidity()
    return
  }
  Object.assign(entries[index], {
    reply: input.value.trim(),
    state: 'review',
    comment: '',
    draft: '',
  })
  notify()
  go('lesson')
})
page.addEventListener('click', (e) => {
  const button = e.target.closest('button')
  if (!button) return
  const { cmd, lesson, filter: key } = button.dataset
  if (key) {
    filter = key
    render('[data-filter="' + key + '"]')
  } else if (lesson != null) {
    index = Number(lesson)
    go('lesson', false)
  } else if (cmd === 'assign') {
    entries[index].state = 'sent'
    notify()
    go('lesson', true)
  } else if (cmd === 'home') {
    filter = 'all'
    go('home', false)
  } else if (cmd === 'return') feedback(false)
  else if (cmd === 'memo' || cmd === 'lesson') go(cmd)
  else if (cmd === 'teacher' || cmd === 'student') go('lesson', cmd === 'student')
})
roles.forEach(
  (b, i) =>
    (b.onclick = () => {
      if (i === 1 && !student) {
        if (screen === 'home' && entries[index].state === 'draft')
          index = entries.findIndex((x) => x.state !== 'draft')
        go('lesson', true)
      } else if (i === 0 && student) go('lesson', false)
      else if (i === 0 && screen !== 'home') {
        filter = 'all'
        go('home', false)
      }
    }),
)
$('.tour-reset').onclick = () => {
  reset()
  render()
  notify()
}
function jump(smooth) {
  section.focus({ preventScroll: true })
  section.scrollIntoView({
    block: 'start',
    behavior: smooth && !reduce.matches ? 'smooth' : 'instant',
  })
}
section.addEventListener('visit-tour', ({ detail }) => {
  if (detail?.example) {
    // Open an existing example without resetting submissions or the custom lesson.
    const which = detail.example
    index = which === 'practice' ? 0 : which === 'review' ? 1 : 2
    if (which === 'practice' && entries[index].state === 'draft') entries[index].state = 'sent'
    student = which !== 'review' || entries[index].state !== 'review'
    screen = which === 'memo' ? 'memo' : 'lesson'
    render(false)
  }

  const hash = '#' + document.documentElement.dataset.view + '-demo'
  if (location.hash !== hash) history.pushState(null, '', hash)
  jump(true)
})
function direct() {
  if (location.hash.endsWith('-demo') || location.hash === '#demo') jump(false)
}
onPageReady(direct)
addEventListener('hashchange', direct)
const observer = new IntersectionObserver(
  ([entry]) => {
    if (!entry.isIntersecting) return
    section.classList.add('present', 'opening')
    setTimeout(() => section.classList.remove('opening'), 1300)
    observer.disconnect()
  },
  { rootMargin: '0px 0px -14% 0px' },
)
observer.observe(section)
reset()
render(false)
