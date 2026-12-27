import { useState, useEffect, useCallback, type SetStateAction } from 'react'
import { showcase } from './store'
import { useLive } from '../../learning/context'
export function useSaved<T>(name: string, initial: T, restore?: (saved: T) => T) {
  const live = useLive()
  const write = live?.write
  const remote = useCallback((action: SetStateAction<T>) => write?.(name, action), [write, name])
  const key = 'fenloop:local:2:' + name
  const [value, setValue] = useState<T>(() => {
    if (live || showcase) return initial
    try {
      const stored = localStorage.getItem(key)
      if (stored !== null) {
        const saved: T = JSON.parse(stored)
        return restore ? restore(saved) : saved
      }
    } catch {
      /* storage can be disabled */
    }
    return initial
  })
  useEffect(() => {
    if (write || showcase) return
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      window.dispatchEvent(new Event('demo-storage'))
    }
  }, [key, value, write])
  if (live && live.read(name) !== undefined) return [live.read(name) as T, remote] as const
  return [value, setValue] as const
}
