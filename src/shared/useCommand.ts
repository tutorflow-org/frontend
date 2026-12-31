import { useLayoutEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Failure, type Lesson, type Write } from '../api/client'
import { useWorkspace } from './workspace'

function asFailure(e: unknown) {
  return e instanceof Failure
    ? e
    : new Failure(
        0,
        'offline',
        'Не удалось получить ответ. Проверьте соединение и повторите действие.',
      )
}

export function useCommand() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Failure>()
  const key = useRef<string | null>(null)
  const busy = useRef(false)
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  async function run<T>(
    send: (id: string) => Promise<T>,
    after: (result: T, receivedAt: number) => void,
    limited?: (seconds: number, receivedAt: number) => void,
  ) {
    if (busy.current) return
    busy.current = true
    setError(undefined)
    setPending(true)
    try {
      key.current ??= crypto.randomUUID()
      const result = await send(key.current)
      key.current = null
      if (mounted.current) after(result, Date.now())
    } catch (e) {
      if (e instanceof Failure && e.status < 500) key.current = null
      if (mounted.current) {
        const failure = asFailure(e)
        if (failure.status === 429 && failure.retryAfter) limited?.(failure.retryAfter, Date.now())
        setError(failure)
      }
    } finally {
      busy.current = false
      if (mounted.current) setPending(false)
    }
  }
  return { pending, error, run, clear: () => setError(undefined) }
}

type Submission = {
  key: string
  signature: string
  write: Write
}
function matches(receipt: { action: string; result_id: string }, write: Write) {
  const replacedOccurrence =
    write.action === 'updateLesson' &&
    'scope' in write.payload &&
    write.payload.scope === 'following'
  return (
    receipt.action === write.action &&
    (replacedOccurrence || !write.target || receipt.result_id === write.target)
  )
}

export function useSave() {
  const { api, profile } = useWorkspace()
  const cache = useQueryClient()
  const command = useCommand()
  const [separate, setSeparate] = useState(false)
  const unresolved = useRef<Submission | null>(null)
  async function refreshPaymentDate(
    lessonId: string,
    dates: NonNullable<Write['paymentDate']>,
    conflict: boolean,
  ) {
    // У оплаты и занятия разные версии. Для дальнейших действий нужна версия всего занятия.
    const key = ['workspace', 'lesson', profile.id, lessonId]
    await cache.cancelQueries({ queryKey: key, exact: true })
    const fresh = await cache
      .fetchQuery({
        queryKey: key,
        queryFn: ({ signal }) => api.lesson(lessonId, signal),
        staleTime: 0,
        retry: false,
      })
      .catch(() => undefined)
    // В другой вкладке занятие могло перейти в другой период или снова попасть в долги.
    const reloadLists = conflict || !fresh?.paid_on
    if (!reloadLists) {
      cache.setQueriesData<Lesson[]>(
        {
          queryKey: ['workspace', 'lessons', profile.id],
          predicate: ({ state }) =>
            state.fetchStatus === 'idle' &&
            Array.isArray(state.data) &&
            state.data.some((row) => row.id === lessonId),
        },
        (rows) => rows?.map((row) => (row.id === lessonId ? fresh : row)),
      )
    }

    // После 409 введённая дата не применена. Другая вкладка могла снять оплату или перенести её в третий месяц.
    const months = new Set([dates.from.slice(0, 7), fresh?.paid_on?.slice(0, 7)])
    if (!conflict) months.add(dates.to.slice(0, 7))
    return cache.invalidateQueries({
      predicate: ({ queryKey: [root, area, id, scope], state }) => {
        if (root !== 'workspace' || id !== profile.id) return false
        if (area === 'lessons') return reloadLists || state.fetchStatus !== 'idle'
        if (area === 'due') return !fresh?.paid_on
        if (area !== 'paid' || typeof scope !== 'string') return false
        return scope === 'summary' || (conflict && !fresh) || months.has(scope.slice(0, 7))
      },
    })
  }
  function refresh(write: Write, conflict = false) {
    if (write.paymentDate && write.target)
      return refreshPaymentDate(write.target, write.paymentDate, conflict)
    const calendar = [
      'lessons',
      'lesson',
      'paid',
      'due',
      'notifications',
      'materials',
      'homework',
      'assessments',
      'progress',
    ]
    if (write.area)
      return Promise.all(
        [write.area, 'notifications', 'progress'].map((area) =>
          cache.invalidateQueries({ queryKey: ['workspace', area, profile.id] }),
        ),
      )
    const removed =
      write.action === 'changeStudentStatus' &&
      'action' in write.payload &&
      write.payload.action === 'delete'
    const areas =
      write.action === 'createStudent' || removed
        ? ['students']
        : ['updateStudent', 'changeStudentStatus'].includes(write.action)
          ? ['students', 'student', ...calendar]
          : calendar
    if (removed) {
      cache.removeQueries({
        queryKey: ['workspace', 'student', profile.id, write.target],
        exact: true,
      })
    }
    return cache.invalidateQueries({
      predicate: ({ queryKey: [root, area, id] }) =>
        root === 'workspace' &&
        id === profile.id &&
        (areas.includes(String(area)) || area === 'progress'),
    })
  }
  async function previousSaved(old: Submission): Promise<never> {
    unresolved.current = null
    await refresh(old.write)
    setSeparate(!old.write.target)
    throw new Failure(
      409,
      'previous_saved',
      old.write.area === 'homework'
        ? 'Предыдущее действие с заданием сохранено. Проверьте обновлённую работу перед следующей отправкой.'
        : old.write.action === 'sendMaterials'
          ? 'Предыдущий комплект уже отправлен. Подтвердите повторно, если хотите отправить изменённый набор.'
          : old.write.target
            ? 'Сохранён предыдущий вариант. Проверьте изменения и подтвердите их ещё раз.'
            : 'Первая карточка уже создана. Новые данные остались в форме. Добавляйте их отдельно, только если нужна ещё одна карточка.',
    )
  }
  async function rejected(write: Write, failure: Failure): Promise<never> {
    unresolved.current = null
    if (
      failure.status === 409 &&
      (write.area === 'homework' ||
        failure.code === 'payment_changed' ||
        failure.code === 'free_lesson')
    )
      await refresh(write, true)
    throw failure
  }
  function retryOriginal() {
    const old = unresolved.current
    if (!old) return
    void command.run(
      async () => {
        try {
          await old.write.send(old.key)
        } catch (e) {
          if (e instanceof Failure && e.status >= 400 && e.status < 500)
            return rejected(old.write, e)
          throw e
        }
        return previousSaved(old)
      },
      () => {},
    )
  }
  async function send(write: Write) {
    const signature = JSON.stringify([profile.id, write.action, write.target, write.payload])
    const old = unresolved.current
    if (old && old.signature !== signature) {
      const receipt = await api.receipt(old.key).catch((e: unknown) => {
        if (e instanceof Failure && e.status === 404)
          throw new Failure(
            409,
            'awaiting_receipt',
            'Результат первой отправки ещё неизвестен. Проверьте ещё раз или повторите отправку прежних данных.',
          )
        throw e
      })
      if (!matches(receipt, old.write))
        throw new Failure(409, 'command_conflict', 'Проверьте результат предыдущего действия.')
      await previousSaved(old)
    }
    const current = unresolved.current ?? { signature, key: crypto.randomUUID(), write }
    unresolved.current = current
    let result: { id: string }
    try {
      result = await current.write.send(current.key)
    } catch (e) {
      if (e instanceof Failure && e.status < 500) return rejected(current.write, e)
      const receipt = await api.receipt(current.key).catch(() => undefined)
      if (!receipt || !matches(receipt, current.write)) throw asFailure(e)
      result = { id: receipt.result_id }
    }
    unresolved.current = null
    await refresh(current.write)
    return result
  }
  return {
    ...command,
    separate,
    retryOriginal: command.error?.code === 'awaiting_receipt' ? retryOriginal : undefined,
    run: (write: Write, after: (result: { id: string }) => void) =>
      command.run(() => send(write), after),
  }
}
