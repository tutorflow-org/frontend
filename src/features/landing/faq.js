import { tutorFeatures } from './features.js'
import { onPageReady } from './ready.js'
const section = document.querySelector('#faq')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const tabs = Array.from(section.querySelectorAll('[role=tab]'))
const routes = Array.from(document.querySelectorAll('[data-go]'))
let timer
const body = section.querySelector('.faq-body')
const hashFor = (id) => (id === 'top' ? '#fennec' : '#fennec-' + id)
const writeHash = (hash) => {
  if (location.hash !== hash) history.pushState(null, '', hash)
}
function jump(node, smooth = true) {
  node.focus({ preventScroll: true })
  node.scrollIntoView({
    block: 'start',
    behavior: smooth && !reduced.matches ? 'smooth' : 'instant',
  })
}
for (const a of routes) a.href = hashFor(a.dataset.go)
function direct() {
  const anchor = location.hash.replace(/^#(?:fennec-)?/, '')
  const id = anchor === 'start' ? 'signup' : anchor
  if (['about', 'signup', 'faq'].includes(id)) jump(document.getElementById(id), false)
  if (id === 'fennec') window.scrollTo({ top: 0, behavior: 'instant' })
}
addEventListener('hashchange', direct)
onPageReady(direct)

for (const a of routes)
  a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    clearTimeout(timer)
    const { go, lesson } = a.dataset
    if (go === 'demo') {
      document
        .querySelector('#demo')
        .dispatchEvent(new CustomEvent('visit-tour', { detail: { example: lesson } }))
    } else if (go === 'homework') {
      document.querySelector('#schedule').dispatchEvent(new Event('visit-homework'))
    } else if (tutorFeatures.has(go)) {
      tutorFeatures.open(go)
    } else {
      writeHash(hashFor(go))
      if (go === 'top') {
        document.querySelector('header .brand').focus({ preventScroll: true })
        window.scrollTo({ top: 0, behavior: reduced.matches ? 'instant' : 'smooth' })
      } else jump(document.getElementById(go))
    }
  })

document.querySelector('#pricing').addEventListener('choose-plan', ({ detail }) => {
  const signup = document.querySelector('#signup')
  const summary = signup.querySelector('[slot="plan"]')
  summary.hidden = false
  summary.textContent = detail
  writeHash(hashFor('signup'))
  jump(signup)
})

const react = () => section.dispatchEvent(new Event('answer'))
function change(tab) {
  const from = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true')
  const index = tabs.indexOf(tab)
  if (from === index) return
  tabs.forEach((t) => {
    t.tabIndex = t === tab ? 0 : -1
    t.setAttribute('aria-selected', String(t === tab))
    document.getElementById(t.getAttribute('aria-controls')).hidden = t !== tab
  })
  body.style.setProperty('--tab', index)
  if (!reduced.matches) {
    const panel = document.getElementById(tab.getAttribute('aria-controls'))
    panel.getAnimations().forEach((a) => a.cancel())
    panel.animate(
      [
        { opacity: 0.15, transform: 'translateX(' + Math.sign(index - from) * 14 + 'px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 335, easing: 'cubic-bezier(.16,1,.3,1)' },
    )
  }
  react()
}
tabs.forEach((tab, i) => {
  tab.onclick = () => change(tab)
  tab.onkeydown = (e) => {
    const next = {
      ArrowLeft: (i + tabs.length - 1) % tabs.length,
      ArrowRight: (i + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[e.key]
    if (next === undefined) return
    e.preventDefault()
    tabs[next].focus({ preventScroll: true })
    change(tabs[next])
  }
})

function expand(btn, on) {
  btn.setAttribute('aria-expanded', String(on))
  document.getElementById(btn.getAttribute('aria-controls')).inert = !on
}
body.addEventListener('click', (e) => {
  const button = e.target.closest('button[aria-expanded]')
  if (!button) return
  const group = button.closest('[role=tabpanel]')
  const old = group.querySelector('[aria-expanded=true]')
  if (old) expand(old, false)
  clearTimeout(timer)
  if (old === button) return
  expand(button, true)
  react()
  // Keep an answer legible if folding an earlier question moved this one up.
  timer = setTimeout(
    () => {
      if (group.hidden) return
      const row = button.closest('.faq-item')
      const box = row.getBoundingClientRect()
      if (box.top < 0 || box.bottom > innerHeight)
        row.scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'instant' : 'smooth' })
    },
    reduced.matches ? 0 : 355,
  )
})
const observer = new IntersectionObserver(
  ([entry]) => {
    if (entry.isIntersecting) {
      section.classList.add('present')
      observer.disconnect()
    }
  },
  { rootMargin: '0px 0px -8% 0px' },
)
observer.observe(section)
