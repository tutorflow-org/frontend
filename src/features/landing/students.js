const section = document.getElementById('students')
const $ = (s) => section.querySelector(s)
const schedule = document.getElementById('schedule')
const work = document.getElementById('homework')
const finance = document.getElementById('finance')
const panel = document.getElementById('panel')
const list = $('.pupil-list')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const drafts = new Map()
const notes = new Map([
  ['Аня Смирнова', 'Повторить сложение дробей. Начать с примера про пиццу.'],
  ['Миша Орлов', 'Обсудить выходные. Повторить неправильные глаголы.'],
  ['Соня Ким', 'Потренироваться переводить минуты в часы.'],
  ['Лев Белов', 'Разобрать проверку уравнений подстановкой.'],
])
let people = [],
  selected = '',
  signature = '',
  adding = false
const get = () => people.find((p) => p.name === selected)
const send = (node, name, detail) => node.dispatchEvent(new CustomEvent(name, { detail }))
function face(node, pupil) {
  if (pupil.person >= 4) {
    delete node.dataset.face
    node.textContent = pupil.name[0].toUpperCase()
  } else {
    node.textContent = ''
    node.dataset.face = pupil.person
  }
}
function show(animate = false) {
  const pupil = get()
  if (!pupil) return
  const { name, person, subject } = pupil
  const index = people.indexOf(pupil)
  ;[...list.children].forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === index)))
  face($('.pupil-person .portrait'), pupil)
  $('.pupil-person h4').textContent = name
  $('.pupil-subject').textContent = subject
  const info = { name, person }
  send(schedule, 'student-calendar', info)
  $('[data-record-view=schedule] b').textContent = info.when
  const balance = $('[data-record-view=finance]'),
    hw = $('[data-record-view=homework]')
  send(finance, 'student-balance', info)
  balance.querySelector('b').textContent = info.label
  balance.dataset.balance = info.status
  const draft = drafts.get(person)
  hw.querySelector('b').textContent = draft ? draft.topic + ' · ' + draft.state : 'Создать задание'
  $('.pupil-note span span').textContent = notes.get(name) || 'Добавить заметку'
  const photos = section.querySelectorAll('.file-photo .portrait')
  const others = people.filter((p) => p !== pupil)
  ;[others[0], pupil, others[1]].forEach((p, i) => face(photos[i], p || pupil))
  if (animate && !reduced.matches) {
    $('.pupil-view').animate(
      [
        { opacity: 0.25, transform: 'translateY(10px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 320, easing: 'ease-out' },
    )
    photos.forEach((photo, i) =>
      photo.parentElement.animate(
        [
          { translate: '0 0' },
          { translate: '0 24%', offset: 0.36 },
          { translate: '0 -8%', offset: 0.78 },
          { translate: '0 0' },
        ],
        { duration: 460, delay: i * 40 },
      ),
    )
  }
}
function select(index) {
  selected = people[index].name
  const btn = list.children[index]
  list.scrollTo({
    left: btn.offsetLeft + (btn.offsetWidth - list.clientWidth) / 2,
    behavior: reduced.matches ? 'instant' : 'smooth',
  })
  show(true)
}
schedule.addEventListener('roster-update', ({ detail }) => {
  people = detail
  if (!get()) selected = people[0].name
  const next = JSON.stringify(people.map((p) => p.name))
  if (signature !== next) {
    signature = next
    list.replaceChildren()
    $('.pupil-count').textContent = people.length
    people.forEach((p, i) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.setAttribute('aria-label', p.name)
      btn.innerHTML = '<span class="portrait" aria-hidden="true"></span><span></span>'
      face(btn.firstChild, p)
      btn.lastChild.textContent = p.name.split(' ')[0]
      btn.onclick = () => select(i)
      list.append(btn)
    })
  }
  show()
})
$('.pupil-add').onclick = () => {
  adding = true
  send(schedule, 'student-calendar', { add: true })
  panel.querySelector('#panelTitle').textContent = 'Новый ученик и первый урок'
  panel.querySelector('.day-form p').textContent =
    'Введите вымышленное имя. В демо урок стоит 2 000 ₽. Данные сохранятся до перезагрузки.'
  panel.addEventListener(
    'close',
    () => {
      adding = false
    },
    { once: true },
  )
}
schedule.addEventListener('student-saved', ({ detail: name }) => {
  if (!adding) return
  select(people.findIndex((p) => p.name === name))
})
work.addEventListener('work-state', ({ detail }) => {
  for (const [person, old] of drafts) {
    if (person !== detail.recipient && old.lesson?.id === detail.lesson?.id) drafts.delete(person)
  }
  drafts.set(detail.recipient, detail)
  show()
})
finance.addEventListener('balances-changed', () => show())
$('[data-record-view=schedule]').onclick = () =>
  send(schedule, 'student-calendar', { name: selected, open: true })
$('[data-record-view=finance]').onclick = () =>
  send(finance, 'student-balance', { person: get().person, open: true })
$('[data-record-view=homework]').onclick = () => {
  const { person, topic, subject } = get()
  send(work, 'student-work', { person, topic, subject, lesson: drafts.get(person)?.lesson })
}
$('.pupil-note').onclick = () => {
  const form = document.createElement('form')
  form.className = 'day-form pupil-editor'
  panel.dataset.type = 'students'
  form.innerHTML =
    '<h2 id="panelTitle">Заметка к уроку</h2><label><span></span><textarea rows="4" name="note" maxlength="160" placeholder="Что повторить на занятии?"></textarea></label><p>Заметка видна только в этой вкладке до перезагрузки.</p><button class="dialog-btn" type="submit">Сохранить</button>'
  form.querySelector('label span').textContent = selected
  form.elements.note.value = notes.get(selected) || ''
  form.onsubmit = (e) => {
    e.preventDefault()
    notes.set(selected, form.elements.note.value.trim())
    show()
    panel.close()
  }
  panel.querySelector('.content').replaceChildren(form)
  panel.showModal()
  form.elements.note.focus()
}
send(schedule, 'read-roster')
