import { tutorFeatures } from './features.js'
const section = document.querySelector('.schedule')
const $ = (selector, root = section) => root.querySelector(selector)
const week = $('.week'),
  list = $('.timeline'),
  scroll = $('.scroll-hours')
const filter = $('.person-filter'),
  kind = $('.kind-filter')
const panel = document.querySelector('#panel'),
  content = $('.content', panel)
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const now = new Date()
const date = (d) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 12)
const label = (i) => date(i).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
const daysShort = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const dayName = (i) => daysShort[date(i).getDay()]
const monday = -((now.getDay() + 6) % 7)
const pupils = [
  [
    'Аня Смирнова',
    'Математика',
    'Дроби с разными знаменателями',
    'Приведите дроби к общему знаменателю. Например, 1/2 + 1/3 = 3/6 + 2/6 = 5/6. Попробуйте сложить 1/4 и 2/3.',
  ],
  [
    'Миша Орлов',
    'Английский язык',
    'Past Simple',
    'Используйте вторую форму глагола для действий в прошлом. I visited my friend yesterday. Составьте три предложения о своих выходных.',
  ],
  [
    'Соня Ким',
    'Физика',
    'Скорость и расстояние',
    'Умножьте скорость на время в пути. Какое расстояние проедет велосипедист за полчаса со скоростью 18 км/ч?',
  ],
  [
    'Лев Белов',
    'Математика',
    'Линейные уравнения',
    'В уравнении 2x + 3 = 11 вычтите 3 из обеих частей, затем разделите на 2. Проверьте ответ подстановкой.',
  ],
]
const events = []
let uid = 0
const layout = [
  [
    [12, 0],
    [15, 1],
  ],
  [
    [13, 2],
    [16, 3],
  ],
  [
    [12, 1],
    [14.5, 0],
  ],
  [
    [13.5, 3],
    [15, 2],
  ],
  [
    [12, 0],
    [16, 1],
  ],
  [[14, 2]],
  [[13, 1]],
]
for (let offset = -7; offset <= 7; offset += 7)
  layout.forEach((items, i) => {
    const day = monday + i + offset
    items.forEach(([hour, n]) => {
      const person = (n + (offset === 0 ? 0 : 1)) % 4
      const [name, subject, topic, material] = pupils[person]
      const time = 60 * (offset ? 12 + Math.floor((hour - 11) % 5) : hour)
      events.push({
        id: ++uid,
        time,
        day,
        duration: 60,
        person,
        name,
        subject,
        topic,
        material,
        done: day < 0 && time === 720,
      })
    })
  })
const clock = (t) =>
  String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')
const shortName = (x) => x.name.split(' ')[0]
const lessons = (n) =>
  n +
  ' ' +
  (n % 100 >= 11 && n % 100 <= 14
    ? 'уроков'
    : n % 10 === 1
      ? 'урок'
      : n % 10 > 1 && n % 10 <= 4
        ? 'урока'
        : 'уроков')
const windowSize = () =>
  list.clientWidth >= 826
    ? 7
    : list.clientWidth >= 633
      ? 5
      : list.clientWidth >= 459
        ? 4
        : list.clientWidth >= 292
          ? 3
          : 2
let size = windowSize(),
  start = home(),
  moving = null,
  feedbackTimer
function home() {
  return size === 7 ? monday : -Math.floor((size - 1) / 2)
}
function inView(day) {
  return day >= start && day < start + size
}
function visible() {
  return events.filter(
    (e) =>
      inView(e.day) &&
      (!filter.value || e.name === filter.value) &&
      (!kind.value || e.done === (kind.value === 'done')),
  )
}
function make(tag, cls = '', text) {
  const node = document.createElement(tag)
  node.className = cls
  if (text != null) node.textContent = text
  return node
}
function face(event) {
  const node = make('span', 'portrait')
  node.setAttribute('aria-hidden', 'true')
  if (event.person < 0 || event.person >= 4) node.textContent = event.name[0].toUpperCase()
  else node.dataset.face = event.person
  return node
}
const svg = (path) => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + path + '"/></svg>'
const tick = '<svg aria-hidden="true"><use href="#tick"/></svg>'
const plus = '<svg aria-hidden="true"><use href="#plus"/></svg>'
function refill(value = '') {
  filter.replaceChildren(new Option('Все ученики', ''))
  pupils.forEach(([name]) => filter.add(new Option(name, name)))
  filter.value = value
}
const feedback = $('.feedback')
function notify(message, action, callback, timeout = 4200) {
  clearTimeout(feedbackTimer)
  $('.trail')?.remove()
  feedback.hidden = !message
  feedback.replaceChildren(make('span', '', message))
  if (action) {
    const btn = make('button', '', action)
    btn.onclick = callback
    feedback.append(btn)
  }
  if (message && timeout)
    feedbackTimer = setTimeout(() => {
      feedback.hidden = true
      $('.trail')?.remove()
    }, timeout)
}
const conflict = (day, start, duration, except) =>
  events.find(
    (x) =>
      x !== except && x.day === day && start < x.time + x.duration && start + duration > x.time,
  )
const shown = (entry) => $('[data-slot="' + entry.id + '"]')
function cancel() {
  moving = null
  notify('')
  section.classList.remove('picking')
  list
    .querySelectorAll('.target,.origin,.occupied')
    .forEach((n) => n.classList.remove('target', 'origin', 'occupied'))
}
function render(focus) {
  cancel()
  publishRoster()
  const oldScroll = scroll.scrollTop
  const end = start + size - 1
  const same = date(start).getMonth() === date(end).getMonth()
  $('.period').textContent = (same ? date(start).getDate() : label(start)) + ' – ' + label(end)
  const entries = visible()
  const low = Math.min(12, ...entries.map((e) => Math.floor(e.time / 60)))
  const high = Math.max(17, ...entries.map((e) => Math.ceil((e.time + e.duration) / 60)))
  const n = high - low
  list.style.setProperty('--hours', n)
  $('.grid-box').style.setProperty('--cols', size)
  const axis = make('div', 'hours')
  list.replaceChildren(axis)
  for (let i = low; i < high; i++) axis.append(make('span', 'stamp', clock(i * 60)))
  const head = make('span', 'time-mark')
  head.innerHTML = '<svg aria-hidden="true"><use href="#clock"/></svg>'
  week.replaceChildren(head)
  for (let d = start; d <= end; d++) {
    const tag = make('div', 'weekday' + (d === 0 ? ' current' : ''))
    tag.append(make('span', '', dayName(d)), make('strong', '', date(d).getDate()))
    week.append(tag)
    const col = make('div', 'column' + (d === 0 ? ' current' : ''))
    col.dataset.day = d
    for (let hr = low; hr < high; hr++) {
      const cell = make('button', 'cell')
      const time = hr * 60
      cell.dataset.time = time
      cell.dataset.day = d
      cell.setAttribute('aria-label', label(d) + ', ' + clock(time) + '. Добавить урок')
      cell.innerHTML = plus
      if (entries.some((e) => e.day === d && e.time <= time && e.time + e.duration >= time + 60))
        cell.tabIndex = -1
      cell.onclick = () => (moving ? move(moving, d, time) : edit(null, d, time))
      col.append(cell)
    }
    entries
      .filter((entry) => entry.day === d)
      .sort((a, b) => a.time - b.time)
      .forEach((entry) => {
        const item = make('button', 'appointment')
        item.dataset.slot = entry.id
        item.dataset.tone = entry.person >= 4 ? -1 : entry.person
        item.style.top = ((entry.time / 60 - low) / n) * 100 + '%'
        item.style.height = 'calc(' + (entry.duration / 60 / n) * 100 + '% - 5px)'
        item.style.setProperty('--delay', Math.min(7, d - start + entry.time / 180 - 4) * 50 + 'ms')
        const caption = make('span', 'caption', shortName(entry))
        const slotTime = clock(entry.time) + '–' + clock(entry.time + entry.duration)
        item.setAttribute(
          'aria-label',
          entry.name +
            ', ' +
            entry.subject +
            ', ' +
            label(d) +
            ', ' +
            slotTime +
            (entry.done ? ', проведён' : ''),
        )
        item.title = entry.name + ' · ' + entry.subject + ' · ' + slotTime
        item.append(caption, make('span', 'rangetime', slotTime))
        item.classList.toggle('miniature', entry.duration < 45)
        if (entry.done) {
          const mark = make('span', 'completed')
          mark.innerHTML = tick
          item.append(mark)
        }
        if (entry.duration >= 60) item.append(face(entry))
        item.onclick = () => {
          if (moving && entry !== moving) {
            notify('Это время занято. Выберите свободное окно.', 'Отмена', cancel, 0)
            return
          }
          cancel()
          lesson(entry)
        }
        draggable(item, entry)
        col.append(item)
      })
    list.append(col)
  }
  const metric = $('.metrics')
  metric.replaceChildren(make('span', '', lessons(entries.length)))
  const complete = entries.filter((e) => e.done).length
  if (complete) metric.append(make('span', '', 'Проведено ' + complete))
  if (!entries.length) {
    if (filter.value || kind.value)
      notify('Уроков по фильтру нет', 'Сбросить', () => {
        filter.value = ''
        kind.value = ''
        render()
      })
    else notify('В эти дни уроков пока нет', 'Добавить', () => edit(null, start, 720))
  }
  scroll.scrollTop = oldScroll
  if (focus) {
    const item = shown(focus)
    if (item) {
      const top = item.offsetTop
      if (
        top < scroll.scrollTop ||
        top + item.offsetHeight > scroll.scrollTop + scroll.clientHeight
      )
        scroll.scrollTop = top - 40
      if (!section.closest('.flow-stop').inert && section.getBoundingClientRect().bottom > 0)
        item.focus({ preventScroll: true })
      if (!reduce.matches)
        item.animate([{ scale: 1 }, { scale: 1.04 }, { scale: 1 }], { duration: 420 })
    }
  }
}
function highlight(entry) {
  section.classList.add('picking')
  shown(entry)?.classList.add('origin')
  list.querySelectorAll('.cell').forEach((cell) => {
    const valid =
      +cell.dataset.time + entry.duration <= 1440 &&
      !conflict(+cell.dataset.day, +cell.dataset.time, entry.duration, entry)
    cell.classList.toggle('target', valid)
    cell.classList.toggle('occupied', !valid)
  })
}
function choose(entry) {
  moving = entry
  highlight(entry)
  notify('Выберите свободное время для урока', 'Отмена', cancel, 0)
  list.querySelector('.target')?.focus({ preventScroll: true })
}
function move(entry, day, time, replay = false) {
  if (entry.day === day && entry.time === time) {
    cancel()
    return
  }
  if (time + entry.duration > 1440 || conflict(day, time, entry.duration, entry)) {
    if (moving) notify('Занято. Выберите другое время.', 'Отмена', cancel, 0)
    else {
      cancel()
      notify('Это время занято. Урок остался на месте.')
    }
    return
  }
  const from = shown(entry)?.getBoundingClientRect()
  const before = { day: entry.day, time: entry.time }
  Object.assign(entry, { day, time })
  render()
  const tile = shown(entry)
  if (tile && from && !reduce.matches) {
    const to = tile.getBoundingClientRect()
    const x = from.left - to.left,
      y = from.top - to.top
    const fly = tile.animate(
      [
        { transform: 'translate(' + x + 'px,' + y + 'px)', offset: 0 },
        {
          transform: 'translate(' + x + 'px,' + (y - 6) + 'px) scale(1.055) rotate(-2deg)',
          boxShadow: '0 12px 18px #2b3c8033',
          offset: 0.2,
        },
        {
          transform:
            'translate(' + x * 0.56 + 'px,' + (y * 0.52 - 15) + 'px) scale(1.08) rotate(2deg)',
          boxShadow: '0 15px 26px #2b3c8038',
          offset: 0.55,
        },
        { transform: 'translate(0,0) scale(.98)', offset: 0.91 },
        { transform: 'none' },
      ],
      { duration: replay ? 1280 : 560, easing: 'ease-in-out' },
    )
    tile.classList.add('flying')
    fly.onfinish = () => tile.classList.remove('flying')
  }
  notify(
    'Урок перенесён · ' + dayName(day) + ', ' + clock(time),
    'Вернуть',
    () => {
      Object.assign(entry, before)
      render(entry)
    },
    6500,
  )
  if (tile && from && replay) {
    const prev = $('.column[data-day="' + before.day + '"]')
    const r = prev?.getBoundingClientRect()
    if (r) {
      const trail = make('div', 'trail', clock(before.time))
      trail.setAttribute('aria-hidden', 'true')
      trail.style.top = from.top - r.top + 'px'
      trail.style.height = from.height + 'px'
      prev.prepend(trail)
    }
  }
}
function draggable(item, entry) {
  // Only the actively dragged lesson moves. Decorative 3D objects have no pointer controls.
  let drag
  item.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || moving || e.pointerType === 'touch') return
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
    item.setPointerCapture(e.pointerId)
  })
  item.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.active && Math.hypot(dx, dy) < 6) return
    if (!drag.active) {
      drag.active = true
      highlight(entry)
      item.classList.add('dragged')
    }
    item.style.translate = dx + 'px ' + dy + 'px'
    const dest = document
      .elementsFromPoint(e.clientX, e.clientY)
      .find((n) => n.classList.contains('cell'))
    if (drag.over !== dest) {
      drag.over?.classList.remove('over')
      drag.over = dest
      dest?.classList.add('over')
    }
  })
  function release(e) {
    if (!drag) return
    if (drag.active) {
      const cell = drag.over
      cell?.classList.remove('over')
      item.style.translate = ''
      item.classList.remove('dragged')
      const ignore = (ev) => {
        ev.stopImmediatePropagation()
        ev.preventDefault()
      }
      item.addEventListener('click', ignore, { capture: true, once: true })
      setTimeout(() => item.removeEventListener('click', ignore, true), 150)
      if (cell && e.type === 'pointerup') move(entry, +cell.dataset.day, +cell.dataset.time)
      else cancel()
    }
    drag = null
  }
  item.addEventListener('pointerup', release)
  item.addEventListener('pointercancel', release)
  item.addEventListener('lostpointercapture', release)
}
$('.watch').onclick = () => {
  cancel()
  const entries = visible()
  const find = entries.filter((x) => x.duration === 60 && x.time >= 720 && x.time < 1020)
  const candidate =
    find.find((x) => !x.done && x.day === start + Math.floor(size / 2)) ||
    find.find((x) => !x.done) ||
    find[0] ||
    entries[0]
  if (!candidate) {
    notify('Сначала добавьте урок или выберите другую неделю.')
    return
  }
  let cells = [...list.querySelectorAll('.cell')].filter((cell) => {
    const day = +cell.dataset.day,
      time = +cell.dataset.time
    return (
      day !== candidate.day &&
      time >= 780 &&
      time < 1020 &&
      !conflict(day, time, candidate.duration)
    )
  })
  if (!cells.length) {
    notify('Свободное время рядом не найдено.')
    return
  }
  const score = (c) =>
    Math.abs(+c.dataset.day - candidate.day - 1) * 90 +
    Math.abs(+c.dataset.time - (candidate.time >= 900 ? 780 : 900))
  const target = cells.sort((a, b) => score(a) - score(b))[0]
  scroll.scrollTop = 0
  move(candidate, +target.dataset.day, +target.dataset.time, true)
  if (list.getBoundingClientRect().bottom > window.innerHeight)
    list.scrollIntoView({ block: 'center', behavior: reduce.matches ? 'instant' : 'smooth' })
}
$('.back').onclick = () => {
  start -= size
  render()
}
$('.ahead').onclick = () => {
  start += size
  render()
}
$('.today').onclick = () => {
  start = home()
  render()
}
filter.onchange = kind.onchange = () => render()
$('.add-lesson').onclick = () => {
  cancel()
  edit(null, inView(0) ? 0 : start)
}
function finish(entry) {
  entry.done = !entry.done
  render(entry)
  notify(entry.done ? 'Урок отмечен как проведённый' : 'Отметка снята')
}
function dialog(title) {
  panel.dataset.type = 'schedule'
  const h = make('h2', '', title)
  h.id = 'panelTitle'
  content.replaceChildren(h)
  panel.scrollTop = 0
  if (!panel.open) panel.showModal()
}
function lesson(entry) {
  dialog(entry.subject)
  const who = make('div', 'who'),
    details = make('div')
  details.append(
    make('strong', '', entry.name),
    make(
      'p',
      '',
      label(entry.day) + ' · ' + clock(entry.time) + ' – ' + clock(entry.time + entry.duration),
    ),
  )
  who.append(face(entry), details)
  content.append(who)
  if (entry.topic) content.append(make('h3', '', entry.topic))
  if (entry.material) {
    const material = make('details')
    material.innerHTML =
      '<summary>Материал к уроку<svg aria-hidden="true"><use href="#plus"/></svg></summary>'
    material.append(make('p', '', entry.material))
    content.append(material)
    if (entry.person >= 0) {
      const open = make('button', 'lesson-assignment', 'Домашняя работа')
      open.insertAdjacentHTML(
        'beforeend',
        '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>',
      )
      open.onclick = () => {
        panel.close()
        section.dispatchEvent(new CustomEvent('visit-homework', { detail: { lesson: entry } }))
      }
      content.append(open)
    }
  }
  if (entry.person >= 0)
    section.dispatchEvent(
      new CustomEvent('lesson-open', { detail: { person: entry.person, content } }),
    )
  const row = make('div', 'row spread')
  const done = make('button', 'dialog-btn', entry.done ? 'Снять отметку' : 'Урок проведён')
  done.onclick = () => {
    panel.close()
    finish(entry)
  }
  const change = make('button', 'dialog-btn quiet', 'Изменить')
  change.onclick = () => edit(entry)
  const transfer = make('button', 'dialog-btn quiet', 'Перенести')
  transfer.onclick = () => {
    panel.close()
    choose(entry)
  }
  row.append(done, transfer, change)
  content.append(row)
}
function edit(entry, selected = entry?.day, at) {
  dialog(entry ? 'Изменить урок' : 'Добавить урок')
  const form = make('form', 'day-form')
  form.innerHTML =
    '<p>Демо расписания. Изменения видны до перезагрузки страницы.</p>' +
    '<label>Ученик<input name="pupil" placeholder="Имя и фамилия" maxlength="36" required></label>' +
    '<label>Предмет<input name="subject" placeholder="Например, физика" maxlength="40" required></label>' +
    '<label>День<select name="date"></select></label>' +
    '<div class="time-fields"><label>Начало<input required type="time" name="hour"></label><label>Длительность<select name="duration"></select></label></div>' +
    '<div class="warning" role="alert"></div><button type="submit" class="dialog-btn">' +
    (entry ? 'Сохранить' : 'Добавить в расписание') +
    '</button>'
  const { pupil, subject, date, hour, duration } = form.elements
  for (let i = start - 7; i < start + size + 7; i++)
    date.add(new Option(dayName(i) + ', ' + label(i), i))
  ;[30, 45, 60, 90].forEach((t) => duration.add(new Option(t + ' мин', t)))
  if (!date.querySelector('option[value="' + selected + '"]'))
    date.add(new Option(dayName(selected) + ', ' + label(selected), selected))
  date.value = selected
  pupil.value = entry?.name || ''
  subject.value = entry?.subject || ''
  duration.value = entry?.duration || 60
  if (!entry && filter.value) {
    pupil.value = filter.value
    subject.value = pupils.find(([name]) => name === filter.value)?.[1] || ''
  }
  const last = events
    .filter((e) => e.day === selected)
    .sort((a, b) => a.time - b.time)
    .at(-1)
  hour.value = clock(
    entry?.time ??
      at ??
      (last && last.time + last.duration <= 1380 ? last.time + last.duration : 600),
  )
  const error = $('.warning', form)
  form.oninput = () => (error.textContent = '')
  form.onsubmit = (e) => {
    e.preventDefault()
    const name = pupil.value.trim(),
      topic = subject.value.trim()
    if (!name || !topic) {
      error.textContent = 'Укажите имя ученика и предмет.'
      return
    }
    const i = +date.value,
      [h, m] = hour.value.split(':').map(Number),
      begin = 60 * h + m,
      end = begin + Number(duration.value)
    if (end > 1440) {
      error.textContent = 'Занятие должно закончиться в этот же день.'
      return
    }
    const clash = conflict(i, begin, end - begin, entry)
    if (clash) {
      error.textContent =
        'Это время занято. ' +
        clash.name +
        ' · ' +
        clock(clash.time) +
        ' – ' +
        clock(clash.time + clash.duration) +
        '. Выберите другое время.'
      return
    }
    let person = pupils.findIndex((p) => p[0] === name)
    if (person < 0) {
      person = pupils.push([name, topic]) - 1
      section.dispatchEvent(
        new CustomEvent('new-pupil', { detail: { person, name, subject: topic } }),
      )
    }
    const updated = {
      id: entry?.id ?? ++uid,
      day: i,
      time: begin,
      duration: end - begin,
      name,
      subject: topic,
      person,
      done: entry?.done || false,
    }
    if (entry) {
      if (topic === entry.subject)
        Object.assign(updated, { topic: entry.topic, material: entry.material })
      events.splice(events.indexOf(entry), 1)
    }
    events.push(updated)
    if (!inView(i)) start = i
    refill()
    kind.value = ''
    panel.close()
    render(updated)
    section.dispatchEvent(new CustomEvent('student-saved', { detail: updated.name }))
    notify(entry ? 'Изменения сохранены' : 'Урок добавлен в расписание')
  }
  content.append(form)
}
const sections = [
  ['Главная', 'M3 10 12 3 21 10V20H15V14H9V20H3Z'],
  ['Расписание', 'M4 5H20Q21 5 21 7V20H3V7Q3 5 4 5M3 10H21M8 3V7M16 3V7M8 14H9M14 14H15M8 17H9'],
  [
    'Ученики',
    'M15 20v-1a6 5 0 0 0-12 0v1M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 7M17 14q4 1 4 6',
  ],
  ['Задания', 'M4 3H17V18H4ZM8 7H13M8 11H13M8 21H20V6'],
  ['Проверка', 'M8 5H4V21H20V5H16M8 3H16V7H8ZM8 14l3 3 5-6'],
  ['Финансы', 'M3 8V6L18 3V8M3 8H21V20H3ZM20 12h-4a2 2 0 0 0 0 4h4'],
]
function menu(on) {
  $('.rail').classList.toggle('open', on)
  $('.rail-toggle').setAttribute('aria-expanded', String(on))
}
$('.rail-toggle').onclick = () => menu(!$('.rail').classList.contains('open'))
document.addEventListener('click', (e) => {
  if (!e.target.closest('.rail-toggle,.rail')) menu(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    menu(false)
    cancel()
  }
})
sections.forEach(([name, path], index) => {
  const link = make('button', 'rail-link')
  link.innerHTML = svg(path)
  link.title = name
  link.setAttribute('aria-label', name)
  link.append(make('span', '', name))
  if (index === 1) link.setAttribute('aria-current', 'page')
  link.onclick = () => {
    menu(false)
    cancel()
    if (index === 1) {
      filter.value = kind.value = ''
      start = home()
      render()
      return
    }
    if (index === 2) {
      tutorFeatures.open('students')
      return
    }
    if (index === 0) {
      dialog('Сегодня в работе')
      const people = events.filter((e) => e.day === 0).sort((a, b) => a.time - b.time)
      if (!people.length) content.append(make('p', '', 'Сегодня занятий нет.'))
      people.forEach((x) => {
        const row = make('button', 'student-row')
        row.append(face(x), make('strong', '', x.name), make('span', '', clock(x.time)))
        row.onclick = () => {
          start = home()
          filter.value = kind.value = ''
          render()
          lesson(x)
        }
        content.append(row)
      })
      return
    }
    if (index === 3 || index === 4) {
      section.dispatchEvent(
        new CustomEvent('visit-homework', { detail: index === 4 ? 'check' : 'compose' }),
      )
      return
    }
    section.dispatchEvent(new Event('visit-finance'))
  }
  $('.rail-links').append(link)
})
function publishRoster() {
  const detail = pupils.map(([name, subject, topic], person) => ({ name, subject, topic, person }))
  section.dispatchEvent(new CustomEvent('roster-update', { detail }))
}
section.addEventListener('read-roster', publishRoster)
// The student file reads the same lesson records used by the calendar.
section.addEventListener('student-calendar', ({ detail }) => {
  if (detail.add) {
    const selected = filter.value
    filter.value = ''
    edit(null, 0)
    filter.value = selected
    return
  }
  const upcoming = events
    .filter((e) => e.name === detail.name && !e.done && e.day >= 0)
    .sort((a, b) => a.day - b.day || a.time - b.time)
  const next = upcoming[0]
  if (detail.open) {
    tutorFeatures.open('schedule')
    start = home()
    if (next && !inView(next.day)) start = next.day
    filter.value = detail.name
    kind.value = ''
    render()
    if (next) scroll.scrollTop = shown(next)?.offsetTop || 0
  } else {
    detail.when = next
      ? (next.day === 0 ? 'Сегодня' : next.day === 1 ? 'Завтра' : label(next.day)) +
        ', ' +
        clock(next.time)
      : 'Нет в плане'
  }
})
refill()
render()
new ResizeObserver(() => {
  const next = windowSize()
  if (size === next) return
  const here = inView(0)
  size = next
  if (here) start = home()
  render()
}).observe(scroll)
const show = () => {
  section.classList.add('visible', 'staging')
  section.dispatchEvent(new Event('enterbook'))
  setTimeout(() => section.classList.remove('staging'), 1480)
}
const watcher = new IntersectionObserver(
  (entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      show()
      watcher.disconnect()
    }
  },
  { rootMargin: '0px 0px -30px 0px' },
)
watcher.observe($('.intro'))
let currentView = document.documentElement.dataset.view
addEventListener('redraw', () => {
  if (currentView === document.documentElement.dataset.view) return
  currentView = document.documentElement.dataset.view
  if (section.getBoundingClientRect().top >= window.innerHeight - 5) {
    section.classList.remove('visible')
    watcher.observe($('.intro'))
  }
})
