import { DeadlineField } from '../../ui/DeadlineField'
import { useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { DataState } from '../../ui/fenloop/DataState'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Action } from '../../ui/fenloop/Controls'
import { deadline, dueInput, moment } from '../homework/summary'
import { Back, Feedback, PromptExit } from './Shared'
import { useBank, useDeparture, useTestCommand } from './hooks'
import type { Entry, Issue } from './model'

function Limits({
  entry,
  issue,
  onSave,
  cancel,
  disabled,
}: {
  entry?: Entry
  issue?: Issue
  onSave: (body: Omit<Models['TestLimits'], 'revision'>) => Promise<void>
  cancel: () => void
  disabled: boolean
}) {
  const { zone } = useWorkspace()
  const [limit, setLimit] = useState(String(issue?.limit ?? 1))
  const [duration, setDuration] = useState(String(issue?.duration ?? entry?.duration ?? ''))
  const [due, setDue] = useState(dueInput(issue?.due_at ?? null, zone))
  const [error, warn] = useState('')
  return (
    <form
      className="at-stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (disabled) return
        let due_at
        try {
          due_at = deadline(due, zone, issue?.due_at ?? null)
        } catch {
          warn('Проверьте дату и время сдачи.')
          return
        }
        if (due_at && Date.parse(due_at) <= Date.now()) {
          warn('Укажите будущий срок или снимите ограничение.')
          return
        }
        warn('')
        await onSave({ limit: Number(limit), duration: duration ? Number(duration) : null, due_at })
      }}
    >
      <div className="at-filters">
        <label>
          Число попыток
          <input
            required
            type="number"
            min={issue?.limit ?? 1}
            max={100}
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
        <label>
          Минут на попытку
          <input
            type="number"
            min={1}
            max={525600}
            placeholder="Без таймера"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </label>
      </div>
      <DeadlineField value={due} onChange={setDue} disabled={disabled} />
      {entry?.duration && !duration && (
        <small>По шаблону даётся {entry.duration} мин. на попытку.</small>
      )}
      {issue && (
        <small>
          Число попыток можно только увеличить. Таймер меняется для новых попыток, общий срок — для
          всех.
        </small>
      )}
      <Feedback error={error} />
      <div className="at-row">
        <Action type="submit" disabled={disabled}>
          {issue ? 'Сохранить ограничения' : 'Выдать тест'}
        </Action>
        <Action variant="plain" onClick={cancel}>
          Отмена
        </Action>
      </div>
    </form>
  )
}

export function Adjust({ issue, close }: { issue: Issue; close: () => void }) {
  const { tests } = useBank()
  const { notify } = useWorkspace()
  const task = useTestCommand()
  const [revision] = useState(issue.revision)
  const [dirty, setDirty] = useState(false)
  const guard = useDeparture(dirty)
  return (
    <section className="at-stack" onChange={() => setDirty(true)}>
      <PromptExit blocker={guard.blocker} />
      <h3>Ограничения теста</h3>
      <Limits
        issue={issue}
        disabled={task.pending}
        cancel={close}
        onSave={async (values) => {
          const body = { ...values, revision }
          if (
            await task.run(['limits', issue.id, body], (key) => tests.limits(issue.id, body, key))
          ) {
            notify('Ограничения изменены')
            close()
          }
        }}
      />
      <Feedback error={task.error} />
    </section>
  )
}

export function Assign({ entry }: { entry: Entry }) {
  const { params, go, tests } = useBank()
  const { students, api, profile, zone, notify } = useWorkspace()
  const task = useTestCommand()
  const [original] = useState(entry)
  const [selection, select] = useState(() =>
    students.filter((s) => s.id === params.get('student')).map((s) => s.id),
  )
  const [search, find] = useState('')
  const [lesson, setLesson] = useState(params.get('lesson') || '')
  const [dirty, setDirty] = useState(false)
  const guard = useDeparture(dirty)
  const connections = useQueries({
    queries: selection.map((id) => ({
      queryKey: ['workspace', 'connection', profile.id, id],
      queryFn: ({ signal }: { signal: AbortSignal }) => api.connection(id, signal),
      staleTime: 0,
      gcTime: 0,
    })),
  })
  const recipients = connections.flatMap((c, i) =>
    !c.isError && c.data?.state === 'connected' && c.data.id
      ? [{ student_id: selection[i]!, connection_id: c.data.id }]
      : [],
  )
  const recipient = selection.length === 1 ? recipients[0] : undefined
  const linked = useQuery({
    queryKey: ['workspace', 'lessons', profile.id, 'assignable', recipient],
    enabled: !!recipient,
    staleTime: 0,
    queryFn: ({ signal }) =>
      api.lessons(signal, { scope: 'assignable', student_id: recipient!.student_id }),
  })
  const options = (linked.data ?? []).filter(
    (row) =>
      !!recipient &&
      row.student_id === recipient.student_id &&
      row.assignment_connection_id === recipient.connection_id,
  )
  const back = () => go({ entry: entry.id })
  const unavailable = !!lesson && !options.some((l) => l.id === lesson)
  function toggle(id: string) {
    select(selection.includes(id) ? selection.filter((s) => s !== id) : [...selection, id])
    setLesson('')
    setDirty(true)
  }
  return (
    <>
      <PromptExit blocker={guard.blocker} />
      <Back onClick={back}>К тесту</Back>
      <section className="card at-panel" onChange={() => setDirty(true)}>
        <h2>Выдать тест «{original.title || 'Без названия'}»</h2>
        <label>
          Ученики
          <input
            type="search"
            value={search}
            placeholder="Найти по имени"
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <div className="at-pick" role="group" aria-label="Получатели">
          {students
            .filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))
            .map((s) => (
              <label key={s.id} className="at-check">
                <input
                  type="checkbox"
                  checked={selection.includes(s.id)}
                  disabled={task.pending || (!selection.includes(s.id) && selection.length >= 100)}
                  onChange={() => toggle(s.id)}
                />
                {s.name}
              </label>
            ))}
        </div>
        {!students.length && <p>Для выдачи понадобится подключённый ученик.</p>}
        <p>
          Получателей — {recipients.length} из {selection.length} выбранных. За один раз можно
          выбрать до 100 учеников.
        </p>
        {selection.map((id, i) => {
          const c = connections[i]!
          const name = students.find((s) => s.id === id)?.name
          if (c.isError)
            return (
              <button key={id} className="link" onClick={() => void c.refetch()}>
                Повторить проверку подключения — {name}
              </button>
            )
          if (!c.data) return <small key={id}>Проверяем подключение — {name}</small>
          if (c.data.state !== 'connected')
            return (
              <p key={id}>
                {name} пока не подключён.{' '}
                <button className="link" onClick={() => toggle(id)}>
                  Убрать из выдачи
                </button>
              </p>
            )
          return null
        })}
        {recipient && linked.isPending ? (
          <DataState kind="loading">Загружаем занятия ученика…</DataState>
        ) : recipient && linked.isError ? (
          <DataState kind="error" retry={() => void linked.refetch()}>
            Не удалось загрузить занятия
          </DataState>
        ) : (
          (!!options.length || !!lesson) && (
            <label>
              Привязать к занятию
              <select value={lesson} onChange={(e) => setLesson(e.target.value)}>
                <option value="">Не привязывать</option>
                {unavailable && (
                  <option value={lesson} disabled>
                    Занятие недоступно
                  </option>
                )}
                {options.map((l) => (
                  <option key={l.id} value={l.id}>
                    {moment(l.starts_at, zone).replace(' · ', ', ')}
                  </option>
                ))}
              </select>
            </label>
          )
        )}
        <Limits
          entry={original}
          cancel={back}
          disabled={
            task.pending ||
            (!!lesson && (linked.isError || linked.isFetching || unavailable)) ||
            !selection.length ||
            recipients.length !== selection.length
          }
          onSave={async (values) => {
            const body = {
              ...values,
              version_id: original.version_id,
              recipients,
              lesson_id: lesson || null,
            }
            const result = await task.run(['assign', original.id, body], (key) =>
              tests.assign(original.id, body, key),
            )
            if (result) {
              guard.allow()
              notify('Тест выдан')
              go({ tab: 'issues', batch: result.id, student: undefined, lesson: undefined }, true)
            }
          }}
        />
        <Feedback error={task.error} />
      </section>
    </>
  )
}
