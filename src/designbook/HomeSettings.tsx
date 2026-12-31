import { Action, DialogPanel } from '../ui/fenloop/Controls'
import type { Role } from './model'
import { initialLayout } from './homeModel'
import { useBook } from './state'

export function useHomeLayout(role: Role) {
  const { layouts, setLayouts } = useBook()
  const update = (patch: Partial<typeof initialLayout>) =>
    setLayouts((prev) => ({ ...prev, [role]: { ...prev[role], ...patch } }))
  return { current: layouts[role], update }
}

export function HomeSettings({ role, onClose }: { role: Role; onClose: () => void }) {
  const { current, update } = useHomeLayout(role)
  return (
    <DialogPanel title="Настроить главную" onClose={onClose}>
      <div className="bk-flow fh-settings">
        <h3>{role === 'tutor' ? 'Кабинет репетитора' : 'Кабинет ученика'}</h3>
        <label>
          <input
            type="checkbox"
            checked={current.chart}
            onChange={(e) => update({ chart: e.target.checked })}
          />
          Нагрузка недели
        </label>
        <div className="bk-row">
          <Action onClick={onClose}>Готово</Action>
          <Action variant="quiet" onClick={() => update(initialLayout)}>
            По умолчанию
          </Action>
        </div>
      </div>
    </DialogPanel>
  )
}
