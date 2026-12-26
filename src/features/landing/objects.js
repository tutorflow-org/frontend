import { tutorFeatures } from './features.js'
import { onPageReady } from './ready.js'
// The collection is opt-in. The three experiments only replace a prop while
// its comparison bar is open. The live lesson and form state stays untouched.

const gallery = document.getElementById('objects')
const review = document.getElementById('object-review')
const showcase = gallery.querySelector('.display-case')
const panel = document.getElementById('panel')
const next = gallery.querySelector('.object-next')
const tryButton = gallery.querySelector('.try-object')
const theme = gallery.querySelector('.object-theme')
const back = review.querySelector('.back-collection')
const before = review.querySelector('.before-art')
const after = review.querySelector('.after-art')
const root = document.documentElement
const hash = (suffix) => '#' + root.dataset.view + '-' + suffix
const collection = [
  {
    name: 'Трио',
    label: 'Тариф «Старт»',
    section: 'pricing',
    target: '.ticket-start',
    description:
      'Три петли для трёх учеников. Фиолетовый узел медленно вращается, а две бусины движутся по своей орбите.',
    model: 'trio',
    image: '/fenloop/trio.webp',
    rotation: '.04 -.14 -.32',
  },
  {
    name: 'Без границ',
    label: 'Тариф «Про»',
    section: 'pricing',
    target: '.ticket-pro',
    description:
      'У лаймовой ленты нет конца. Так и на тарифе «Про» можно добавлять учеников без ограничений.',
    model: 'endless',
    image: '/fenloop/endless.webp',
    rotation: '-.20 .06 .105',
  },
  {
    name: 'Орбита',
    label: 'Расписание',
    section: 'schedule',
    target: '.alarm',
    description:
      'Спутник возвращается в ту же точку на каждом витке. Как занятия, которые повторяются из недели в неделю.',
    model: 'orbit',
    image: '/fenloop/orbit.webp',
    rotation: '-.16 -.09 -.26',
  },
  {
    name: 'Связь',
    label: 'Домашняя работа',
    section: 'homework',
    target: '.hw-clip',
    description:
      'Два звена двигаются вместе. Репетитор отправляет задание, ученик возвращает ответ.',
    model: 'bond',
    image: '/fenloop/bond.webp',
    rotation: '-.07 -.22 .42',
  },
  {
    name: 'Пульс',
    label: 'ИИ-помощник',
    section: 'ai',
    target: '.ai-wand',
    description:
      'Волна пробегает по цветным капсулам. Когда помощник собирает задание, импульс становится сильнее.',
    model: 'pulse',
    image: '/fenloop/pulse.webp',
    rotation: '-.08 -.35 .07',
  },
]
let current = 0
for (const [i, entry] of collection.entries()) {
  const prop = document.createElement('div')
  prop.className = 'prop ' + entry.model
  prop.dataset.model = entry.model
  prop.dataset.rotation = entry.rotation
  prop.dataset.phase = 'zero'
  prop.hidden = true
  showcase.append(prop)
  entry.prop = prop
  entry.original = document.querySelector(entry.target)
  if (entry.section !== 'pricing') {
    const alt = prop.cloneNode(false)
    alt.classList.add(entry.target.slice(1))
    alt.setAttribute('aria-hidden', 'true')
    entry.original.after(alt)
    entry.alt = alt
  }
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'thumbnail'
  button.title = entry.name
  button.setAttribute('aria-label', entry.name + ', ' + entry.label)
  const img = new Image()
  img.alt = ''
  img.src = entry.image
  button.append(img)
  button.onclick = () => select(i)
  next.before(button)
  entry.button = button
}
function select(index) {
  current = (index + collection.length) % collection.length
  const item = collection[current]
  for (const entry of collection) {
    entry.prop.hidden = entry !== item
    entry.button.setAttribute('aria-pressed', String(entry === item))
  }
  gallery.querySelector('.object-destination').textContent = item.label
  gallery.querySelector('.object-text h3').textContent = item.name
  gallery.querySelector('.object-text p').textContent = item.description
  tryButton.querySelector('span').textContent = item.alt
    ? 'Примерить на сайте'
    : 'Смотреть в тарифах'
  gallery.dispatchEvent(new Event('align-art'))
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const el of [showcase, gallery.querySelector('.object-text')]) {
      el.getAnimations().forEach((a) => a.cancel())
      el.animate(
        [
          {
            opacity: 0.2,
            transform: el === showcase ? 'translateY(12px) scale(.92)' : 'translateY(9px)',
          },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 380, easing: 'cubic-bezier(.16,1,.3,1)' },
      )
    }
  }
}
function swap(useNew) {
  const item = collection[current]
  if (!item.alt) return
  item.original.hidden = useNew
  item.alt.hidden = !useNew
  after.setAttribute('aria-pressed', String(useNew))
  before.setAttribute('aria-pressed', String(!useNew))
  item.original.closest('section').dispatchEvent(new Event('align-art'))
}
function finish() {
  if (review.hidden) return
  review.hidden = true
  swap(false)
  if (collection[current].alt) window.dispatchEvent(new Event('redraw'))
}
function direct() {
  finish()
  if (!location.hash.endsWith('-objects')) {
    if (gallery.open) gallery.close()
    return
  }
  if (panel.open) panel.close()
  if (!gallery.open) gallery.showModal()
  theme.setAttribute('aria-pressed', String(root.dataset.view === 'lemur'))
  window.dispatchEvent(new Event('show-objects'))
  select(current)
}
function open() {
  history.pushState(null, '', hash('objects'))
  direct()
}
function close() {
  gallery.close()
  history.replaceState(null, '', '#' + root.dataset.view)
}
tryButton.onclick = () => {
  const item = collection[current]
  gallery.close()
  history.pushState(null, '', hash(item.section))
  review.hidden = false
  before.hidden = after.hidden = !item.alt
  if (item.alt) {
    document.querySelector('.flow-choices').before(review)
    swap(true)
    tutorFeatures.open(item.section, { push: false, smooth: false })
  } else {
    document.body.append(review)
    const target = matchMedia('(max-width:800px)').matches
      ? item.original
      : document.getElementById('pricing')
    target.scrollIntoView({
      block: item.original === target ? 'center' : 'start',
      behavior: 'instant',
    })
  }
  back.focus({ preventScroll: true })
}
theme.onclick = () => {
  history.replaceState(
    null,
    '',
    root.dataset.view === 'lemur' ? '#fennec-objects' : '#lemur-objects',
  )
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}
gallery.querySelector('.object-prev').onclick = () => select(current - 1)
next.onclick = () => select(current + 1)
gallery.querySelector('.exit-collection').onclick = close
gallery.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    select(current + (e.key === 'ArrowRight' ? 1 : -1))
    collection[current].button.focus({ preventScroll: true })
  }
})
gallery.addEventListener('cancel', (e) => {
  e.preventDefault()
  close()
})
gallery.addEventListener('click', (e) => {
  if (e.target !== gallery) return
  const r = gallery.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    close()
})
before.onclick = () => swap(false)
after.onclick = () => swap(true)
back.onclick = () => {
  history.replaceState(null, '', hash('objects'))
  direct()
}
review.querySelector('.end-review').onclick = finish
panel.addEventListener('click', (e) => {
  if (e.target.closest('.view-collection')) open()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !panel.open && !gallery.open) finish()
})
document.getElementById('pricing').addEventListener('choose-plan', finish)
addEventListener('hashchange', direct)
onPageReady(direct)
