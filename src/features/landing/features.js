import { onPageReady, onSectionChange } from './ready.js'
// The stops have real document positions. The browser owns scrolling and history.
export const tutorFeatures = (() => {
  const block = document.getElementById('features')
  const stops = [...block.querySelectorAll('.flow-stop')]
  const pages = stops.map((stop) => stop.querySelector('section'))
  const buttons = [...block.querySelectorAll('[data-feature]')]
  const marker = block.querySelector('.flow-marker')
  const meter = block.querySelector('.flow-progress')
  const dock = block.querySelector('.flow-bar')
  const staged = matchMedia(
    '(min-width: 951px) and (min-height: 690px) and (min-aspect-ratio: 11/10) and (prefers-reduced-motion: no-preference)',
  )
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let current = -1,
    rects = [],
    frame = 0,
    outgoing = -1,
    transition,
    previousMode
  let movingTo = -1,
    release
  const locate = (id) =>
    id === 'features' ? 0 : pages.findIndex((page) => page.id === (id === 'ai' ? 'homework' : id))
  function moveMarker() {
    const button = buttons[current]
    if (!button) return
    marker.style.width = button.offsetWidth + 'px'
    marker.style.height = button.offsetHeight + 'px'
    marker.style.transform = 'translate(' + button.offsetLeft + 'px,' + button.offsetTop + 'px)'
  }
  function select(index, animate) {
    const old = current
    current = index
    for (const [i, button] of buttons.entries()) {
      button.tabIndex = i === index ? 0 : -1
      if (i === index) button.setAttribute('aria-current', 'location')
      else button.removeAttribute('aria-current')
    }
    moveMarker()
    pages[index].dispatchEvent(new Event('scene-enter'))
    meter.querySelector('b').textContent = String(index + 1).padStart(2, '0')
    // Visibility is changed for the whole page during the crossfade.
    if (transition) transition.cancel()
    outgoing = -1
    if (animate && staged.matches && old !== index && old !== -1) {
      outgoing = old
      const direction = index > old ? 1 : -1
      const opts = { duration: 485, easing: 'cubic-bezier(.22,.74,.2,1)' }
      transition = stops[index].animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 340,
        easing: 'ease-out',
      })
      transition.onfinish = () => {
        outgoing = -1
        transition = null
        update()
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
    for (const [i, stop] of stops.entries()) {
      stop.inert = staged.matches && i !== index
      stop.classList.toggle('is-current', i === index)
    }
  }
  function measure() {
    const origin = block.getBoundingClientRect().top
    rects = stops.map((stop) => {
      const box = stop.getBoundingClientRect()
      return { start: box.top - origin, height: box.height }
    })
    update(true)
    moveMarker()
  }
  function update(layout = false) {
    if (!rects.length) return
    const y = -block.getBoundingClientRect().top
    const h = innerHeight
    const last = stops.length - 1
    const fixed = staged.matches
    const modeChanged = fixed !== previousMode
    previousMode = fixed
    const starts = rects.map((r) => r.start)
    // Only the middle of the overlap changes the scene. Taller content can be
    // scrolled all the way to its bottom before moving to the next stop.
    const stride = fixed ? h * 0.37 : h * 0.39
    let index = 0
    while (index < last && y >= starts[index + 1] - stride) index++
    if (movingTo >= 0) index = movingTo
    if (modeChanged || current !== index) select(index, !layout && !modeChanged)
    for (let i = 0; i < stops.length; i++) {
      const shown = !fixed || i === index || i === outgoing
      const page = pages[i],
        stop = stops[i]
      stop.classList.toggle('is-outgoing', i === outgoing)
      if (!fixed || !shown) {
        if (page.style.translate) page.style.removeProperty('translate')
        continue
      }
      const top = starts[i] - y
      const bottom = h - rects[i].height
      const shift = top > 0 && i !== 0 ? -top : top < bottom && i !== last ? bottom - top : 0
      const value = shift ? '0px ' + shift.toFixed(2) + 'px' : ''
      if (page.style.translate !== value) page.style.translate = value
    }
    const progress = Math.max(0, Math.min(1, y / starts[last]))
    meter.style.setProperty('--arc', String((1 - progress) * (100 - 100 / stops.length)))
  }
  const queue = () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        update()
      })
  }
  const reset = () => {
    movingTo = -1
    clearTimeout(release)
    queue()
  }
  function open(id, { push = true, smooth = true, focus = true } = {}) {
    const i = locate(id)
    if (i < 0) return
    const hash = '#fennec-' + id
    if (push && location.hash !== hash) history.pushState(null, '', hash)
    const here = block.getBoundingClientRect()
    const inStage = here.top < 3 && here.bottom >= innerHeight - 2
    const instant = !smooth || reduced.matches || (staged.matches && inStage)
    reset()
    if (!instant) {
      movingTo = i
      release = setTimeout(reset, 1400)
    }
    // The target stays stationary even when its contents are gliding into view.
    const target = id === 'features' ? block : stops[i]
    target.scrollIntoView({ block: 'start', behavior: instant ? 'instant' : 'smooth' })
    update()
    if (focus) pages[i].focus({ preventScroll: true })
  }
  function direct() {
    const id = location.hash.replace(/^#(?:fennec-)?/, '')
    if (locate(id) >= 0) open(id, { push: false, smooth: false })
  }
  const total = buttons.length
  buttons.forEach((button, i) => {
    button.addEventListener('click', () => open(button.dataset.feature, { focus: false }))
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
  for (const type of ['scrollend', 'wheel', 'touchstart', 'pointerdown', 'keydown']) {
    addEventListener(
      type,
      () => {
        if (movingTo >= 0) reset()
      },
      { passive: true },
    )
  }
  addEventListener('scroll', queue, { passive: true })
  addEventListener('resize', measure)
  addEventListener('redraw', measure)
  onSectionChange(direct)
  onPageReady(() => {
    measure()
    direct()
  })
  staged.addEventListener('change', measure)
  const observer = new ResizeObserver(measure)
  ;[...stops, dock, ...buttons].forEach((el) => observer.observe(el))
  block.classList.add('is-ready')
  measure()
  return { open, has: (id) => locate(id) >= 0 }
})()
