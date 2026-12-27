import { onPageReady } from './ready.js'
const viewer = document.getElementById('workspace-view')
const frame = viewer.querySelector('iframe')
const status = viewer.querySelector('.preview-status')
const retry = status.querySelector('button')
const roles = [...viewer.querySelectorAll('[data-role]')]
let ready = false
let timeout
let pending
let current = '/tutor/home'
let previousFocus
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
    const role = path.split('/')[1]
    for (const button of roles)
      button.setAttribute('aria-pressed', String(button.dataset.role === role))
  } else if (type === 'fenloop:unavailable') fail()
  else if (type === 'fenloop:escape' || type === 'fenloop:exit') close()
})
function push(name, state = null) {
  const hash = '#fennec-' + name
  if (location.hash !== hash) history.pushState(state, '', hash)
}
export function demo(path, direct = false) {
  if (!direct) push('demo', { expanded: true })
  if (!viewer.matches(':modal')) {
    previousFocus = document.activeElement
    viewer.showModal()
    viewer.querySelector('[data-collapse]').focus({ preventScroll: true })
  }
  if (path || !frame.hasAttribute('data-start')) load(path)
}
function collapse() {
  viewer.close()
  previousFocus?.focus({ preventScroll: true })
}
function close() {
  if (!viewer.matches(':modal')) return
  if (history.state?.expanded) history.back()
  else {
    collapse()
    history.replaceState(null, '', '#fennec-features')
    document.getElementById('features').scrollIntoView()
    document.querySelector('[data-feature=home]').focus({ preventScroll: true })
  }
}
viewer.oncancel = (e) => {
  e.preventDefault()
  close()
}
viewer.querySelector('[data-collapse]').onclick = close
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

function direct() {
  if (location.hash === '#fennec-demo' || location.hash === '#demo') demo(undefined, true)
  else if (viewer.open) collapse()
}
window.addEventListener('hashchange', direct)
onPageReady(direct)
