import { onPageReady } from './ready.js'
const section = document.querySelector('#signup')
const $ = (selector) => section.querySelector(selector)
const tour = document.querySelector('#demo')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const form = $('.join-form')
const teacher = $('#teacher-alias'),
  student = $('#student-alias')
const subject = $('#join-subject'),
  time = $('#join-time')
const price = $('.join-price')
const profile = $('.pass-name')
const steps = Array.from(section.querySelectorAll('.join-steps li'))
const check = '<svg aria-hidden="true"><use href="#tick"/></svg>'
const labels = [
  ['teacher', 'Создайте', 'кабинет', 'Продолжить'],
  ['student', 'Первый', 'ученик', 'Создать кабинет'],
  ['ready', 'Кабинет', 'готов!', 'Открыть кабинет'],
]
let stage = 0
function fillBadge() {
  const alias = stage === 0 ? teacher : student
  const name = alias.value.trim() || (stage ? 'Лев' : 'Саша')
  profile.textContent = name
  profile.style.fontSize = ''
  if (profile.scrollWidth > profile.clientWidth) {
    profile.style.fontSize =
      Math.max(4.5, (9.85 * profile.clientWidth) / profile.scrollWidth) + 'cqw'
  }
  $('.pass-subject').textContent = subject.value
  $('.pass-role').textContent = stage === 0 ? 'Репетитор' : 'Ученик'
}
function display(next) {
  const [part, title, emphasis, cta] = labels[next]
  const flip = (next === 0) !== (stage === 0)
  stage = next
  section.dataset.step = part
  $('#signup-title > span').textContent = title
  $('#signup-title em span').textContent = emphasis
  steps.forEach((step, i) => {
    step.classList.toggle('finished', stage > i)
    step.querySelector('b').innerHTML = stage > i ? check : String(i + 1)
    if (i === stage) step.setAttribute('aria-current', 'step')
    else step.removeAttribute('aria-current')
  })
  for (const group of form.querySelectorAll('[data-part]')) {
    group.hidden = part !== group.dataset.part
    group.querySelectorAll('input,select').forEach((field) => (field.disabled = group.hidden))
  }
  $('.join-result').hidden = stage !== 2
  $('.join-back').hidden = stage === 0
  $('.join-back').textContent = stage === 2 ? 'Изменить' : 'Назад'
  $('.join-next').textContent = cta
  $('.join-shortcut').style.visibility = stage === 0 ? 'visible' : 'hidden'
  $('.join-note span').textContent =
    stage === 2
      ? 'Данные доступны до перезагрузки страницы.'
      : 'Это демо. Используйте вымышленные имена.'
  fillBadge()
  if (!reduce.matches) {
    const easing = 'cubic-bezier(.16,1,.3,1)'
    form.animate(
      [
        { opacity: 0.18, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 420, easing },
    )
    if (flip) {
      const pass = $('.pass-spin')
      pass.getAnimations().forEach((a) => a.cancel())
      pass.animate(
        [
          {
            opacity: 0.38,
            transform: 'perspective(1000px) rotateY(' + (stage ? -84 : 84) + 'deg)',
          },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 695, easing },
      )
    }
    if (stage === 2) section.dispatchEvent(new Event('unlock'))
  }
  const focus = stage === 0 ? teacher : stage === 1 ? student : $('.join-next')
  focus.focus({ preventScroll: true })
  const bounds = section.getBoundingClientRect()
  if (bounds.height <= innerHeight + 1 && Math.abs(bounds.top) > 1) {
    section.scrollIntoView({ block: 'start', behavior: 'instant' })
  } else if (
    focus.getBoundingClientRect().bottom > innerHeight ||
    focus.getBoundingClientRect().top < 0
  ) {
    focus.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }
}
for (const field of [teacher, student]) {
  field.oninput = () => {
    field.setCustomValidity('')
    fillBadge()
  }
}
subject.onchange = fillBadge
$('.join-back').onclick = () => display(stage - 1)
form.onsubmit = (event) => {
  event.preventDefault()
  if (stage === 2) {
    tour.dispatchEvent(new Event('visit-my-lesson'))
    return
  }
  const field = stage === 0 ? teacher : student
  if (!field.value.trim()) {
    field.setCustomValidity('Введите имя или псевдоним.')
    field.reportValidity()
    return
  }
  field.value = field.value.trim()
  if (stage === 1) {
    // A new lesson changes the height of the section above the form.
    const currentTop = section.getBoundingClientRect().top
    $('.join-summary b').textContent = student.value
    $('.join-summary small').textContent = subject.value + ' · Сегодня в ' + time.value
    tour.dispatchEvent(
      new CustomEvent('personalize-lesson', {
        detail: {
          teacher: teacher.value,
          name: student.value,
          time: time.value,
          subject: subject.value,
        },
      }),
    )
    window.scrollBy({ top: section.getBoundingClientRect().top - currentTop, behavior: 'instant' })
  }
  display(stage + 1)
}
function jump(smooth) {
  section.focus({ preventScroll: true })
  section.scrollIntoView({
    block: 'start',
    behavior: smooth && !reduce.matches ? 'smooth' : 'instant',
  })
}
function visit() {
  const hash = '#' + document.documentElement.dataset.view + '-signup'
  if (location.hash !== hash) history.pushState(null, '', hash)
  jump(true)
}
section.addEventListener('visit-signup', visit)
document.querySelector('#pricing').addEventListener('choose-plan', (event) => {
  price.textContent = event.detail
  price.hidden = false
  visit()
})
function direct() {
  if (location.hash.endsWith('-signup') || location.hash === '#signup') jump(false)
}
onPageReady(direct)
addEventListener('hashchange', direct)
new ResizeObserver(fillBadge).observe($('.pass-print'))
const observer = new IntersectionObserver(
  ([entry]) => {
    if (!entry.isIntersecting) return
    section.classList.add('present')
    observer.disconnect()
  },
  { rootMargin: '0px 0px -12% 0px' },
)
observer.observe(section)
fillBadge()
