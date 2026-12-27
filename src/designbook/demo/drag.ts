import { useEffect, useRef, useState } from 'react'
import type { Lesson } from '../../api/client'
import { hourHeight, minutesAt } from '../../shared/calendar'
import { localStart, minutes } from '../../shared/time'
import type { CalendarDrag } from '../../features/schedule/TimeGrid'

type Target = NonNullable<CalendarDrag['target']>

export function snappedMinute(origin: number, displacement: number) {
  // A horizontal move keeps even a non-standard start such as 09:10.
  if (Math.abs(displacement) < 6) return origin
  return Math.max(
    0,
    Math.min(1425, Math.round((origin + (displacement * 60) / hourHeight) / 15) * 15),
  )
}

export function useCalendarDrag(
  zone: string,
  busy: boolean,
  propose: (lesson: Lesson, time: string) => void,
  notify: (message: string) => void,
): CalendarDrag {
  const [target, preview] = useState<Target>()
  const cleanup = useRef<() => void>(undefined)
  useEffect(() => () => cleanup.current?.(), [])
  const start: CalendarDrag['start'] = (event, lesson) => {
    if (!event.isPrimary || event.button !== 0 || busy) return
    const button = event.currentTarget
    const parent = button.closest<HTMLElement>('.time-scroll')
    if (!parent) return
    const grid = parent
    cleanup.current?.()
    const { pointerId, clientX, clientY, pointerType } = event
    const touch = pointerType === 'touch'
    const handle = (event.target as Element).closest('.v-grip')
    const original = minutesAt(lesson.starts_at, zone)
    const startScroll = grid.scrollTop
    const columns = [...grid.querySelectorAll<HTMLElement>('.week-col')]
    const heading = grid.querySelector('.week-heading')?.clientHeight ?? 0
    const controller = new AbortController()
    const { signal } = controller
    let x = clientX,
      y = clientY,
      dragging = false,
      active: Target | undefined
    let frame = 0
    const hold = touch ? window.setTimeout(activate, 300) : undefined

    function bounds() {
      const area = grid.getBoundingClientRect()
      const top = area.top + heading
      return {
        top,
        bottom: area.bottom,
        left: area.left,
        right: area.right,
        inside: x >= area.left && x < area.right && y >= top && y < area.bottom,
      }
    }
    function position() {
      const col =
        bounds().inside &&
        columns.find((el) => {
          const rect = el.getBoundingClientRect()
          return x >= rect.left && x < rect.right
        })
      const date = col ? col.dataset.day : undefined
      const minute = snappedMinute(original, y - clientY + grid.scrollTop - startScroll)
      if (active?.date === date && (!date || active?.minute === minute)) return
      const time =
        String(Math.floor(minute / 60)).padStart(2, '0') +
        ':' +
        String(minute % 60).padStart(2, '0')
      active = date
        ? {
            id: lesson.id,
            date,
            minute,
            duration: minutes(lesson),
            time,
            name: lesson.student_name,
          }
        : undefined
      preview(active)
    }
    function scroll() {
      if (!button.isConnected) return stop()
      const b = bounds()
      if (b.inside && Math.hypot(x - clientX, y - clientY) >= 6) {
        const dx = x > b.right - 28 ? 6 : x < b.left + 28 ? -6 : 0
        const dy = y > b.bottom - 34 ? 6 : y < b.top + 34 ? -6 : 0
        if (dx || dy) {
          grid.scrollBy(dx, dy)
          position()
        }
      }
      frame = requestAnimationFrame(scroll)
    }
    function activate() {
      if (dragging || !button.isConnected) return
      dragging = true
      button.dataset.dragged = 'true'
      grid.dataset.dragging = 'true'
      position()
      frame = requestAnimationFrame(scroll)
    }
    function stop() {
      controller.abort()
      clearTimeout(hold)
      cancelAnimationFrame(frame)
      delete grid.dataset.dragging
      if (button.hasPointerCapture(pointerId)) button.releasePointerCapture(pointerId)
      cleanup.current = undefined
      preview(undefined)
    }
    cleanup.current = stop
    button.setPointerCapture(pointerId)
    window.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerId !== pointerId) return
        x = e.clientX
        y = e.clientY
        if (!dragging && Math.hypot(x - clientX, y - clientY) >= 6) {
          if (touch && !handle) return stop()
          activate()
        }
        if (dragging) position()
      },
      { signal },
    )
    // Keep normal scrolling on touch screens until the long press has activated.
    grid.addEventListener(
      'touchmove',
      (e) => {
        if (dragging && e.cancelable) e.preventDefault()
      },
      { signal, passive: false },
    )
    button.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    window.addEventListener(
      'pointerup',
      (e) => {
        if (e.pointerId !== pointerId) return
        if (dragging) {
          x = e.clientX
          y = e.clientY
          position()
        }
        stop()
        if (!dragging || !active) return
        let starts: string
        try {
          starts = localStart(active.date, active.time, zone)
        } catch {
          notify('Это время недоступно из-за перевода часов. Выберите другое время.')
          return
        }
        if (Date.parse(starts) !== Date.parse(lesson.starts_at)) propose(lesson, starts)
      },
      { signal },
    )
    button.addEventListener('lostpointercapture', stop, { signal })
    window.addEventListener('pointercancel', stop, { signal })
    window.addEventListener('blur', stop, { signal })
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') stop()
      },
      { signal },
    )
  }
  return { start, target, busy }
}
