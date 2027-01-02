import { useRef } from 'react'
import { Failure } from '../../api/client'
import { useCommand } from '../../shared/useCommand'
import { dateOf, clock, pretty } from '../../shared/time'
import { useWorkspace } from '../../shared/workspace'
import { requestKey } from './model'

// Сетевой повтор той же команды использует прежний ключ. Исправленный текст — новая команда.
export function useWrite() {
  const command = useCommand()
  const last = useRef<ReturnType<typeof requestKey> | null>(null)
  function submit<T>(payload: unknown, send: (key: string) => Promise<T>, done: (data: T) => void) {
    void command.run(async () => {
      last.current = requestKey(last.current, payload)
      try {
        const result = await send(last.current.key)
        last.current = null
        return result
      } catch (error) {
        if (error instanceof Failure && error.status < 500) last.current = null
        throw error
      }
    }, done)
  }
  return { ...command, submit }
}

export function Moment({ value }: { value: string }) {
  const { zone } = useWorkspace()
  return (
    <time dateTime={value}>
      {pretty(dateOf(value, zone), { day: 'numeric', month: 'short', year: 'numeric' })},{' '}
      {clock(value, zone)}
    </time>
  )
}

export function LoadError({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div role="alert" className="at-load">
      {error instanceof Failure ? error.message : 'Не удалось получить данные.'}
      <button className="link" type="button" onClick={retry}>
        Повторить
      </button>
    </div>
  )
}
