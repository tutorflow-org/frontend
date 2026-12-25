import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useSave } from '../../shared/useCommand'
import { clock, dateOf, money, pretty } from '../../shared/time'
import { Notice } from '../../ui/primitives'

type Action = Models['StudentChange']['action']
const days = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']
const labels = {
  archive: 'В архив',
  restore: 'Вернуть из архива',
  delete: 'Удалить карточку',
}
const messages = {
  archive: 'Ученик перенесён в архив',
  restore: 'Ученик возвращён из архива',
  delete: 'Карточка удалена',
}
export function StudentActions({
  student,
  empty,
}: {
  student: Models['StudentView']
  empty: boolean
}) {
  const { api, profile, close, notify, zone } = useWorkspace()
  const [action, choose] = useState<Action>()
  const cmd = useSave()
  const preview = useQuery({
    queryKey: [
      'workspace',
      'student-change',
      profile.id,
      student.id,
      action ?? (student.archived_at ? 'restore' : null),
    ],
    queryFn: ({ signal }) => api.previewStudent(student.id, signal),
    enabled: !!action || !!student.archived_at,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const facts = preview.data
  const restorable = facts && (facts.upcoming.length || facts.weekdays.length)
  function apply(action: Action, with_schedule: boolean) {
    if (!facts || cmd.pending) return
    void cmd.run(
      api.changeStudent(student.id, { action, token: facts.token, with_schedule }),
      () => {
        notify(messages[action])
        close()
      },
    )
  }
  if (!action)
    return (
      <div className="actions">
        {empty && (
          <button className="btn" onClick={() => choose('delete')}>
            Удалить карточку
          </button>
        )}
        {student.archived_at ? (
          <button
            className="btn dark"
            disabled={preview.isFetching || cmd.pending}
            onClick={() => {
              choose('restore')
              if (facts && !restorable) apply('restore', false)
            }}
          >
            Вернуть из архива
          </button>
        ) : (
          <button className="btn" onClick={() => choose('archive')}>
            В архив
          </button>
        )}
      </div>
    )
  const blocked = action === 'delete' && !facts?.can_delete
  const stale = ['student_changed', 'student_history'].includes(cmd.error?.code || '')
  const interval = ({ starts_at: start, ends_at: end }: Models['StudentInterval']) =>
    pretty(dateOf(start, zone)) +
    ', ' +
    clock(start, zone) +
    '–' +
    (dateOf(start, zone) === dateOf(end, zone) ? '' : pretty(dateOf(end, zone)) + ', ') +
    clock(end, zone)
  return (
    <section className="stack" data-ui="student-change" aria-live="polite">
      <h3>
        {labels[action]} · {student.name}
      </h3>
      {preview.isFetching ? (
        <p>Проверяем расписание…</p>
      ) : !facts || preview.isError || stale ? (
        <button
          className="btn"
          onClick={() => {
            cmd.clear()
            void preview.refetch()
          }}
        >
          Проверить ещё раз
        </button>
      ) : blocked ? (
        <p>У ученика есть история. Карточку можно оставить в архиве.</p>
      ) : (
        <>
          {action === 'delete' ? (
            <p>
              Имя, условия, контакты и личные заметки будут удалены без возможности восстановления.
              Ссылка для приглашения перестанет действовать.
            </p>
          ) : (
            <>
              <p>
                {action === 'archive'
                  ? 'Текущие и будущие занятия скроются. Неиспользованная ссылка перестанет действовать. Подключение, история и оплаты сохранятся.'
                  : restorable
                    ? 'Можно вернуть прежние занятия или оставить время свободным. История и оплаты сохранятся в обоих случаях.'
                    : 'История и оплаты сохранятся. Будущих занятий нет.'}
              </p>
              {!!facts.weekdays.length && (
                <strong>Повторы · {facts.weekdays.map((d) => days[d - 1]).join(', ')}</strong>
              )}
              {!!facts.upcoming.length && (
                <div>
                  Ближайшие занятия
                  {facts.upcoming.map((slot, i) => (
                    <div key={i}>{interval(slot)}</div>
                  ))}
                </div>
              )}
              {!!facts.payments.length && (
                <div>
                  Предоплаты · {facts.payments.length} на{' '}
                  {money(facts.payments.reduce((sum, n) => sum + n, 0))}
                </div>
              )}
              {!!facts.conflicts.length && (
                <div className="notice">
                  Время уже занято
                  {facts.conflicts.map((slot, i) => (
                    <div key={i}>{interval(slot)}</div>
                  ))}
                </div>
              )}
            </>
          )}
          <div className="actions">
            {action === 'restore' && !!restorable && (
              <button className="btn" disabled={cmd.pending} onClick={() => apply(action, false)}>
                Только ученика
              </button>
            )}
            <button
              className="btn dark"
              disabled={cmd.pending}
              onClick={() => apply(action, action === 'restore' && !!restorable)}
            >
              {action === 'restore' && restorable
                ? facts.conflicts.length
                  ? 'Вернуть с пересечением'
                  : 'Вернуть с расписанием'
                : action === 'archive'
                  ? 'Перенести в архив'
                  : action === 'delete'
                    ? 'Удалить'
                    : 'Вернуть'}
            </button>
          </div>
        </>
      )}
      <Notice error={cmd.error} retryOriginal={cmd.retryOriginal} />
      <button
        className="btn"
        disabled={cmd.pending}
        onClick={() => {
          cmd.clear()
          choose(undefined)
        }}
      >
        Назад
      </button>
    </section>
  )
}
