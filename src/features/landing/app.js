const $ = (s, where = document) => where.querySelector(s)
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
    nav.querySelector('a').focus()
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

$('[data-open="tour"]').onclick = () => $('#demo').dispatchEvent(new Event('visit-tour'))
const scenes = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      target.classList.add('present')
      scenes.unobserve(target)
    }
  },
  { rootMargin: '0px 0px -8% 0px' },
)
scenes.observe($('.about'))

const panel = $('#panel')
$('.close').onclick = () => panel.close()
panel.addEventListener('click', (event) => {
  if (event.target !== panel) return
  const { left, right, top, bottom } = panel.getBoundingClientRect()
  if (
    event.clientX < left ||
    event.clientX > right ||
    event.clientY < top ||
    event.clientY > bottom
  )
    panel.close()
})
