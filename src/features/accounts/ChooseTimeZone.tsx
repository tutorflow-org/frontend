import { TimeZoneField } from './TimeZoneField'
import { useQueryClient } from '@tanstack/react-query'
import { useCommand } from '../../shared/useCommand'
import { useWorkspace } from '../../shared/workspace'
import { Notice, Sheet } from '../../ui/primitives'
import type { Profile } from '../../api/client'

export function ChooseTimeZone() {
  const { close, api, profile } = useWorkspace()
  const cmd = useCommand()
  const cache = useQueryClient()
  return (
    <Sheet title="Время занятия" close={close} id="choose-timezone">
      <form
        className="sheet-body stack"
        onSubmit={(event) => {
          event.preventDefault()
          const timezone = String(new FormData(event.currentTarget).get('timezone'))
          void cmd.run(
            () => api.updateProfile({ timezone }),
            (saved) => {
              cache.setQueryData<Profile>(['workspace', 'profile'], (old) =>
                old?.id === profile.id ? saved : old,
              )
            },
          )
        }}
      >
        <p>
          Не удалось определить ваш часовой пояс. Сейчас расписание показано в UTC. Выберите город,
          чтобы указать местное время.
        </p>
        <TimeZoneField name="timezone" required />
        <Notice error={cmd.error} />
        <button className="btn dark" disabled={cmd.pending}>
          Продолжить
        </button>
      </form>
    </Sheet>
  )
}
