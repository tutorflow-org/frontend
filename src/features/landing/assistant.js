import { tutorFeatures } from './features.js'
const section = document.querySelector('#ai')
const $ = (selector) => section.querySelector(selector)
const homework = document.querySelector('.homework')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const topic = $('#ai-topic'),
  grade = $('#ai-grade')
const notify = (name, detail) => homework.dispatchEvent(new CustomEvent(name, { detail }))

// Local demo. Keep the example's solution separate from the pupil's hint.
function percentages(level, n) {
  const percent = [10, 20, 50, 25][n % 4]
  const books = [160, 240, 120, 200, 320, 400]
  const total = books[n % books.length]
  if (level === 5)
    return [
      'Найди ' + percent + '% от числа ' + total + '.',
      (total * percent) / 100,
      4,
      'Сначала найдём 1% числа, затем умножим на ' +
        percent +
        '. Получится ' +
        total +
        ' ÷ 100 × ' +
        percent +
        ' = ' +
        (total * percent) / 100 +
        '.',
    ]
  if (level === 6) {
    const pct = [25, 20, 15, 40, 30, 35][n % 6],
      result = (total * pct) / 100
    const questions = [
      'В книге ' +
        total +
        ' страниц. Вика прочитала ' +
        pct +
        '% книги. Сколько страниц она прочитала?',
      'В коллекции ' +
        total +
        ' марок. На ' +
        pct +
        '% из них есть птицы. На скольких марках есть птицы?',
      'В кружках занимаются ' +
        total +
        ' ребят. Из них ' +
        pct +
        '% выбрали шахматы. Сколько ребят играют в шахматы?',
    ]
    return [
      questions[n % 3],
      result,
      10,
      pct === 25
        ? '25% — это четверть. Делим ' + total + ' на 4 и получаем ' + result + ' страниц.'
        : 'Умножаем общее количество на долю и делим на 100. Получаем ' +
          total +
          ' × ' +
          pct +
          ' ÷ 100 = ' +
          result +
          '.',
    ]
  }
  if (level === 7) {
    const count = (total * percent) / 100
    const unit =
      count % 100 >= 11 && count % 100 <= 14
        ? 'учеников'
        : count % 10 === 1
          ? 'ученик'
          : count % 10 >= 2 && count % 10 <= 4
            ? 'ученика'
            : 'учеников'
    return [
      'В хоре ' +
        count +
        ' ' +
        unit +
        '. Это ' +
        percent +
        '% всех учеников школы. Сколько учеников в школе?',
      total,
      40,
      'Разделим известную часть на её долю. Получаем ' +
        count +
        ' × 100 ÷ ' +
        percent +
        ' = ' +
        total +
        '.',
    ]
  }
  const price = 500 + 100 * (n % 8)
  return [
    'Рюкзак стоил ' +
      price +
      ' ₽. Сначала его цена выросла на 20%, затем снизилась на 10%. Сколько рублей он стоит теперь?',
    (price * 108) / 100,
    (price * 2) / 100,
    'Второй процент считаем от новой цены. ' +
      price +
      ' × 1,2 × 0,9 = ' +
      (price * 108) / 100 +
      ' ₽.',
  ]
}
function equations(level, n) {
  const x = 3 + (n % 9),
    a = 2 + (n % 4),
    b = 5 + (n % 7),
    c = a * x + b
  if (level === 5)
    return [
      'Реши уравнение и найди x.\n' + a + 'x + ' + b + ' = ' + c,
      x,
      1,
      'Вычтем ' + b + ' из обеих частей, затем разделим на ' + a + '. Получаем x = ' + x + '.',
    ]
  if (level === 6)
    return [
      'Какое значение x подходит для уравнения ' + a + '(x + ' + b + ') = ' + a * (x + b) + '?',
      x,
      2,
      'Разделим обе части на ' +
        a +
        '. Получим x + ' +
        b +
        ' = ' +
        (x + b) +
        ', откуда x = ' +
        x +
        '.',
    ]
  if (level === 7)
    return [
      'Найди корень уравнения.\n' + (a + 1) + 'x + ' + b + ' = x + ' + c,
      x,
      2,
      'Вычтем x и ' +
        b +
        ' из обеих частей. Получим ' +
        a +
        'x = ' +
        a * x +
        ', значит x = ' +
        x +
        '.',
    ]
  return [
    'Какой из корней уравнения x² − ' + (x + 2) + 'x + ' + 2 * x + ' = 0 больше?',
    x,
    1,
    'Разложим на множители. (x − 2)(x − ' +
      x +
      ') = 0. Из двух корней, 2 и ' +
      x +
      ', больший равен ' +
      x +
      '.',
  ]
}
function mathTask(generator, level, n) {
  const [q, result, step, explanation] = generator(level, n)
  const key = (n + 1) % 3
  return { q, explanation, key, answers: [0, 1, 2].map((i) => String(result + step * (i - key))) }
}
const sentences = [
  [
    [
      'I ___ to the park yesterday.',
      'went',
      'go',
      'goes',
      'Yesterday указывает на прошедшее время. У go это went.',
    ],
    [
      'We ___ football last Sunday.',
      'played',
      'play',
      'playing',
      'Last Sunday указывает на прошлое. К play добавляем окончание -ed.',
    ],
    [
      'Tom ___ a new book yesterday.',
      'bought',
      'buys',
      'buy',
      'Buy — неправильный глагол. Его вторая форма — bought.',
    ],
  ],
  [
    [
      'Did she ___ the film yesterday?',
      'see',
      'saw',
      'seen',
      'В вопросе с did нужен глагол в начальной форме без to.',
    ],
    [
      'They didn’t ___ breakfast this morning.',
      'have',
      'had',
      'has',
      'После didn’t используется начальная форма глагола без to.',
    ],
    [
      'Where ___ Max go last weekend?',
      'did',
      'does',
      'was',
      'Для вопроса о прошлом с глаголом go ставим did перед подлежащим.',
    ],
  ],
  [
    [
      'When the bell rang, we ___ the room.',
      'left',
      'leave',
      'leaves',
      'Два завершённых действия в прошлом. Вторая форма leave — left.',
    ],
    [
      'My brothers ___ at home last night.',
      'were',
      'was',
      'are',
      'Во множественном числе в Past Simple глагол be принимает форму were.',
    ],
    [
      'The bus ___ ten minutes ago.',
      'arrived',
      'arrives',
      'arrive',
      'Ago указывает на завершённое действие в прошлом. К arrive добавляем -d.',
    ],
  ],
  [
    [
      'Who ___ this story in 2010?',
      'wrote',
      'writes',
      'written',
      'В вопросе к подлежащему сохраняем вторую форму глагола write — wrote.',
    ],
    [
      'How long ___ the concert last yesterday?',
      'did',
      'was',
      'does',
      'Last здесь глагол со значением «длиться». Вопрос в Past Simple образуется с did.',
    ],
    [
      'I didn’t know where he ___ in 2018.',
      'lived',
      'lives',
      'living',
      'Для завершённого периода в прошлом нужна форма lived. Порядок слов в косвенном вопросе прямой.',
    ],
  ],
]
const stresses = [
  ['ворОна', 'машИна', 'магазИн'],
  ['красИвее', 'бумАга', 'договОр'],
  ['облегчИть', 'каталОг', 'включИла'],
  ['баловАть', 'намЕрение', 'жалюзИ'],
]
function languageTask(level, n, russian) {
  const i = level - 5,
    key = (n + 1) % 3
  let q, answers, explanation
  if (russian) {
    const word = stresses[i][n % 3]
    const raw = word.toLowerCase(),
      vowels = [...raw].map((c, k) => ('аеёиоуыэюя'.includes(c) ? k : -1)).filter((k) => k >= 0)
    const pos = word.search(/[А-ЯЁ]/)
    const variants = vowels
      .filter((k) => k !== pos)
      .map((k) => raw.slice(0, k) + raw[k].toUpperCase() + raw.slice(k + 1))
    q = 'Как правильно поставить ударение в слове «' + raw + '»?'
    answers = [word, variants[0], variants[1]]
    explanation =
      'В слове «' +
      word +
      '» ударение падает на ' +
      (vowels.indexOf(pos) + 1) +
      '-й слог, на гласную «' +
      raw[pos] +
      '».'
  } else {
    const [phrase, correct, a, b, rule] = sentences[i][n % 3]
    q = 'Выбери пропущенное слово.\n' + phrase
    answers = [correct, a, b]
    explanation = rule
  }
  const correct = answers.shift()
  answers.splice(key, 0, correct)
  return { q, answers, key, explanation }
}
const options = [
  {
    label: 'Проценты',
    subject: 'Математика',
    person: 0,
    make: (l, n) => mathTask(percentages, l, n),
    note: 'Один процент — одна сотая целого. Чтобы найти часть по проценту, умножь целое на число процентов и раздели на сто. При изменении цены следи за тем, какое число принято за целое.',
  },
  {
    label: 'Уравнения',
    subject: 'Математика',
    person: 3,
    make: (l, n) => mathTask(equations, l, n),
    note: 'Одинаковые операции с обеими частями уравнения сохраняют равенство. Проверь найденные корни подстановкой в исходное уравнение.',
  },
  {
    label: 'Past Simple',
    subject: 'Английский язык',
    person: 1,
    make: (l, n) => languageTask(l, n, false),
    note: 'Для прошедшего времени в утверждении используй вторую форму глагола. В вопросах и отрицаниях после did или didn’t нужен глагол в начальной форме без to.',
  },
  {
    label: 'Ударения',
    subject: 'Русский язык',
    person: 2,
    make: (l, n) => languageTask(l, n, true),
    note: 'Варианты различаются ударением. Ударная гласная выделена заглавной буквой. Произнеси слово вслух и вспомни его словарное произношение.',
  },
]
options.forEach((item, i) => topic.add(new Option(item.label, i)))
let current,
  version = 0
const drafts = new Map()
const draftKey = () => topic.value + '-' + grade.value
function newDraft() {
  const source = options[+topic.value]
  const name = source.label + ' · ' + grade.value + ' класс'
  current = {
    subject: source.subject,
    topic: name,
    person: source.person,
    note: source.note,
    file: 'Памятка. ' + source.label,
    ...source.make(+grade.value, version),
  }
  write()
}
function write() {
  drafts.set(draftKey(), { version, current })
  $('.ai-subject').textContent = current.subject
  $('.ai-question').textContent = current.q
  $('.ai-solution p').textContent = current.explanation
  $('.ai-answers').replaceChildren(
    ...current.answers.map((answer, i) => {
      const choice = document.createElement('span')
      choice.setAttribute('role', 'listitem')
      choice.textContent = answer
      if (i === current.key) {
        choice.className = 'is-key'
        choice.insertAdjacentHTML(
          'beforeend',
          '<svg aria-label="Верный ответ" role="img"><use href="#tick"/></svg>',
        )
      }
      return choice
    }),
  )
}
function cast() {
  if (reduced.matches) return
  section.dispatchEvent(new Event('cast'))
  section.classList.remove('casting')
  void section.offsetHeight
  section.classList.add('casting')
  const sparks = $('.ai-spells')
  sparks.replaceChildren()
  for (let i = 0; i < 13; i++) {
    const piece = document.createElement('i')
    piece.style.background = ['#ffc14b', '#fffdf0', '#cbfc39', '#b57afa'][i % 4]
    sparks.append(piece)
    const angle = (Math.PI * 2 * i) / 13,
      r = 3.5 + (i % 4) * 1.65
    piece
      .animate(
        [
          { opacity: 0, transform: 'scale(0)' },
          { opacity: 1, offset: 0.21 },
          {
            opacity: 0,
            transform:
              'translate(' +
              Math.cos(angle) * r +
              'em,' +
              Math.sin(angle) * r +
              'em) rotate(140deg) scale(.8)',
          },
        ],
        { duration: 725, delay: 260 + i * 10, easing: 'ease-out' },
      )
      .finished.then(() => piece.remove())
  }
}
function generate(again) {
  const previous = drafts.get(draftKey())
  if (!again && previous) {
    current = previous.current
    version = previous.version
    write()
  } else {
    version = again ? version + 1 : 0
    newDraft()
  }
  cast()
}
grade.onchange = topic.onchange = () => generate(false)
$('.ai-generate').onclick = () => generate(true)
$('.ai-explain').onclick = () => notify('assistant-info')
$('.ai-edit').onclick = () =>
  notify('edit-draft', {
    item: current,
    save: (updated) => {
      current = updated
    },
    refresh: write,
  })
$('.ai-to-work').onclick = () => notify('use-draft', current)
homework.addEventListener('visit-assistant', () => tutorFeatures.open('ai'))
newDraft()
const observer = new IntersectionObserver(
  (entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      section.classList.add('present')
      cast()
      observer.disconnect()
    }
  },
  { rootMargin: '0px 0px -15% 0px' },
)
observer.observe(section)
