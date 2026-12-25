import { useForm } from 'react-hook-form'
import { api } from '../../api/client'
import { useCommand, useWorkspace } from '../../shared/workspace'
import { Notice, Sheet } from '../../ui/primitives'

type StudentFields = {
  name: string
  duration: string
  price: string
  contacts: string
  notes: string
}
export function NewStudent({
  onAdded,
  onBack,
}: {
  onAdded?: (id: string) => void
  onBack?: () => void
}) {
  const { close, saved, notify } = useWorkspace()
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { isDirty },
  } = useForm<StudentFields>({
    defaultValues: { name: '', duration: '', price: '', contacts: '', notes: '' },
  })
  const cmd = useCommand()
  const finish = onBack || close
  return (
    <Sheet title="Добавить ученика" id="new-student" close={finish} dirty={isDirty}>
      <form
        className="stack sheet-body"
        onSubmit={handleSubmit(
          (values) =>
            void cmd.run(
              (key) =>
                api.addStudent(
                  {
                    name: values.name.trim(),
                    duration: values.duration ? Number(values.duration) : null,
                    price: values.price ? Number(values.price) : null,
                    contacts: values.contacts.trim() || null,
                    notes: values.notes.trim() || null,
                  },
                  key,
                ),
              (student) => {
                saved.current = true
                notify('Ученик добавлен')
                if (onAdded) onAdded(student.id)
                else close()
              },
            ),
        )}
      >
        <label>
          Имя
          <input required maxLength={200} placeholder="Имя и фамилия" {...register('name')} />
        </label>
        <div>
          <h3>Условия занятий</h3>
          <small>Необязательно. Покажем как подсказки при планировании.</small>
        </div>
        <div className="pair">
          <label>
            Длительность, мин
            <input
              type="number"
              placeholder="Не задана"
              min="1"
              max="720"
              {...register('duration')}
            />
          </label>
          <label>
            Стоимость, ₽
            <input
              type="number"
              min="0"
              max="999999"
              placeholder="Не задана"
              {...register('price')}
            />
          </label>
        </div>
        <div className="pair snug">
          <div className="chips">
            {[45, 60, 90].map((n) => (
              <button
                type="button"
                className="chip"
                key={n}
                aria-pressed={watch('duration') === String(n)}
                onClick={() => setValue('duration', String(n), { shouldDirty: true })}
              >
                {n}
              </button>
            ))}
          </div>
          <div>
            <button
              type="button"
              className="chip"
              aria-pressed={watch('price') === '0'}
              onClick={() => setValue('price', '0', { shouldDirty: true })}
            >
              Бесплатно
            </button>
          </div>
        </div>
        <label>
          Контакты
          <input
            maxLength={2000}
            placeholder="Телефон, почта или мессенджер"
            {...register('contacts')}
          />
        </label>
        <label>
          Личные заметки
          <textarea
            rows={3}
            maxLength={10000}
            placeholder="Видны только вам"
            {...register('notes')}
          />
        </label>
        <Notice error={cmd.error} />
        <div className="actions">
          <button type="submit" data-ui="save-student" className="btn dark" disabled={cmd.pending}>
            Добавить ученика
          </button>
        </div>
      </form>
    </Sheet>
  )
}
