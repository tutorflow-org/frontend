import { useState, useEffect } from 'react'
export function useSaved<T>(name: string, initial: T, restore?: (saved: T) => T) {
  const key = 'fenloop:local:2:' + name
  const [value, setValue] = useState<T>(() => {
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
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      window.dispatchEvent(new Event('demo-storage'))
    }
  }, [key, value])
  return [value, setValue] as const
}
