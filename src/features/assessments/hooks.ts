import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSearchParams, useBlocker, useBeforeUnload } from 'react-router'
import { Failure } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'

export function useBank() {
  const { api, profile } = useWorkspace()
  const [params, change] = useSearchParams()
  const student = profile.role === 'student'
  function go(fields: Record<string, string | undefined> = {}, replace = false) {
    const next = new URLSearchParams()
    for (const name of ['student', 'lesson']) {
      const value = params.get(name)
      if (!student && value) next.set(name, value)
    }
    for (const [name, value] of Object.entries(fields)) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    void change(next, { replace })
  }
  return {
    tests: api.assessments,
    student,
    key: ['workspace', 'assessments', profile.id],
    params,
    go,
  }
}
export function useTestCommand() {
  const { profile } = useWorkspace()
  const cache = useQueryClient()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const retry = useRef<{ signature: string; key: string } | undefined>(undefined)
  const busy = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  async function run<T>(
    identity: unknown,
    send: (key: string) => Promise<T>,
  ): Promise<T | undefined> {
    if (busy.current) return
    const signature = JSON.stringify([profile.id, identity])
    if (retry.current?.signature !== signature)
      retry.current = { signature, key: crypto.randomUUID() }
    busy.current = true
    setPending(true)
    setError('')
    try {
      const data = await send(retry.current.key)
      retry.current = undefined
      await Promise.all(
        ['assessments', 'progress', 'notifications', 'materials'].map((area) =>
          cache.invalidateQueries({ queryKey: ['workspace', area, profile.id] }),
        ),
      )
      if (mounted.current) return data
    } catch (error) {
      if (error instanceof Failure && error.status >= 400 && error.status < 500) {
        retry.current = undefined
        if (error.status === 409)
          void cache.invalidateQueries({ queryKey: ['workspace', 'assessments', profile.id] })
      }
      if (mounted.current)
        setError(
          error instanceof Failure
            ? error.message
            : 'Не удалось получить ответ. Проверьте соединение и повторите действие.',
        )
    } finally {
      busy.current = false
      if (mounted.current) setPending(false)
    }
  }
  return { run, error, pending, setError }
}
export function useDeparture(dirty: boolean) {
  const leaving = useRef(false)
  const blocker = useBlocker(() => dirty && !leaving.current)
  useBeforeUnload((e) => {
    if (dirty && !leaving.current) e.preventDefault()
  })
  return {
    blocker,
    allow: () => {
      leaving.current = true
    },
  }
}
