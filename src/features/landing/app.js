import { onPageReady } from './ready.js'
const $ = (s, where = document) => where.querySelector(s)
const $$ = (s, where = document) => Array.from(where.querySelectorAll(s))
const html = document.documentElement
const poster = $('.poster')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const icon = (name) => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
const menu = $('.menu'),
  nav = $('nav')
const openMenu = (on) => {
  menu.setAttribute('aria-expanded', String(on))
  nav.classList.toggle('open', on)
}
menu.onclick = () => openMenu(!nav.classList.contains('open'))
// The collapsed navigation precedes its toggle in the desktop tab order.
menu.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' && !e.shiftKey && nav.classList.contains('open')) {
    e.preventDefault()
    nav.querySelector('button').focus()
  }
})
nav.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || !nav.classList.contains('open')) return
  const exit = e.shiftKey ? nav.firstElementChild : nav.lastElementChild
  if (e.target === exit) {
    e.preventDefault()
    openMenu(false)
    menu.focus()
  }
})
document.addEventListener('click', (e) => {
  if (!menu.contains(e.target)) openMenu(false)
})
document.addEventListener('focusin', (e) => {
  if (!$('header').contains(e.target)) openMenu(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    openMenu(false)
    menu.focus()
  }
})
function update() {
  html.dataset.view = location.hash.startsWith('#lemur') ? 'lemur' : 'fennec'
  $$('[data-switch]').forEach((btn) =>
    btn.setAttribute('aria-pressed', String(html.dataset.view === btn.dataset.switch)),
  )
  $('meta[name=theme-color]').content = html.dataset.view === 'lemur' ? '#170b35' : '#fff8e9'
  $$('.response').forEach((el) => el.classList.remove('on'))
  openMenu(false)
  window.dispatchEvent(new Event('redraw'))
}
function replay() {
  poster.classList.add('restart')
  void poster.offsetWidth
  poster.classList.remove('restart')
}
function select(view) {
  if (view === html.dataset.view) {
    replay()
    return
  }
  history.pushState(null, '', '#' + view)
  if (document.startViewTransition && !reduced.matches) document.startViewTransition(update)
  else update()
}
window.addEventListener('hashchange', update)
$$('[data-switch]').forEach((btn) => (btn.onclick = () => select(btn.dataset.switch)))
$('.repeat').onclick = replay
$('.brand').onclick = (e) => {
  e.preventDefault()
  replay()
}
update()
const about = $('#about')
function showAbout(smooth) {
  if (!smooth) {
    about.classList.add('present')
    introObserver.disconnect()
  }
  about.focus({ preventScroll: true })
  about.scrollIntoView({
    block: 'start',
    behavior: smooth && !reduced.matches ? 'smooth' : 'instant',
  })
}
$('.see-about').onclick = () => {
  const hash = '#' + html.dataset.view + '-about'
  if (location.hash !== hash) history.pushState(null, '', hash)
  showAbout(true)
}
function directAbout() {
  if (location.hash.endsWith('-about') || location.hash === '#about') showAbout(false)
}
onPageReady(directAbout)
addEventListener('hashchange', directAbout)
const introObserver = new IntersectionObserver(
  (entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return
    about.classList.add('present')
    introObserver.disconnect()
  },
  { rootMargin: '0px 0px -8% 0px' },
)
introObserver.observe(about)
const notes = [
  ['Математика', 'Сегодня в 15:00'],
  ['Задание сдано', 'Можно проверить'],
  ['Урок оплачен', 'Оплата учтена'],
]
let count = 0,
  timer
$$('.touch').forEach(
  (btn) =>
    (btn.onclick = () => {
      const actor = btn.parentNode,
        el = $('.response', actor),
        note = notes[count++ % notes.length]
      el.innerHTML = '<b>' + note[0] + '</b><small>' + note[1] + '</small>'
      clearTimeout(timer)
      el.classList.add('on')
      timer = setTimeout(() => el.classList.remove('on'), 2350)
      if (!reduced.matches) {
        const peek = actor.classList.contains('lem')
        $('img', actor).animate(
          [
            { transform: 'none' },
            {
              transform: peek ? 'translateY(4%) rotate(5deg)' : 'translateY(-7%) rotate(-7deg)',
              offset: 0.33,
            },
            { transform: 'none' },
          ],
          { duration: 570, easing: 'ease-out' },
        )
      }
    }),
)
const panel = $('#panel'),
  content = $('.content')
const session = {
  subject: 'Математика',
  time: '15:00',
  done: false,
  paid: false,
  task: 0,
  tab: 'lesson',
}
let created = false
function button(label, command, extra = '') {
  return (
    '<button class="dialog-btn ' + extra + '" data-action="' + command + '">' + label + '</button>'
  )
}
function disclosure(items, first = false) {
  return items
    .map(
      ([name, body], i) =>
        '<details name="sheet" ' +
        (first && !i ? 'open' : '') +
        '><summary>' +
        name +
        icon('plus') +
        '</summary><p>' +
        body +
        '</p></details>',
    )
    .join('')
}
function head(title) {
  return '<h2 id="panelTitle">' + title + '</h2>'
}
function show(id) {
  if (id === 'faq') {
    $('#faq').dispatchEvent(new Event('visit-faq'))
    return
  }
  if (id === 'signup') {
    $('#signup').dispatchEvent(new Event('visit-signup'))
    return
  }
  if (id === 'tour') {
    if (panel.open) panel.close()
    $('#demo').dispatchEvent(new Event('visit-tour'))
    return
  }
  panel.dataset.type = id
  if (id === 'start') {
    content.innerHTML =
      head(created ? 'Измените занятие' : 'Запланируйте первый урок') +
      '<p>Выберите предмет и время для демо. Новый урок заменит текущий пример. Регистрация не нужна.</p><form><label class="field" for="subject">Предмет</label><input id="subject" name="subject" required maxlength="45" placeholder="Например, математика"><label class="field" for="time">Время занятия сегодня</label><input id="time" type="time" required value="15:00"><div class="row spread"><button class="dialog-btn" type="submit">Создать урок</button>' +
      button('Готовый пример', 'demo', 'quiet') +
      '</div></form>'
    const field = $('#subject')
    $('.quiet', content).type = 'button'
    field.value = session.subject
    $('#time').value = session.time
    field.oninput = () => field.setCustomValidity('')
    $('form', content).onsubmit = (e) => {
      e.preventDefault()
      if (!field.value.trim()) {
        field.setCustomValidity('Укажите предмет.')
        field.reportValidity()
        return
      }
      Object.assign(session, {
        subject: field.value.trim(),
        time: $('#time').value,
        done: false,
        paid: false,
        task: 0,
        tab: 'lesson',
      })
      created = true
      show('demo')
    }
  }
  if (id === 'demo') {
    content.innerHTML =
      head('Кабинет репетитора') +
      '<p>Демо на примере одного занятия. Состояние сохранится до перезагрузки страницы.</p><div class="tabs" role="group" aria-label="Разделы демо"><button data-tab="lesson">Урок</button><button data-tab="task">Задание</button><button data-tab="pay">Оплата</button></div><div class="mini"></div>'
    preview()
  }
  if (id === 'plan') {
    const day = html.dataset.view === 'fennec'
    content.innerHTML =
      head(day ? 'Фенек. Больше времени' : 'Лемур. Всё под контролем') +
      '<p>' +
      (day
        ? 'Фин прыгает в просвет между строками. В «Возможностях» можно посмотреть неделю в кабинете репетитора и попробовать перенести урок.'
        : 'Лемур смотрит на кабинет вверх ногами. Дальше можно открыть расписание, добавить занятие или попробовать перенести урок.') +
      '</p>' +
      '<button class="view-collection dialog-btn dark" type="button">Открыть 3D-коллекцию</button>' +
      '<h3>Что посмотреть на странице</h3>' +
      disclosure([
        [
          'Расписание уже работает',
          'Перетащите занятие на свободное время или откройте его и нажмите «Перенести». Изменения в примере будут видны до перезагрузки.',
        ],
        [
          'Ученики',
          'Выберите ученика, посмотрите ближайшее занятие и оставьте заметку. Из карточки можно открыть расписание, домашку или историю оплат.',
        ],
        [
          'От задания до ответа',
          'На вкладке «Домашка» можно отредактировать вопрос, прикрепить памятку и отправить домашнюю работу. Выберите ответ в кабинете ученика и вернитесь к репетитору для комментария.',
        ],
        [
          'Оплаты',
          'Откройте «Оплаты», выберите ученика и отметьте оплату за занятие или пакет. Сравните доход по месяцам на графике.',
        ],
        [
          'ИИ-помощник',
          'Выберите тему и класс, проверьте черновик с разбором и перенесите его в домашнюю работу. В демо используются примеры из локального банка.',
        ],
        [
          'Тарифы и первый запуск',
          'Нажмите на карточку, чтобы узнать подробности. Сравните «Старт» и «Про», выберите период и начните настройку демо. Выбранные условия отобразятся в форме.',
        ],
        [
          'Кабинет изнутри',
          'Выберите занятие на экране ноутбука. Переключитесь между репетитором и учеником, решите задачу и отправьте комментарий. Кнопка «Заново» сбрасывает ход работы, сохраняя добавленный урок.',
        ],
        [
          'Первый ученик',
          'Введите вымышленные имена репетитора и ученика, выберите предмет и время. В демо кабинета появится ваш урок с готовым заданием.',
        ],
        [
          'Помощь',
          'Выберите тему в частых вопросах. Ссылка под каждым ответом откроет нужный раздел или конкретный урок в демо.',
        ],
      ]) +
      '<p class="source">Вдохновение на Pinterest — <a href="https://guide.pinterest.com/design/gen-z-font-trends/" target="_blank" rel="noopener noreferrer">объём и крупный шрифт</a>, <a href="https://guide.pinterest.com/design/headline-styles/" target="_blank" rel="noopener noreferrer">композиция заголовков</a>.</p>'
  }
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
}
function preview() {
  const { tab, time, done, paid, task } = session
  $$('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)))
  const box = $('.mini')
  const lesson =
    '<div class="item"><div><strong class="name"></strong><small>Сегодня в ' +
    time +
    '</small></div><span class="pill ' +
    (done ? 'done' : '') +
    '">' +
    (done ? icon('tick') + 'Проведён' : icon('clock') + 'В плане') +
    '</span></div>'
  let body = lesson
  if (tab === 'lesson') {
    body +=
      '<p class="note">' +
      (done
        ? 'Урок записан в историю занятий. Теперь можно отправить задание и отметить оплату.'
        : 'Нажмите «Урок проведён», чтобы добавить занятие в историю.') +
      '</p><div class="row spread">' +
      button(done ? 'Снять отметку' : 'Урок проведён', 'done') +
      (done ? button('К заданию', 'task', 'quiet') : button('Изменить урок', 'start', 'quiet')) +
      '</div>'
  }
  if (tab === 'task') {
    body +=
      '<p class="note"><strong>' +
      ['Черновик', 'В кабинете ученика', 'Ответ ученика', 'Проверено'][task] +
      '</strong><br>' +
      [
        'Запиши три главные мысли с урока и приведи пример.',
        'Задание отправлено вместе с конспектом. Переключитесь на пример ответа.',
        'Я выписал правила, подобрал примеры и разобрал ошибку. Решение прикрепил.',
        'Результат появился в кабинете ученика.',
      ][task] +
      '</p><div class="row">' +
      button(['Выдать задание', 'Показать ответ', 'Принять работу', 'К оплате'][task], 'next') +
      '</div>'
  }
  if (tab === 'pay') {
    body +=
      '<p class="note"><strong>' +
      (paid ? 'Оплата отмечена' : 'Ожидает оплаты') +
      '</strong><br>Стоимость занятия в демо — 2 000 ₽. Отметка меняет только запись в кабинете.</p><div class="row">' +
      button(paid ? 'Отменить отметку' : 'Отметить оплату', 'paid') +
      '</div>'
  }
  box.innerHTML = '<div class="body">' + body + '</div>'
  $('.name', box).textContent = session.subject
}
$$('[data-open]:not([data-open=price])').forEach(
  (btn) => (btn.onclick = () => show(btn.dataset.open)),
)
$('.join-shortcut').onclick = () => {
  show('start')
  const tariff = $('.join-price').textContent
  if (!tariff) return
  const summary = document.createElement('div')
  summary.className = 'plan-summary'
  summary.textContent = tariff
  $('#panelTitle').after(summary)
  $('p', content).textContent =
    'Попробуйте демо без регистрации и списаний. Выберите предмет и время. Новый урок заменит текущий пример.'
  $('#subject').focus({ preventScroll: true })
}
$('.close').onclick = () => panel.close()
panel.addEventListener('click', (e) => {
  if (e.target === panel) {
    const r = panel.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      panel.close()
  }
  const button = e.target.closest('button')
  if (!button) return
  const { action, tab } = button.dataset
  if (tab) {
    session.tab = tab
    preview()
    return
  }
  if (!action) return
  if (action === 'done') session.done = !session.done
  else if (action === 'task') session.tab = 'task'
  else if (action === 'paid') session.paid = !session.paid
  else if (action === 'next') {
    if (session.task === 3) session.tab = 'pay'
    else session.task++
  } else {
    show(action)
    return
  }
  preview()
})
