import { useForm, useWatch } from 'react-hook-form'
import type { Models } from '../../api/client'
import { useSave } from '../../shared/useCommand'
import { useWorkspace } from '../../shared/workspace'
import { Notice, Sheet, useEditorExit } from '../../ui/primitives'

type StudentFields = {
  name: string
  duration: string
  price: string
  contacts: string
  guardian: string
  notes: string
}
export function NewStudent({
  student,
  onAdded,
  onBack,
}: {
  student?: Models['StudentView']
  onAdded?: (id: string) => void
  onBack?: () => void
}) {
  const { close, api, notify, guardian, profile } = useWorkspace()
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { isDirty, dirtyFields },
  } = useForm<StudentFields>({
    defaultValues: {
      name: student?.name ?? '',
      duration: student?.duration?.toString() ?? '',
      price: student?.price?.toString() ?? '',
      contacts: student?.contacts ?? '',
      guardian:
        student && guardian ? guardian.read(profile.id, student.id) : (student?.guardian ?? ''),
      notes: student?.notes ?? '',
    },
  })
  const cmd = useSave()
  const { duration, price } = useWatch({ control })
  const finish = onBack || close
  const exit = useEditorExit(finish)
  return (
    <Sheet
      isLeaving={exit.isLeaving}
      title={student ? 'Изменить карточку' : 'Добавить ученика'}
      id="new-student"
      close={finish}
      dirty={isDirty}
    >
      <form
        className="stack sheet-body"
        onSubmit={handleSubmit((values) => {
          const fields = {
            name: values.name.trim(),
            duration: values.duration ? Number(values.duration) : null,
            price: values.price ? Number(values.price) : null,
            contacts: values.contacts.trim() || null,
            ...(guardian ? {} : { guardian: values.guardian.trim() || null }),
            notes: values.notes.trim() || null,
          }
          const changes = Object.fromEntries(
            Object.entries(fields).filter(([key]) => dirtyFields[key as keyof StudentFields]),
          )
          function finishCard(result: { id: string }) {
            if (dirtyFields.guardian) guardian?.save(profile.id, result.id, values.guardian.trim())
            notify(student ? 'Изменения сохранены' : 'Ученик добавлен')
            if (onAdded) onAdded(result.id)
            else exit.saved()
          }
          if (student && !Object.keys(changes).length) {
            if (dirtyFields.guardian) finishCard(student)
            else exit.saved()
            return
          }
          void cmd.run(
            student ? api.updateStudent(student.id, changes) : api.addStudent(fields),
            finishCard,
          )
        })}
      >
        <fieldset className="form-fields" disabled={cmd.pending}>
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
                  aria-pressed={duration === String(n)}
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
                aria-pressed={price === '0'}
                onClick={() => setValue('price', '0', { shouldDirty: true })}
              >
                Бесплатно
              </button>
            </div>
          </div>
          <label>
            Контакты ученика
            <input
              maxLength={2000}
              placeholder="Телефон, почта или мессенджер"
              {...register('contacts')}
            />
          </label>
          <label>
            Контакты родителя
            <input maxLength={2000} placeholder="Имя и способ связи" {...register('guardian')} />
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
        </fieldset>
        <Notice error={cmd.error} retryOriginal={cmd.retryOriginal} />
        <div className="actions">
          <button type="submit" data-ui="save-student" className="btn dark" disabled={cmd.pending}>
            {student ? 'Сохранить' : cmd.separate ? 'Добавить отдельно' : 'Добавить ученика'}
          </button>
        </div>
      </form>
    </Sheet>
  )
}
