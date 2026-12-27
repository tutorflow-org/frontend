// The landing module may finish loading after the window load event.
export function onPageReady(callback) {
  if (document.readyState === 'complete') {
    requestAnimationFrame(() => document.fonts.ready.then(callback))
  } else {
    window.addEventListener('load', callback, { once: true })
  }
}
