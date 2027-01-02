import { useCallback, useRef } from 'react'

export function usePickerPosition<Anchor extends HTMLElement = HTMLDivElement>(
  align: 'start' | 'end',
) {
  const anchor = useRef<Anchor>(null)
  const popup = useRef<HTMLDivElement | null>(null)
  const bind = useCallback(
    (panel: HTMLDivElement | null) => {
      if (!panel) return
      popup.current = panel
      const position = () => {
        if (!anchor.current) return
        const rect = anchor.current.getBoundingClientRect()
        const w = panel.offsetWidth,
          h = panel.offsetHeight
        const below = rect.bottom + 7
        const top =
          below + h <= window.innerHeight - 10
            ? below
            : rect.top > h + 16
              ? rect.top - h - 7
              : (window.innerHeight - h) / 2
        panel.style.top = Math.max(8, top) + 'px'
        const beside =
          align === 'start' &&
          below + h > window.innerHeight - 10 &&
          rect.top <= h + 16 &&
          rect.left > w + 20
        panel.style.left =
          (beside
            ? rect.left - w - 10
            : Math.max(
                8,
                Math.min(align === 'end' ? rect.right - w : rect.left, window.innerWidth - w - 10),
              )) + 'px'
      }
      position()
      const observer = new ResizeObserver(position)
      observer.observe(panel)
      window.addEventListener('resize', position)
      return () => {
        popup.current = null
        observer.disconnect()
        window.removeEventListener('resize', position)
      }
    },
    [align],
  )
  return { anchor, popup, bind }
}
