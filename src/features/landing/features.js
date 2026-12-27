import { onPageReady, onSectionChange } from './ready.js'

export const tutorFeatures = (() => {
  const block = document.getElementById('features')
  const stops = [...block.querySelectorAll('.flow-stop')]
  const pages = stops.map((stop) => stop.querySelector('section'))
  const buttons = [...block.querySelectorAll('[data-feature]')]
  const marker = block.querySelector('.flow-marker')
  const meter = block.querySelector('.flow-progress')
  const dock = block.querySelector('.flow-bar')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let current = -1
  let transition
  const locate = (id) =>
    id === 'features' ? 0 : pages.findIndex((page) => page.id === (id === 'ai' ? 'homework' : id))
  function moveMarker() {
    const button = buttons[current]
    if (!button) return
    marker.style.width = button.offsetWidth + 'px'
    marker.style.height = button.offsetHeight + 'px'
    marker.style.transform = 'translate(' + button.offsetLeft + 'px,' + button.offsetTop + 'px)'
  }
  function select(index) {
    if (current === index) return
    const old = current
    current = index
    for (const [i, button] of buttons.entries()) {
      button.tabIndex = i === index ? 0 : -1
      if (i === index) button.setAttribute('aria-current', 'location')
      else button.removeAttribute('aria-current')
    }
    moveMarker()
    meter.querySelector('b').textContent = String(index + 1).padStart(2, '0')
    meter.style.setProperty('--arc', String(100 - (100 * (index + 1)) / stops.length))

    transition?.cancel()
    const animate = old >= 0 && !reduced.matches
    for (const [i, stop] of stops.entries()) {
      stop.inert = i !== index
      stop.classList.toggle('is-current', i === index)
      stop.classList.toggle('is-outgoing', animate && i === old)
    }
    pages[index].dispatchEvent(new Event('scene-enter'))
    if (animate) {
      const direction = index > old ? 1 : -1
      const opts = { duration: 485, easing: 'cubic-bezier(.22,.74,.2,1)' }
      transition = stops[index].animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 340,
        easing: 'ease-out',
      })
      transition.onfinish = () => {
        stops[old].classList.remove('is-outgoing')
        transition = null
      }
      const art = (page) => page.querySelector('.flow-intro')
      art(pages[old]).animate(
        [{ transform: 'none' }, { transform: 'translateY(' + -direction * 46 + 'px) scale(.96)' }],
        { duration: 350, easing: 'ease-in' },
      )
      art(pages[index]).animate(
        [{ transform: 'translateY(' + direction * 60 + 'px) scale(.97)' }, { transform: 'none' }],
        opts,
      )
    }
  }

  // Follow links from outside the gallery, but leave the viewport alone on tab clicks.
  function open(id, { push = true, navigate = true } = {}) {
    const i = locate(id)
    if (i < 0) return
    const hash = '#fennec-' + id
    if (push && location.hash !== hash) history.pushState(null, '', hash)
    select(i)
    if (navigate) {
      block.scrollIntoView({
        block: 'start',
        behavior: push && !reduced.matches ? 'smooth' : 'instant',
      })
      pages[i].focus({ preventScroll: true })
    }
  }
  function direct() {
    const id = location.hash.replace(/^#(?:fennec-)?/, '')
    open(id, { push: false })
  }
  const total = buttons.length
  buttons.forEach((button, i) => {
    button.addEventListener('click', () => open(button.dataset.feature, { navigate: false }))
    button.addEventListener('keydown', (event) => {
      const next = {
        ArrowLeft: (i + total - 1) % total,
        ArrowRight: (i + 1) % total,
        Home: 0,
        End: total - 1,
      }[event.key]
      if (next === undefined) return
      event.preventDefault()
      buttons[next].focus({ preventScroll: true })
      buttons[next].click()
    })
  })
  const observer = new ResizeObserver(moveMarker)
  for (const el of [dock, ...buttons]) observer.observe(el)
  addEventListener('redraw', moveMarker)
  select(0)
  block.classList.add('is-ready')
  onSectionChange(direct)
  onPageReady(direct)
  return { open, has: (id) => locate(id) >= 0 }
})()
