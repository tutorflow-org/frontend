// This file is injected by the local preview server only, before the React entry runs.
;(() => {
  const role = location.pathname.split('/')[1]
  const student = () => sessionStorage.getItem('mock-pupil') || 'student'
  let account =
    role === 'student'
      ? student()
      : ['register', 'login', 'invite'].includes(role)
        ? 'guest'
        : 'tutor'
  const nativeFetch = window.fetch.bind(window)
  const isLanding = location.pathname === '/' || location.pathname === '/index.html'
  const demoKey = 'mock-example'
  let example = sessionStorage.getItem(demoKey)
  const setExample = (value) => {
    if (value) sessionStorage.setItem(demoKey, value)
    else sessionStorage.removeItem(demoKey)
    example = value
  }
  window.fetch = async (input, init) => {
    const req = new Request(input, init)
    const url = new URL(req.url)
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return nativeFetch(req)
    req.headers.set('X-Preview-Account', account)
    const path = url.pathname
    if (
      example &&
      ((example === 'answer' && path.includes('/answers/')) ||
        (example === 'payment' && path.endsWith('/payment')) ||
        (example === 'deadline' && /\/homework\/[^/]+\/(submit|draft)$/.test(path)))
    ) {
      req.headers.set('X-Preview-Example', example)
      setExample(null)
      updateTip()
    }
    if (example === 'failure' && path.endsWith('/progress')) {
      setExample(null)
      updateTip()
      return Response.json({ detail: 'Пробный сбой загрузки.' }, { status: 503 })
    }
    const result = await nativeFetch(req)
    if (result.ok && (path === '/api/sessions' || path === '/api/registrations/confirm')) {
      account = (await result.clone().json()).account_id
    } else if (result.ok && path === '/api/me/profile') {
      const profile = await result.clone().json()
      if (profile.role === 'student') sessionStorage.setItem('mock-pupil', profile.id)
      refreshRole(profile.role)
    }
    return result
  }

  if (isLanding) {
    document.addEventListener(
      'click',
      (e) => {
        const target = e.target.closest('[data-demo],[data-open="tour"]')
        if (target) {
          e.stopImmediatePropagation()
          e.preventDefault()
          location.assign(
            target.dataset.demo?.startsWith('/student/') ? '/student/home' : '/tutor/home',
          )
        }
      },
      true,
    )
    return
  }
  const host = document.createElement('div')
  host.id = 'mock-tools'
  document.body.append(host)
  const ui = host.attachShadow({ mode: 'open' })
  ui.innerHTML = `
    <style>
      :host{display:block;color-scheme:light;position:relative;font:500 14px/1.35 -apple-system,system-ui,sans-serif;letter-spacing:-.01em;color:#51463b;background:#fffcf6;border-bottom:1px solid #e8dfd3}
      *{box-sizing:border-box}
      a,button{display:inline-flex;align-items:center;font:inherit;color:inherit;text-decoration:none;background:none;border:0;cursor:pointer;padding:7px 12px;border-radius:10px;justify-content:center;gap:7px}
      a:hover,button:hover{background:#ffead8;color:#963205}
      a:focus-visible,button:focus-visible{outline:2px solid #db5107;outline-offset:1px}
      [aria-current=page]{box-shadow:0 1px 3px #5023001a;background:#fff;color:#aa3507;font-weight:650}
      nav{margin:auto;padding:7px clamp(14px,2.4vw,36px);display:flex;align-items:center;gap:14px;max-width:1850px}
      .roles{background:#f1ece4;padding:3px;display:flex;border-radius:12px}
      .roles a{padding:5px 14px}
      .tag{font-weight:680;letter-spacing:.01em;color:#c44c13}
      .menu{margin-left:auto;border:1px solid #e1d8cc;flex:none}
      .pick{min-width:0}#chosen{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      svg{flex:none}
      [hidden]{display:none}
      [popover]{position:fixed;inset:58px 15px auto auto;margin:0;width:min(356px,calc(100vw - 30px));overflow:auto;max-height:calc(100dvh - 78px);border:1px solid #e4d8c8;border-radius:18px;padding:12px;background:#fffefa;box-shadow:0 14px 60px #44332128;color:#39312c;font:inherit}
      [popover] :is(button,a){justify-content:start;text-align:left;width:100%;padding:10px 12px;font-size:15px}
      [popover] small{display:block;color:#716356;font-size:14px;font-weight:450;margin:6px 12px 10px}
      h3{margin:8px 12px;font-size:16px}hr{border:none;border-top:1px solid #eee6df}
      .reset{color:#ac330c}
      .tip{padding:10px 20px;background:#fff0d6;color:#633f25;text-align:center}
      .tip button{padding:2px 6px;text-decoration:underline}
      @media(max-width:740px){nav{gap:6px;padding:7px 10px}.tag,.extra,.desktop{display:none}.roles a{padding:6px 10px}button{padding:7px 9px}.pick{margin-left:auto}#chosen{max-width:24vw}.menu{margin-left:0}}
      @media(max-width:380px){.pick{display:none}.menu{margin-left:auto}}
      @media print{:host{display:none}}
    </style>
    <nav aria-label="Демонстрация">
      <span class="tag">Демо</span>
      <div class="roles"><a href="/tutor/home" id="tutor">Репетитор</a><a href="/student/home" id="student">Ученик</a></div>
      <button class="pick" aria-label="Выбрать ученика" popovertarget="people"><span id="chosen">Ученик</span><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 6l5 5 5-5"/></svg></button>
      <button class="menu" popovertarget="options" aria-label="Меню демо"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M1 4h3m4 0h7M1 12h7m4 0h3"/><circle cx="6" cy="4" r="2"/><circle cx="10" cy="12" r="2"/></svg><span class="desktop">Меню демо</span></button>
    </nav>
    <div class="tip" hidden><span></span> <button>Отключить</button></div>
    <div popover id="people"><h3>Открыть кабинет ученика</h3><div id="list"></div></div>
    <div popover id="options">
      <h3>Деморежим</h3><small>Данные общие для обеих ролей. Вводите только вымышленные данные. Письма не отправляются.</small>
      <button popovertarget="people" id="openPeople">Выбрать ученика</button>
      <a href="/tutor/admin">Администрирование</a>
      <a href="/">Лендинг</a>
      <a href="/login">Вход и регистрация</a>
      <small>tutor@example.test<br>student@example.test<br>Любой тестовый пароль, код 123456</small>
      <hr><h3>Проверить изменения</h3>
      <button id="answer">Два ответа в разных вкладках</button>
      <button id="deadline">Смена срока при сдаче работы</button>
      <button id="report">Сбой при создании отчёта</button>
      <button id="payment">Изменение даты оплаты</button>
      <small>Задания в каталоге учебные, без загрузки из ФИПИ.</small>
      <hr><button class="reset">Сбросить демоданные</button>
    </div>`
  const $ = (s) => ui.querySelector(s)
  function refreshRole(value) {
    if (isLanding) return
    for (const key of ['tutor', 'student']) {
      if (key === value) $('#' + key).setAttribute('aria-current', 'page')
      else $('#' + key).removeAttribute('aria-current')
    }
    if (
      ['login', 'register', 'invite'].includes(role) &&
      value !== 'student' &&
      value !== 'tutor'
    ) {
      $('.tip').hidden = false
      $('.tip span').textContent =
        'Только вымышленные данные. Для входа используйте tutor@example.test или student@example.test, любой тестовый пароль и код 123456.'
      $('.tip button').hidden = true
    } else updateTip()
  }
  function updateTip() {
    const text = {
      answer:
        'Начните тест и сохраните первый ответ. Демо покажет другой вариант из второй вкладки.',
      deadline: 'Напишите решение и отправьте его. В этот момент репетитор изменит срок.',
      report:
        'Создайте отчёт и напишите комментарий. Через секунду появится ошибка обновления. Нажмите «Повторить загрузку».',
      payment:
        'Нажмите на дату оплаты, измените её и сохраните. Демо покажет, что другая дата уже сохранена во второй вкладке.',
    }
    $('.tip').hidden = !example
    $('.tip span').textContent = text[example] || ''
    $('.tip button').hidden = false
  }
  $('.tip button').onclick = () => {
    setExample(null)
    updateTip()
  }
  const choices = () => nativeFetch('/__demo/choices').then((r) => r.json())
  async function load() {
    const { students } = await choices()
    const active = students.find((s) => s.key === student()) ?? students[0]
    $('#chosen').textContent = active?.name ?? 'Выбрать'
    $('#list').replaceChildren()
    for (const pupil of students) {
      const b = document.createElement('button')
      b.textContent = pupil.name
      if (pupil === active) b.setAttribute('aria-current', 'page')
      b.onclick = () => {
        setExample(null)
        sessionStorage.setItem('mock-pupil', pupil.key)
        location.assign('/student/home')
      }
      $('#list').append(b)
    }
  }
  $('#people').addEventListener('beforetoggle', (e) => {
    if (e.newState !== 'open') return
    const box = $('.pick').getBoundingClientRect()
    $('#people').style.left = Math.max(15, Math.min(box.left, innerWidth - 371)) + 'px'
    void load()
  })
  for (const a of ui.querySelectorAll('a')) a.onclick = () => setExample(null)
  $('.reset').onclick = async () => {
    if (!confirm('Сбросить изменения во всех демоаккаунтах и вернуть исходные примеры?')) return
    await nativeFetch('/__demo/reset', { method: 'POST', headers: { 'X-Preview-Reset': 'yes' } })
    sessionStorage.removeItem('mock-pupil')
    setExample(null)
    location.assign('/tutor/home')
  }
  for (const key of ['answer', 'deadline', 'report', 'payment'])
    $('#' + key).onclick = async () => {
      const { students, test, homework, payment } = await choices()
      if (
        (key === 'answer' && !test) ||
        (key === 'deadline' && !homework) ||
        (key === 'payment' && !payment) ||
        !students.length
      ) {
        alert('Этот пример уже пройден. Сбросьте демоданные, чтобы повторить его.')
        return
      }
      sessionStorage.setItem('mock-pupil', students[0].key)
      setExample(key)
      const paths = {
        answer: '/student/tests?issue=' + test,
        deadline: '/student/work?panel=homework&id=' + homework,
        payment: '/tutor/finance?panel=lesson&id=' + payment,
        report: '/tutor/progress',
      }
      location.assign(paths[key])
    }
  if (example === 'report') {
    document.addEventListener('input', (e) => {
      if (!e.target.matches('[data-ui="report-editor"] textarea') || example !== 'report') return
      setExample('waiting')
      setTimeout(() => {
        if (!document.querySelector('[data-ui="report-editor"]')) return setExample(null)
        setExample('failure')
        window.dispatchEvent(new Event('visibilitychange'))
      }, 1200)
    })
  }
  refreshRole(role)
  void load()
})()
