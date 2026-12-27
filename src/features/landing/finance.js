import { tutorFeatures } from './features.js'
const section = document.querySelector('#finance')
const $ = (selector, root = section) => root.querySelector(selector)
const panel = document.querySelector('#panel'),
  content = $('.content', panel)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const rubles = new Intl.NumberFormat('ru-RU', { useGrouping: 'always', maximumFractionDigits: 0 })
const cash = (value) => rubles.format(value) + ' ₽'
const formatDay = (date) => date.toLocaleDateString('ru-RU', { month: 'long', day: 'numeric' })
const capital = (name) => name[0].toUpperCase() + name.slice(1)
const when = new Date()
const dateAt = (month, day = 1) =>
  new Date(when.getFullYear(), when.getMonth() - 5 + month, day, 12)
const people = [
  { name: 'Аня Смирнова', rate: 2000 },
  { name: 'Миша Орлов', rate: 1800 },
  { name: 'Соня Ким', rate: 2200 },
  { name: 'Лев Белов', rate: 2400 },
]
const lessons = (n) =>
  n +
  ' ' +
  (n % 100 >= 11 && n % 100 <= 14
    ? 'уроков'
    : n % 10 === 1
      ? 'урок'
      : n % 10 >= 2 && n % 10 < 5
        ? 'урока'
        : 'уроков')
// Demo snapshots. Payments and balances are tracked in whole lessons.
const paid = [
  [4, 4, 5, 4],
  [6, 5, 6, 6],
  [5, 4, 5, 5],
  [8, 7, 9, 5],
  [8, 9, 8, 8],
  [10, 9, 10, 9],
]
const closing = [
  [0, 1, 0, 2],
  [1, 0, 0, 0],
  [0, 2, 1, -1],
  [0, 0, 2, 1],
  [0, 1, 1, 0],
  [-1, 0, 3, -1],
]
const latest = paid.length - 1
const months = paid.map((counts, i) => {
  const date = dateAt(i)
  const payments = []
  counts.forEach((n, person) => {
    for (let j = 0; j < n; j += 4) {
      const count = Math.min(4, n - j)
      const day = Math.min(i === latest ? when.getDate() : 28, 3 + person * 2 + j * 2)
      payments.push({ person, count, date: dateAt(i, day), amount: people[person].rate * count })
    }
  })
  payments.sort((a, b) => a.date - b.date)
  return {
    label: capital(date.toLocaleDateString('ru-RU', { month: 'long' })) + ' ' + date.getFullYear(),
    short: capital(date.toLocaleDateString('ru-RU', { month: 'long' }).slice(0, 3)),
    payments,
    opening: closing[i - 1] || [0, 0, 0, 0],
    completed: counts.map((n, p) => n + (closing[i - 1]?.[p] || 0) - closing[i][p]),
  }
})
let selected = latest,
  noteTimer,
  countFrame
const total = (month) => month.payments.reduce((sum, row) => sum + row.amount, 0)
const balance = (month, person) =>
  month.opening[person] +
  month.payments.filter((x) => x.person === person).reduce((sum, x) => sum + x.count, 0) -
  month.completed[person]
const escaped = (name) =>
  name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const avatar = (p) =>
  p >= 4
    ? '<span class="portrait" aria-hidden="true">' + escaped(people[p].name[0]) + '</span>'
    : '<span class="portrait" data-face="' + p + '" aria-hidden="true"></span>'
const tick = '<svg aria-hidden="true"><use href="#tick"/></svg>'
const bars = $('.bars')
const barButtons = months.map((m, i) => {
  const button = document.createElement('button')
  button.className = 'month-bar'
  button.innerHTML =
    '<span class="measure"><span class="bar-fill" style="--order:' +
    i +
    '"><b></b></span></span><span class="bar-label">' +
    m.short +
    '</span>'
  button.onclick = () => go(i)
  bars.append(button)
  return button
})
function chart() {
  const values = months.map(total)
  const high = Math.max(93000, ...values)
  barButtons.forEach((btn, i) => {
    const value = values[i]
    btn.setAttribute('aria-pressed', String(i === selected))
    btn.setAttribute('aria-label', months[i].label + ' · ' + cash(value))
    $('.bar-fill', btn).style.height = (100 * value) / high + '%'
    $('b', btn).textContent = rubles.format(value)
  })
  const badge = $('.fin-delta')
  const pct = selected ? Math.round((values[selected] / values[selected - 1] - 1) * 100) : 0
  badge.textContent = selected
    ? (pct > 0 ? '+' : '') + pct + '% к ' + months[selected - 1].short.toLowerCase() + '.'
    : ''
  badge.classList.toggle('negative', pct < 0)
  badge.hidden = !selected
}
function countTo(target, value, animate) {
  const from = Number(target.dataset.amount || 0)
  target.dataset.amount = value
  cancelAnimationFrame(countFrame)
  if (!animate || reduced.matches) {
    target.textContent = cash(value)
    return
  }
  const start = performance.now()
  const frame = (t) => {
    const fraction = Math.min(1, Math.max(0, (t - start) / 760))
    target.textContent = cash(Math.round(from + (value - from) * (1 - (1 - fraction) ** 3)))
    if (fraction < 1) countFrame = requestAnimationFrame(frame)
  }
  countFrame = requestAnimationFrame(frame)
}
function account(person, i) {
  const row = document.createElement('button')
  row.className = 'account'
  row.innerHTML =
    avatar(i) + '<strong>' + escaped(person.name) + '</strong><span class="state"></span><b></b>'
  row.onclick = () => historySheet(i)
  $('.accounts').append(row)
  return row
}
const accountButtons = people.map(account)
document.getElementById('schedule').addEventListener('new-pupil', ({ detail }) => {
  const person = { name: detail.name, rate: 2000 }
  people.push(person)
  months.forEach((m) => {
    m.opening.push(0)
    m.completed.push(0)
  })
  accountButtons.push(account(person, detail.person))
  render()
})
function render(animate = false) {
  const month = months[selected],
    current = selected === latest
  $('.fin-month').textContent = month.label
  $('.fin-prev').disabled = selected === 0
  $('.fin-next').disabled = current
  $('.book-payment span').textContent = current ? 'Отметить оплату' : 'Текущий месяц'
  $('.book-payment svg').style.display = current ? '' : 'none'
  let debt = 0,
    credit = 0
  people.forEach((person, i) => {
    const row = accountButtons[i]
    const n = balance(month, i),
      value = n * person.rate
    debt += Math.max(0, -value)
    credit += Math.max(0, value)
    row.dataset.status = n < 0 ? 'due' : n > 0 ? 'ahead' : 'paid'
    $('.state', row).innerHTML = n < 0 ? 'К оплате' : n > 0 ? 'Аванс' : tick + 'Оплачено'
    $('b', row).textContent = n ? (n > 0 ? '+' : '−') + cash(Math.abs(value)) : cash(0)
  })
  countTo($('.earned strong'), total(month), animate)
  $('.owed strong').textContent = cash(debt)
  $('.credit strong').textContent = cash(credit)
  chart()
  section.dispatchEvent(new Event('balances-changed'))
}
function go(index) {
  if (index < 0 || index > latest || index === selected) return
  selected = index
  clearNote()
  render(true)
}
function sheet(title, body) {
  content.innerHTML = '<h2 id="panelTitle">' + title + '</h2>' + body
  panel.dataset.type = 'finance'
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
}
function historySheet(person) {
  const month = months[selected],
    single = person !== undefined
  const list = month.payments.filter((row) => !single || row.person === person).reverse()
  const title = single ? escaped(people[person].name) : 'История оплат'
  let summary = '<p class="statement-period">' + month.label + '</p>'
  if (single) {
    const n = balance(month, person)
    const details =
      n < 0 ? 'К оплате за ' + lessons(-n) : n > 0 ? 'Аванс за ' + lessons(n) : 'Всё оплачено'
    summary +=
      '<div class="statement-line"><span>' +
      details +
      '</span><b>' +
      cash(Math.abs(n * people[person].rate)) +
      '</b></div>' +
      '<p>На начало месяца — ' +
      cash(month.opening[person] * people[person].rate) +
      '. За месяц проведено ' +
      lessons(month.completed[person]) +
      '.</p>'
  } else
    summary +=
      '<div class="statement-line"><span>Получено за месяц</span><b>' +
      cash(total(month)) +
      '</b></div>'
  const rows = list
    .map(
      (row) =>
        '<li>' +
        avatar(row.person) +
        '<span><strong>' +
        escaped(people[row.person].name) +
        '</strong><small>' +
        formatDay(row.date) +
        ' · ' +
        lessons(row.count) +
        '</small></span><b>+' +
        cash(row.amount) +
        '</b>' +
        (row.manual
          ? '<button class="reverse-payment" aria-label="Отменить отметку об оплате" data-record="' +
            month.payments.indexOf(row) +
            '"><svg><use href="#replay"/></svg></button>'
          : '') +
        '</li>',
    )
    .join('')
  sheet(
    title,
    summary +
      (selected === latest
        ? '<button class="dialog-btn new-record">Отметить оплату</button>'
        : '') +
      '<ul class="statement">' +
      rows +
      '</ul><p class="fin-disclaimer">Демонстрационные данные</p>',
  )
  if (selected === latest) $('.new-record', content).onclick = () => paymentSheet(person)
  for (const button of content.querySelectorAll('.reverse-payment')) {
    const row = month.payments[+button.dataset.record]
    button.onclick = () => {
      sheet(
        'Отменить отметку?',
        '<p>' +
          escaped(people[row.person].name) +
          ' · ' +
          cash(row.amount) +
          ' за ' +
          lessons(row.count) +
          '</p><div class="row"><button class="dialog-btn reverse-confirm">Отменить отметку</button><button class="dialog-btn quiet keep-record">Оставить</button></div>',
      )
      $('.reverse-confirm', content).onclick = () => {
        panel.close()
        undo(row)
      }
      $('.keep-record', content).onclick = () => historySheet(person)
    }
  }
}
function paymentSheet(person) {
  if (selected !== latest) {
    go(latest)
    return
  }
  const month = months[latest]
  const first =
    person ??
    Math.max(
      0,
      people.findIndex((_, i) => balance(month, i) < 0),
    )
  const names = people
    .map(
      (p, i) =>
        '<option value="' +
        i +
        '" ' +
        (first === i ? 'selected' : '') +
        '>' +
        escaped(p.name) +
        '</option>',
    )
    .join('')
  sheet(
    'Отметить оплату',
    '<form class="day-form payment-form"><label>Ученик<select name="person">' +
      names +
      '</select></label>' +
      '<fieldset><legend>За что оплата</legend><div class="payment-choices"><label><input type="radio" name="count" value="1" checked><span>Один урок<b></b></span></label>' +
      '<label><input type="radio" name="count" value="4"><span>Пакет из 4 уроков<b></b></span></label></div></fieldset>' +
      '<div class="balance-preview"><span>Баланс после оплаты</span><strong></strong><small></small></div>' +
      '<p class="fin-disclaimer">Это демо. Запись видна только в этой вкладке. Деньги не списываются.</p><button type="submit" class="dialog-btn"></button></form>',
  )
  const form = $('form', content)
  function update() {
    const i = +form.elements.person.value,
      n = +form.elements.count.value
    const rate = people[i].rate,
      after = balance(month, i) + n
    form
      .querySelectorAll('.payment-choices b')
      .forEach((el, k) => (el.textContent = cash(rate * (k ? 4 : 1))))
    $('.balance-preview strong', form).textContent = cash(after * rate)
    $('.balance-preview small', form).textContent =
      after < 0
        ? 'Осталось оплатить ' + lessons(-after)
        : after
          ? 'Аванс за ' + lessons(after)
          : 'Все уроки оплачены'
    $('.dialog-btn', form).textContent = 'Отметить ' + cash(rate * n)
  }
  update()
  form.onchange = update
  form.onsubmit = (e) => {
    e.preventDefault()
    const i = +form.elements.person.value,
      count = +form.elements.count.value
    const row = { person: i, count, amount: count * people[i].rate, date: when, manual: true }
    month.payments.push(row)
    panel.close()
    render(true)
    if (!reduced.matches) {
      section.dispatchEvent(new Event('deposit'))
      if (!section.classList.contains('rendered')) {
        section.classList.remove('paying')
        void section.offsetWidth
        section.classList.add('paying')
      }
      accountButtons[i].animate([{ background: '#d9ffec' }, { background: 'transparent' }], {
        duration: 1550,
      })
      $('.earned').animate(
        [{ transform: 'none' }, { transform: 'scale(1.045)' }, { transform: 'none' }],
        { duration: 500, delay: 330 },
      )
    }
    notify(people[i].name + ' · +' + cash(row.amount), row)
  }
}
function clearNote() {
  clearTimeout(noteTimer)
  $('.fin-note').hidden = true
}
function undo(row) {
  const items = months[latest].payments
  const i = items.indexOf(row)
  if (i < 0 || !row.manual) return
  items.splice(i, 1)
  render(true)
  notify('Отметка об оплате отменена')
  $('.book-payment').focus({ preventScroll: true })
}
function notify(message, row) {
  clearNote()
  const box = $('.fin-note')
  box.hidden = false
  $('span', box).textContent = message
  $('.unbook', box).hidden = !row
  $('.unbook', box).onclick = row ? () => undo(row) : null
  if (box.getBoundingClientRect().bottom > innerHeight - 4) {
    const reveal = () => {
      if (!box.hidden)
        box.scrollIntoView({ block: 'end', behavior: reduced.matches ? 'instant' : 'smooth' })
    }
    if (row && !reduced.matches && $('.money-art').getBoundingClientRect().bottom > 0)
      setTimeout(reveal, 690)
    else reveal()
  }
  noteTimer = setTimeout(clearNote, row ? 8500 : 2700)
}
$('.fin-prev').onclick = () => go(selected - 1)
$('.fin-next').onclick = () => go(selected + 1)
$('.fin-history').onclick = () => historySheet()
$('.book-payment').onclick = () => paymentSheet()
const visit = (smooth = true) => tutorFeatures.open('finance', { smooth })
section.addEventListener('student-balance', ({ detail }) => {
  const i = detail.person
  const due = balance(months[latest], i) * people[i].rate
  detail.status = due > 0 ? 'ahead' : due < 0 ? 'due' : 'paid'
  detail.label = due ? (due < 0 ? '−' : '+') + cash(Math.abs(due)) : i >= 4 ? cash(0) : 'Оплачено'
  if (detail.open) {
    go(latest)
    visit(false)
    historySheet(i)
  }
})
const schedule = document.querySelector('.schedule')
schedule.addEventListener('visit-finance', () => visit())
schedule.addEventListener('lesson-open', ({ detail }) => {
  const { person, content } = detail
  const row = document.createElement('button')
  const n = balance(months[latest], person)
  row.className = 'lesson-balance'
  row.dataset.status = accountButtons[person].dataset.status
  row.innerHTML =
    '<span>Баланс ученика</span><b>' +
    accountButtons[person].querySelector('b').textContent +
    '</b>'
  row.setAttribute(
    'aria-label',
    'Открыть баланс и оплаты. ' + people[person].name + ' · ' + cash(n * people[person].rate),
  )
  row.onclick = () => {
    panel.close()
    go(latest)
    visit(false)
    historySheet(person)
  }
  content.append(row)
})
render()
const entry = new IntersectionObserver(
  (entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      section.classList.add('present')
      entry.disconnect()
    }
  },
  { rootMargin: '0px 0px -14% 0px' },
)
entry.observe(section)
