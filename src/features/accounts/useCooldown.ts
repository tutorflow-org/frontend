import { useEffect, useState } from 'react'

export function useCooldown(step: string) {
  const [deadlines, setDeadline] = useState<Record<string, number>>({})
  const [now, tick] = useState(() => Date.now())
  const remaining = (action: string) =>
    Math.max(0, Math.ceil(((deadlines[action] ?? 0) - now) / 1000))
  const pause = remaining(step)
  const wait = Math.max(remaining('resend'), remaining('start'))
  const codeSeconds = step === 'verify' ? remaining('code') : 0
  const counting = !!(pause || wait || codeSeconds)
  function limit(action: string) {
    return (seconds: number, receivedAt: number) => {
      tick(receivedAt)
      setDeadline((old) => ({ ...old, [action]: receivedAt + seconds * 1000 }))
    }
  }
  useEffect(() => {
    if (!counting) return
    const id = setInterval(() => tick(Date.now()), 500)
    const update = () => tick(Date.now())
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', update)
    }
  }, [counting])
  return { limit, pause, wait, tick, codeSeconds }
}
