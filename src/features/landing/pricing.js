import { onPageReady } from './ready.js'
const section = document.querySelector('#pricing')
const panel = document.querySelector('#panel')
const layout = section.querySelector('.price-layout')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const picker = section.querySelector('.price-period')
const terms = Array.from(picker.querySelectorAll('button'))
const plans = [
  {
    key: 'start',
    name: 'Старт',
    price: 1900,
    art: '/fenloop/trio.webp',
    intro: 'Если вы проверяете работы и ведёте учёт оплат отдельно.',
    items: [
      ['До 3 учеников', 'Заведите для каждого карточку с расписанием и заметками.'],
      [
        'Расписание и учёт уроков',
        'Планируйте встречи, переносите их на свободное время и отмечайте проведённые уроки.',
      ],
      [
        'Базовые задания',
        'Составьте домашнюю работу и отправьте её вместе с материалами в кабинет ученика.',
      ],
    ],
  },
  {
    key: 'pro',
    name: 'Про',
    price: 4900,
    art: '/fenloop/endless.webp',
    intro: 'Всё из «Старта» плюс проверка работ и учёт оплат.',
    items: [
      ['Сколько угодно учеников', 'Добавляйте учеников без ограничений и ведите общее расписание.'],
      [
        'Проверка домашних работ',
        'Открывайте ответы учеников и отправляйте комментарии прямо в их кабинеты.',
      ],
      ['Оплаты и финансы', 'Отмечайте полученные оплаты и смотрите историю по каждому ученику.'],
    ],
  },
]
const rub = (amount) => amount.toLocaleString('ru-RU') + ' ₽'
let annual = false

function quote(plan) {
  const monthly = plan.price
  const discounted = Math.round((monthly * 85) / 100)
  return {
    per: rub(annual ? discounted : monthly),
    lower: rub(discounted),
    total: rub(discounted * 12),
    savings: rub((monthly - discounted) * 12),
  }
}
function choose(plan) {
  const { per, total } = quote(plan)
  const detail =
    '«' + plan.name + '» · ' + per + ' в месяц' + (annual ? ' · ' + total + ' за год' : '')
  if (panel.open) panel.close()
  section.dispatchEvent(new CustomEvent('choose-plan', { detail }))
}
function render(animate) {
  picker.classList.toggle('annual', annual)
  terms.forEach((btn) =>
    btn.setAttribute('aria-pressed', String((btn.dataset.term === 'year') === annual)),
  )
  for (const plan of plans) {
    const fare = layout.querySelector('[data-plan="' + plan.key + '"] .fare')
    const { per, lower, total, savings } = quote(plan)
    fare.querySelector('strong').textContent = per
    fare.querySelector('p').innerHTML = annual
      ? total + ' за год <b>Экономия ' + savings + '</b>'
      : '<b>' + lower + '/мес.</b> при оплате за год'
    if (animate && !reduced.matches) {
      fare.getAnimations().forEach((a) => a.cancel())
      fare.animate(
        [
          {
            opacity: 0.25,
            transform:
              'perspective(700px) translateY(' +
              (annual ? '-' : '') +
              '16px) rotateX(' +
              (annual ? '30' : '-30') +
              'deg)',
          },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 480, easing: 'cubic-bezier(.16,1,.3,1)' },
      )
    }
  }
  if (animate) section.dispatchEvent(new Event('launch'))
}
terms.forEach((term, i) => {
  term.onclick = () => {
    if (annual === (i === 1)) return
    annual = i === 1
    render(true)
  }
  term.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    terms[1 - i].focus()
    terms[1 - i].click()
  }
})
function details(plan, card) {
  const { per, lower, total, savings } = quote(plan)
  const pro = plan.key === 'pro'
  const icons = card.querySelectorAll('li svg')
  const content = panel.querySelector('.content')
  panel.dataset.type = 'tariff'
  content.innerHTML =
    '<div class="plan-details ' +
    plan.key +
    '-details">' +
    '<div class="plan-cover"><img src="' +
    plan.art +
    '" alt="">' +
    '<h2 id="panelTitle">Демо тарифа «' +
    plan.name +
    '»</h2><p>' +
    plan.intro +
    '</p></div>' +
    '<ul>' +
    plan.items
      .map(
        ([name, desc], i) =>
          '<li>' +
          icons[i].outerHTML +
          '<div><strong>' +
          name +
          '</strong><p>' +
          desc +
          '</p></div></li>',
      )
      .join('') +
    '</ul>' +
    '<div class="plan-cost"><div><strong>' +
    per +
    '</strong> / мес.</div>' +
    (pro ? '<b>Пример для демо</b>' : '') +
    '<p>' +
    (annual
      ? total + ' за год · экономия ' + savings
      : 'При оплате за год — ' + lower + ' в месяц') +
    '</p></div>' +
    '<button class="dialog-btn confirm-plan" type="button">' +
    (pro ? 'Попробовать «Про»' : 'Выбрать «Старт»') +
    '</button>' +
    '<button class="another-plan" type="button">Сравнить тарифы</button></div>'
  content.querySelector('.confirm-plan').onclick = () => choose(plan)
  content.querySelector('.another-plan').onclick = compare
  panel.showModal()
  panel.scrollTop = 0
}
for (const plan of plans) {
  const card = section.querySelector('[data-plan="' + plan.key + '"]')
  const btn = card.querySelector('.select-plan')
  btn.setAttribute('aria-controls', 'panel')
  btn.setAttribute('aria-haspopup', 'dialog')
  card.onclick = () => {
    btn.focus({ preventScroll: true })
    details(plan, card)
  }
}
function compare() {
  const content = panel.querySelector('.content')
  const icon = (allowed) =>
    allowed
      ? '<span class="included" role="img" aria-label="Включено"><svg aria-hidden="true"><use href="#tick"/></svg></span>'
      : '<span class="excluded" role="img" aria-label="Не включено">—</span>'
  const rows = [
    ['Ученики', 'До 3', 'Без лимита'],
    ['Расписание и учёт уроков', true, true],
    ['Базовые задания', true, true],
    ['Проверка работ', false, true],
    ['Учёт оплат', false, true],
    ['Подписка сейчас', 'Не нужна', 'Не нужна'],
  ]
  const cell = (value) => '<td>' + (typeof value === 'boolean' ? icon(value) : value) + '</td>'
  const header = (plan) =>
    '<th scope="col" class="offer-' +
    plan.key +
    '"><div class="offer">' +
    '<img alt="" src="' +
    plan.art +
    '"><span>' +
    plan.name +
    '</span>' +
    '<div class="offer-price"><strong></strong> <small>/ мес.</small></div></div></th>'
  panel.dataset.type = 'comparison'
  content.innerHTML =
    '<div class="compare-heading"><h2 id="panelTitle">Сравнение <span>тарифов</span></h2></div>' +
    '<table class="plan-table" aria-labelledby="panelTitle"><thead><tr>' +
    '<th scope="col"><button class="differences" type="button" role="switch" aria-checked="false"><i></i>Только отличия</button></th>' +
    plans.map(header).join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        ([name, a, b]) =>
          '<tr' +
          (a === b ? ' class="shared"' : '') +
          '><th scope="row">' +
          name +
          '</th>' +
          cell(a) +
          cell(b) +
          '</tr>',
      )
      .join('') +
    '</tbody><tfoot><tr class="compare-cost"><th scope="row">За 12 месяцев</th><td></td><td></td></tr>' +
    '<tr class="plan-options"><td></td>' +
    plans
      .map(
        (p) =>
          '<td><button class="dialog-btn" type="button" aria-label="Выбрать тариф «' +
          p.name +
          '»">Выбрать <span>«' +
          p.name +
          '»</span><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16M13 5l7 7-7 7"/></svg></button></td>',
      )
      .join('') +
    '</tr></tfoot></table>'
  const tabs = picker.cloneNode(true)
  content.querySelector('.compare-heading').append(tabs)
  const buttons = Array.from(tabs.querySelectorAll('button'))
  const prices = content.querySelectorAll('.offer-price strong')
  const totals = content.querySelectorAll('.compare-cost td')
  const cost = content.querySelector('.compare-cost')
  cost.setAttribute('aria-live', 'polite')
  cost.setAttribute('aria-atomic', 'true')
  function update(animated) {
    tabs.classList.toggle('annual', annual)
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 1) === annual)))
    plans.forEach((plan, i) => {
      const { per, total, savings } = quote(plan)
      prices[i].textContent = per
      totals[i].innerHTML = annual
        ? total + '<small>Экономия ' + savings + '</small>'
        : rub(plan.price * 12)
      if (animated && !reduced.matches) {
        for (const node of [prices[i], totals[i]]) {
          node.getAnimations().forEach((a) => a.cancel())
          node.animate(
            [
              { opacity: 0.15, transform: 'translateY(7px)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 330, easing: 'ease-out' },
          )
        }
      }
    })
  }
  buttons.forEach((button, i) => {
    button.onclick = () => {
      if (annual === (i === 1)) return
      terms[i].click()
      update(true)
    }
    button.onkeydown = (e) => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return
      e.preventDefault()
      buttons[1 - i].focus()
      buttons[1 - i].click()
    }
  })
  update(false)
  const toggle = content.querySelector('.differences')
  toggle.onclick = () => {
    const active = toggle.getAttribute('aria-checked') === 'false'
    if (active) panel.style.setProperty('--compare-height', panel.offsetHeight + 'px')
    toggle.setAttribute('aria-checked', String(active))
    content.querySelectorAll('tr.shared').forEach((row) => (row.hidden = active))
  }
  content
    .querySelectorAll('.plan-options button')
    .forEach((btn, i) => (btn.onclick = () => choose(plans[i])))
  if (!panel.open) panel.showModal()
  else panel.querySelector('.close').focus({ preventScroll: true })
  panel.scrollTop = 0
}
section.querySelector('.compare-plans').onclick = compare
function jump(smooth) {
  section.focus({ preventScroll: true })
  section.scrollIntoView({
    block: 'start',
    behavior: smooth && !reduced.matches ? 'smooth' : 'instant',
  })
}
document.querySelector('[data-open=price]').onclick = () => {
  const hash = '#' + document.documentElement.dataset.view + '-pricing'
  if (location.hash !== hash) history.pushState(null, '', hash)
  jump(true)
}
const compareLink = () => location.hash.endsWith('-compare')
panel.addEventListener('close', () => {
  if (compareLink())
    history.replaceState(null, '', '#' + document.documentElement.dataset.view + '-pricing')
})
function direct() {
  if (compareLink()) {
    if (panel.open && panel.dataset.type === 'comparison') return
    jump(false)
    compare()
    return
  }
  if (panel.open && panel.dataset.type === 'comparison') panel.close()
  if (location.hash.endsWith('-pricing') || location.hash === '#pricing') jump(false)
}
onPageReady(direct)
addEventListener('hashchange', direct)
render(false)
const observer = new IntersectionObserver(
  ([entry]) => {
    if (!entry.isIntersecting) return
    section.classList.add('present')
    observer.disconnect()
  },
  { rootMargin: '0px 0px -12% 0px' },
)
observer.observe(section)
