import { onPageReady } from './ready.js'

const section = document.getElementById('features')
const buttons = [...section.querySelectorAll('[data-feature]')]
const viewer = section.querySelector('#workspace-view')
const screen = viewer.querySelector('.preview-screen')
const frame = viewer.querySelector('iframe')
const status = viewer.querySelector('.preview-status')
const retry = status.querySelector('button')
const roles = [...viewer.querySelectorAll('[data-role]')]
const expand = section.querySelector('[data-expand]')
const views = {
  home: [
    '/tutor/home',
    'Весь день',
    'перед глазами',
    'Откройте ближайший урок или посмотрите, что требует внимания.',
  ],
  schedule: [
    '/tutor/schedule?view=week',
    'Расписание',
    'без накладок',
    'Откройте занятие или перетащите его на другое время.',
  ],
  students: [
    '/tutor/people',
    'Всё важное',
    'об ученике',
    'Откройте карточку, чтобы посмотреть занятия, прогресс и ошибки.',
  ],
  homework: [
    '/tutor/bank?work=equations',
    'Задания',
    'к ЕГЭ и ОГЭ',
    'Выдайте работу Анне Смирновой и откройте её в роли ученика.',
  ],
  finance: [
    '/tutor/finance',
    'Оплаты',
    'под контролем',
    'Сравните доход по месяцам и отметьте оплату за урок.',
  ],
  student: [
    '/student/home',
    'Кабинет',
    'ученика',
    'Посмотрите расписание, откройте материалы или решите тест.',
  ],
}

let ready = false
let timeout
let pending
let current = views.home[0]
let previousFocus
function highlight(name) {
  const [, title, accent, hint] = views[name]
  section.querySelector('h3 > span').textContent = title
  section.querySelector('em span').textContent = accent
  section.querySelector('.flow-caption p').textContent = hint
  const i = buttons.findIndex((b) => b.dataset.feature === name)
  buttons.forEach((b, index) => {
    b.tabIndex = index === i ? 0 : -1
    if (index === i) b.setAttribute('aria-current', 'location')
    else b.removeAttribute('aria-current')
  })
  section.querySelector('.flow-progress b').textContent = String(i + 1).padStart(2, '0')
  section.querySelector('.flow-progress circle:last-child').style.strokeDasharray =
    (100 * (i + 1)) / buttons.length + ' 100'
  for (const button of roles)
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.role === (name === 'student' ? 'student' : 'tutor')),
    )
}
function fail() {
  clearTimeout(timeout)
  ready = false
  status.hidden = false
  retry.hidden = false
  status.querySelector('span').textContent = 'Демо временно недоступно'
}
async function load(path = current) {
  if (frame.hasAttribute('data-start')) {
    if (ready) frame.contentWindow.postMessage({ type: 'fenloop:navigate', path }, location.origin)
    else pending = path
    return
  }
  current = path
  pending = undefined
  retry.hidden = true
  status.querySelector('span').textContent = 'Открываем кабинет…'
  timeout = setTimeout(fail, 15000)
  // Isolate component styles without framing the site (X-Frame-Options: DENY).
  // Use only our static build entry. Routes and user content stay out of srcdoc.
  frame.dataset.start = path
  try {
    const response = await fetch('/demo.html', {
      mode: 'same-origin',
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout(12000),
    })
    if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/html'))
      throw Error()
    const html = await response.text()
    if (!html.includes('data-showcase')) throw Error()
    frame.srcdoc = html
  } catch {
    fail()
  }
}
retry.onclick = () => {
  frame.removeAttribute('srcdoc')
  delete frame.dataset.start
  load(pending || current)
}
window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || event.source !== frame.contentWindow) return
  const { type, path } = event.data || {}
  if (type === 'fenloop:ready') {
    clearTimeout(timeout)
    ready = true
    status.hidden = true
    if (pending) load(pending)
    pending = undefined
  } else if (type === 'fenloop:page' && typeof path === 'string') {
    current = path
    const [, role, page] = path.split(/[/?]/)
    if (role === 'join') return
    const name =
      role === 'student'
        ? 'student'
        : { work: 'homework', bank: 'homework', people: 'students' }[page] || page
    highlight(Object.hasOwn(views, name) ? name : 'home')
  } else if (type === 'fenloop:unavailable') fail()
  else if (type === 'fenloop:escape' || type === 'fenloop:exit') close()
})
// Fit a desktop workspace inside the illustration. Phones use the cabinet's own
// responsive layout. Expanding never reloads the document or resets demo data.
function resize() {
  const { clientWidth: w, clientHeight: h } = screen
  const scale = !viewer.matches(':modal') && w >= 760 ? Math.min(1, w / 1280) : 1
  frame.style.width = w / scale + 'px'
  frame.style.height = h / scale + 'px'
  frame.style.transform = 'scale(' + scale + ')'
}
new ResizeObserver(resize).observe(screen)
function push(name, state = null) {
  const hash = '#fennec-' + name
  if (location.hash !== hash) history.pushState(state, '', hash)
}
function demo(path, direct = false) {
  if (!direct) push('demo', { expanded: true })
  if (!viewer.matches(':modal')) {
    previousFocus = document.activeElement
    viewer.close()
    viewer.showModal()
    resize()
    viewer.querySelector('[data-collapse]').focus({ preventScroll: true })
  }
  if (path || !frame.hasAttribute('data-start')) load(path)
}
function collapse() {
  viewer.close()
  viewer.show()
  resize()
  previousFocus?.focus({ preventScroll: true })
}
function close() {
  if (!viewer.matches(':modal')) return
  if (history.state?.expanded) history.back()
  else {
    collapse()
    history.replaceState(null, '', '#fennec-features')
    section.scrollIntoView()
    expand.focus({ preventScroll: true })
  }
}
viewer.oncancel = (e) => {
  e.preventDefault()
  close()
}
viewer.querySelector('[data-collapse]').onclick = close
expand.onclick = () => demo()
document.querySelector('[data-open="tour"]').onclick = () => demo('/tutor/home')
for (const button of document.querySelectorAll('[data-demo]'))
  button.onclick = () => demo(button.dataset.demo)
for (const button of roles)
  button.onclick = () => {
    if (button.getAttribute('aria-pressed') === 'true' && current !== '/join') return
    const role = button.dataset.role
    const page = current.split(/[/?]/)[2]
    const target =
      page === 'schedule' ? 'schedule' : ['bank', 'work'].includes(page) ? 'work' : 'home'
    load('/' + role + '/' + target)
  }

function open(name, direct = false, focus = false) {
  if (!direct) push(name)
  if (name === 'ai') name = 'homework'
  if (name === 'features') name = 'home'
  highlight(name)
  load(views[name][0])
  if (focus) buttons.find((b) => b.dataset.feature === name).focus({ preventScroll: true })
  if (!focus || section.getBoundingClientRect().top < -20)
    section.scrollIntoView({
      behavior:
        direct || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
}
for (const [i, button] of buttons.entries()) {
  button.onclick = () => open(button.dataset.feature, false, true)
  button.onkeydown = (e) => {
    const n = buttons.length
    const index = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[
      e.key
    ]
    if (index === undefined) return
    e.preventDefault()
    open(buttons[index].dataset.feature, false, true)
  }
}
export const tutorFeatures = {
  has: (name) => name === 'features' || name === 'ai' || Object.hasOwn(views, name),
  open,
  demo,
}
function restore() {
  const name = location.hash.replace(/^#(?:fennec-)?/, '')
  if (name === 'demo') demo(undefined, true)
  else if (viewer.matches(':modal')) collapse()
  else if (tutorFeatures.has(name)) open(name, true)
}
highlight('home')
onPageReady(restore)
window.addEventListener('hashchange', restore)
const observer = new IntersectionObserver(
  ([entry]) => {
    if (entry.isIntersecting) {
      observer.disconnect()
      if (!frame.hasAttribute('data-start')) load()
    }
  },
  { rootMargin: '320px 0px' },
)
observer.observe(section)
