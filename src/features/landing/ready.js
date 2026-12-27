// The landing module may finish loading after the window load event.
export function onPageReady(callback) {
  if (document.readyState === 'complete') {
    requestAnimationFrame(() => document.fonts.ready.then(callback))
  } else {
    window.addEventListener('load', callback, { once: true })
  }
}

// Closing the demo restores the viewport at the opener. The URL can still
// refer to a section the visitor scrolled away from before opening it.
export function onSectionChange(callback) {
  window.addEventListener('hashchange', ({ oldURL }) => {
    const hash = new URL(oldURL).hash
    if (hash !== '#fennec-demo' && hash !== '#demo') callback()
  })
}
