// Ссылки на карточки, созданные на прежней главной, должны по-прежнему открывать кабинет.
const url = new URL(window.location.href)
if (url.pathname === '/' && url.searchParams.has('panel')) {
  url.pathname = '/cabinet'
  history.replaceState(history.state, '', url)
}

if (url.pathname === '/' || url.pathname === '/index.html') {
  // Демо не запрашивает профиль и не зависит от готовности API.
  void import('./features/landing')
} else if (/^\/shop(?:\/|$)/.test(url.pathname) || /^\/checkout\/?$/.test(url.pathname)) {
  void import('./features/shop/mount')
} else {
  void import('./main')
}
