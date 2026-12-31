import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useCommand } from '../../shared/useCommand'
import { Notice } from '../../ui/primitives'

const lessonReminders = [
  ['day', 'За сутки до занятия'],
  ['hour', 'За час до занятия'],
] as const
const studentReminders = [
  ...lessonReminders,
  ['assignment_day', 'За сутки до сдачи работы'],
] as const

export function Reminders() {
  const { profile, api } = useWorkspace()
  const settings = profile.role === 'student' ? studentReminders : lessonReminders
  const cache = useQueryClient()
  const cmd = useCommand()
  const key = ['workspace', 'reminders', profile.id]
  const current = useQuery({ queryKey: key, queryFn: ({ signal }) => api.reminders(signal) })
  function update(next: Models['ReminderSettings']) {
    void cmd.run(
      async () => {
        await cache.cancelQueries({ queryKey: key })
        await api.saveReminders(next)
      },
      () => cache.setQueryData(key, next),
    )
  }
  const values = current.data
  return (
    <section className="stack" aria-label="Напоминания">
      <h3>Напоминания</h3>
      {current.isError ? (
        <button className="link" onClick={() => void current.refetch()}>
          Повторить загрузку напоминаний
        </button>
      ) : values ? (
        settings.map(([field, label]) => (
          <label key={field} className="check">
            <input
              type="checkbox"
              checked={values[field]}
              disabled={cmd.pending}
              onChange={(event) => update({ ...values, [field]: event.target.checked })}
            />
            {label}
          </label>
        ))
      ) : (
        <p role="status">Загружаем настройки…</p>
      )}
      <Notice error={cmd.error} />
    </section>
  )
}
