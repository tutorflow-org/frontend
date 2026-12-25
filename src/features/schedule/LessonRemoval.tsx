import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Failure, type Lesson, type Models } from '../../api/client'
import { useSave } from '../../shared/useCommand'
import { useWorkspace } from '../../shared/workspace'
import { clock, cost, dateOf } from '../../shared/time'
import { Notice, Sheet } from '../../ui/primitives'
import { useLessonUndo } from './LessonUndo'
import { dayNames, shortDate } from './weekly'

type Action = 'finish' | 'delete'
type Scope = 'one' | 'following'
type Preview = Models['LessonRemovalPreview']

export function useRemovalPreview(row: Lesson | undefined, action: Action, scope: Scope) {
  const { api, profile } = useWorkspace()
  return useQuery({
    queryKey: ['workspace', 'lesson-removal', profile.id, row?.id, action, scope],
    queryFn: ({ signal }) => api.previewLessonRemoval(row!.id, { action, scope }, signal),
    enabled: !!row,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
}

export function Exceptions({
  preview,
  zone,
  row,
}: {
  preview: Preview
  zone: string
  row: Lesson
}) {
  if (!preview.items.length) return null
  return (
    <ul className="lesson-exceptions">
      {preview.items.map((item) => (
        <li key={item.series_date ?? item.starts_at}>
          {item.is_exception && item.series_date && (
            <>
              {shortDate(item.series_date)}, {row.series_start_time}
              {row.series_timezone !== zone && ' ' + row.series_timezone}
              {' → '}
            </>
          )}
          {shortDate(dateOf(item.starts_at, zone))}, {clock(item.starts_at, zone)}
          {item.paid_on && ' · ' + cost(item.price) + ' оплачено ' + shortDate(item.paid_on)}
        </li>
      ))}
    </ul>
  )
}

export function LessonRemoval({
  row,
  action,
  onBack,
}: {
  row: Lesson
  action: Action
  onBack: () => void
}) {
  const { api, close, notify, zone } = useWorkspace()
  const finish = action === 'finish'
  const [scope, setScope] = useState<Scope>(finish ? 'following' : 'one')
  const cmd = useSave()
  const undo = useLessonUndo()
  const preview = useRemovalPreview(row, action, scope)
  const data = preview.data
  const start = data?.starts_at ?? row.starts_at
  const outdated = cmd.error?.code === 'stale_removal'
  const following = scope === 'following'
  function refresh() {
    cmd.clear()
    void preview.refetch()
  }
  function submit() {
    if (!data || outdated || preview.isFetching || preview.isError) return
    void cmd.run(api.removeLesson(row.id, { action, scope, token: data.token }), () => {
      undo.clear()
      notify(finish ? 'Повторы завершены' : following ? 'Занятия удалены' : 'Занятие удалено')
      close()
    })
  }
  return (
    <Sheet
      title={finish ? 'Завершить повторы?' : 'Удалить занятие?'}
      id="lesson-removal"
      close={onBack}
    >
      <div className="sheet-body stack">
        <strong>
          {data?.student_name ?? row.student_name} · {shortDate(dateOf(start, zone))},{' '}
          {clock(start, zone)}
        </strong>
        {row.series_id && !finish && (
          <label>
            Удалить из расписания и истории
            <select
              value={scope}
              disabled={cmd.pending}
              onChange={(e) => {
                cmd.clear()
                setScope(e.target.value === 'following' ? 'following' : 'one')
              }}
            >
              <option value="one">Только это занятие</option>
              <option value="following">Это и последующие</option>
            </select>
          </label>
        )}
        {preview.isFetching ? (
          <p role="status">Проверяем занятия и оплаты…</p>
        ) : preview.isError ? (
          <div role="alert">
            {preview.error instanceof Failure
              ? preview.error.message
              : 'Не удалось проверить занятия.'}
            <button type="button" className="btn" onClick={refresh}>
              Повторить
            </button>
          </div>
        ) : (
          data && (
            <div className="stack lesson-impact" data-ui="removal-preview" aria-live="polite">
              {following && (
                <p>
                  <strong>{dayNames(data.days ?? [])}</strong> · с{' '}
                  {shortDate(data.series_date ?? dateOf(data.starts_at, zone))}
                  {data.open_ended
                    ? ' без даты окончания'
                    : (data.ends_at ? ' по ' + shortDate(dateOf(data.ends_at, zone)) : '') +
                      ' · занятий ' +
                      data.count}
                </p>
              )}
              {finish ? (
                <p>
                  Будущие повторы исчезнут из расписания. Проведённые и отменённые занятия останутся
                  в истории.
                </p>
              ) : (
                <p>
                  Занятия исчезнут из расписания, истории, дел и итогов. Время освободится. Вернуть
                  удалённое нельзя.
                </p>
              )}
              {!finish && (data.completed_count > 0 || data.cancelled_count > 0) && (
                <p>
                  Проведено {data.completed_count} · Отменено {data.cancelled_count}
                </p>
              )}
              <Exceptions preview={data} zone={zone} row={row} />
              {!!data.paid_count && (
                <div className="warning">
                  {finish
                    ? 'Оплаченные занятия останутся в истории как «Отменено · Оплачено». Сохранится '
                    : 'Из оплаченной суммы уйдёт '}
                  {cost(data.paid_amount)}. Деньги не возвращаются и не переносятся.
                </div>
              )}
              {!finish && data.expected_amount > 0 && (
                <p>Сумма «Ожидает оплаты» уменьшится на {cost(data.expected_amount)}.</p>
              )}
            </div>
          )
        )}
        <Notice error={cmd.error} retryOriginal={cmd.retryOriginal} />
        <div className="actions">
          <button type="button" className="btn" disabled={cmd.pending} onClick={onBack}>
            Назад
          </button>
          {outdated ? (
            <button type="button" className="btn dark" onClick={refresh}>
              Проверить заново
            </button>
          ) : (
            <button
              type="button"
              className="btn dark"
              data-ui="confirm-lesson-removal"
              disabled={cmd.pending || !data || preview.isFetching || preview.isError}
              onClick={submit}
            >
              {finish ? 'Завершить повторы' : 'Удалить'}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}
