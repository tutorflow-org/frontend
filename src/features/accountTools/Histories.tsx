import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Confirm, Notice } from '../../ui/primitives'
import { LoadError, Moment, useWrite } from './common'
import { resultLabel, isUuid } from './model'

function History({
  row,
  selected,
  erased,
}: {
  row: Models['HistoryView']
  selected: boolean
  erased: () => void
}) {
  const { api, profile, open, students } = useWorkspace()
  const ref = useRef<HTMLDetailsElement>(null)
  const [confirm, ask] = useState(false)
  const write = useWrite()
  const student = profile.role === 'tutor' && row.student_id
  const name = student && students.find((s) => s.id === student)?.name
  useEffect(() => {
    if (selected && ref.current) {
      ref.current.open = true
      ref.current.scrollIntoView({ block: 'nearest' })
    }
  }, [selected])
  return (
    <details className="at-history" ref={ref} data-ui="closed-history" data-entity={row.id}>
      <summary>
        {name || (student ? 'Ученик' : 'Репетитор')}, связь закрыта <Moment value={row.closed_at} />
      </summary>
      <div className="at-section">
        {student && (
          <button type="button" className="link" onClick={() => open('student', { id: student })}>
            Карточка ученика
          </button>
        )}
        {row.lessons.length > 0 && (
          <details>
            <summary>Проведённые занятия ({row.lessons.length})</summary>
            <ul>
              {row.lessons.map((date, index) => (
                <li key={index}>
                  <Moment value={date} />
                </li>
              ))}
            </ul>
          </details>
        )}
        {row.results.length > 0 && (
          <details>
            <summary>Результаты работ ({row.results.length})</summary>
            <ul>
              {row.results.map((result, index) => (
                <li key={index}>
                  {result.submitted_at && (
                    <>
                      <Moment value={result.submitted_at} /> —{' '}
                    </>
                  )}
                  {resultLabel(result)}
                </li>
              ))}
            </ul>
          </details>
        )}
        {!!row.files.length && <p>Вложений в истории — {row.files.length}</p>}
        {!row.results.length && !row.lessons.length && !row.files.length && (
          <p>У этой связи нет сохранённых занятий и результатов.</p>
        )}
        <button
          className="link danger"
          type="button"
          disabled={write.pending}
          onClick={() => ask(true)}
        >
          Удалить историю
        </button>
        <Notice error={write.error} />
      </div>
      {confirm && (
        <Confirm
          title="Удалить историю связи?"
          body="Сохранённые в этой истории даты и результаты станут недоступны. Восстановить запись не получится."
          ok="Удалить историю"
          onNo={() => ask(false)}
          onYes={() => {
            ask(false)
            write.submit(row.id, (key) => api.accountTools.eraseHistory(row.id, key), erased)
          }}
        />
      )}
    </details>
  )
}

const size = 20
export function Histories() {
  const { api, profile, notify } = useWorkspace()
  const [params, change] = useSearchParams()
  const target = params.get('history')
  const [visible, show] = useState(!!target)
  const cache = useQueryClient()
  const queryKey = ['workspace', 'history', profile.id]
  const history = useInfiniteQuery({
    queryKey,
    enabled: visible,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => api.accountTools.histories(pageParam, size, signal),
    getNextPageParam: (last, pages) => (last.length === size ? pages.length * size : undefined),
    gcTime: 0,
  })
  const rows = history.data?.pages.flat() ?? []
  const missing = !!target && !rows.some((row) => row.id === target)
  const { hasNextPage, fetchNextPage, isFetching, isError } = history
  useEffect(() => {
    if (visible && missing && target && isUuid(target) && hasNextPage && !isFetching && !isError)
      void fetchNextPage()
  }, [visible, missing, target, hasNextPage, fetchNextPage, isFetching, isError])
  function erased(id: string) {
    if (target === id) {
      const next = new URLSearchParams(params)
      next.delete('history')
      change(next, { replace: true })
    }
    void cache.invalidateQueries({ queryKey })
    void cache.invalidateQueries({ queryKey: ['workspace', 'notifications', profile.id] })
    notify('История удалена')
  }
  return (
    <section className="at-section">
      <button className="btn" type="button" aria-expanded={visible} onClick={() => show(!visible)}>
        История закрытых связей
      </button>
      {visible && (
        <>
          {history.error && (
            <LoadError error={history.error} retry={() => void history.refetch()} />
          )}
          {isFetching && <span role="status">Загружаем историю…</span>}
          {!isFetching && !isError && !hasNextPage && missing && <p>Эта история уже недоступна.</p>}
          {!isFetching && !isError && !rows.length && !target && <p>Закрытых связей пока нет.</p>}
          {rows.map((row) => (
            <History
              key={row.id}
              row={row}
              selected={row.id === target}
              erased={() => erased(row.id)}
            />
          ))}
          {hasNextPage && (
            <button
              className="link"
              type="button"
              disabled={isFetching}
              onClick={() => void fetchNextPage()}
            >
              Показать ещё
            </button>
          )}
        </>
      )}
    </section>
  )
}
