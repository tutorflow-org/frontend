import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useSearchParams } from 'react-router'
import { Plus, AlertTriangle } from 'lucide-react'
import type { Conflict, Lesson } from '../../api/client'
import { Avatar, Notice, Sheet, useEditorExit } from '../../ui/primitives'
import { clock, cost, dateOf, localStart, minutes, pretty, timezoneLabel } from '../../shared/time'
import { lessonPatch } from './lessonPatch'
import { useSave } from '../../shared/useCommand'
import { useWorkspace } from '../../shared/workspace'
import { NewStudent } from '../students/NewStudent'

type Fields = {
  student: string
  date: string
  start: string
  duration: string
  price: string
  weekly: boolean
  until: string
  scope: 'one' | 'following'
}
function resolveStart(form: Fields, zone: string, row?: Lesson) {
  if (!form.date || !form.start) return
  if (row && form.date === dateOf(row.starts_at, zone) && form.start === clock(row.starts_at, zone))
    return row.starts_at
  try {
    return localStart(form.date, form.start, zone)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
  }
}

export function LessonForm({ row: current, onBack }: { row?: Lesson; onBack?: () => void }) {
  const [param] = useSearchParams()
  const { students, api, zone: currentZone, now, notify, close } = useWorkspace()
  const [{ row, zone }] = useState(() => ({ row: current, zone: currentZone }))
  const today = dateOf(new Date(now).toISOString(), zone)
  const [creating, addStudent] = useState(false)
  const [issue, setIssue] = useState('')
  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { isDirty },
  } = useForm<Fields>({
    defaultValues: {
      student: row?.student_id || param.get('student') || '',
      date: row ? dateOf(row.starts_at, zone) : param.get('date') || '',
      start: row ? clock(row.starts_at, zone) : param.get('start') || '',
      duration: row ? String(minutes(row)) : '',
      price: row ? String(row.price) : '',
      weekly: false,
      until: '',
      scope: 'one',
    },
  })
  const cmd = useSave()
  const values = useWatch({ control, compute: (fields: Fields) => fields })
  const selectedStart = resolveStart(values, zone, row)
  const student = students.find((s) => s.id === values.student)
  const options = Array.from(
    new Set([45, 60, 90, student?.duration].filter((n): n is number => !!n)),
  )
  const conflicts = cmd.error?.conflicts || []
  const finish = onBack || close
  const exit = useEditorExit(finish)
  function set(name: 'price' | 'duration' | 'student', v: string) {
    setValue(name, v, { shouldDirty: true })
    cmd.clear()
  }
  function choose(id: string) {
    set('student', id)
    set('price', '')
    set('duration', '')
  }
  function done() {
    reset()
    notify(
      row
        ? 'Изменения сохранены'
        : values.weekly
          ? 'Занятия запланированы'
          : 'Занятие запланировано',
    )
    exit.saved()
  }
  function submit(form: Fields, confirmed: Conflict[] = []) {
    setIssue('')
    const starts_at = resolveStart(form, zone, row)
    if (!starts_at) {
      setIssue('Такого местного времени нет или оно неоднозначно. Выберите другое время.')
      return
    }
    const duration = Number(form.duration),
      price = Number(form.price)
    if (row) {
      const changes = lessonPatch(row, { starts_at, duration, price }, form.scope, confirmed)
      if (!changes) {
        exit.saved()
        return
      }
      void cmd.run(api.updateLesson(row.id, changes), done)
    } else {
      void cmd.run(
        api.addLesson({
          student_id: form.student,
          starts_at,
          duration,
          price,
          confirmed_overlaps: confirmed,
          weekly: form.weekly ? { until: form.until, timezone: zone } : null,
        }),
        done,
      )
    }
  }
  if (creating)
    return (
      <NewStudent
        onAdded={(id) => {
          choose(id)
          addStudent(false)
        }}
        onBack={() => addStudent(false)}
      />
    )
  return (
    <Sheet
      title={row ? 'Изменить занятие' : 'Запланировать занятие'}
      id="lesson-editor"
      close={finish}
      isLeaving={exit.isLeaving}
      dirty={isDirty}
    >
      <form
        className="sheet-body stack"
        onChange={() => {
          cmd.clear()
          setIssue('')
        }}
        onSubmit={handleSubmit((v) => submit(v, conflicts))}
      >
        <fieldset className="form-fields" disabled={cmd.pending}>
          {row ? (
            <div className="person">
              <Avatar name={row.student_name} />
              <strong>{row.student_name}</strong>
            </div>
          ) : (
            <>
              <div className="label-line">
                <label htmlFor="student">Ученик</label>
                <button type="button" className="link" onClick={() => addStudent(true)}>
                  <Plus />
                  Добавить ученика
                </button>
              </div>
              <select
                id="student"
                required
                className="snug"
                {...register('student', { onChange: (e) => choose(e.target.value) })}
              >
                <option value="" disabled>
                  Выберите ученика
                </option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </>
          )}
          <div className="pair">
            <label>
              Дата
              <input
                type="date"
                required
                min={values.weekly ? today : undefined}
                {...register('date')}
              />
            </label>
            <label>
              Начало · {timezoneLabel(selectedStart ?? new Date(now).toISOString(), zone)}
              <input type="time" required {...register('start')} />
            </label>
          </div>
          <div className="pair">
            <label>
              Длительность, мин
              <input
                type="number"
                placeholder="Минуты"
                min={1}
                max={720}
                required
                {...register('duration')}
              />
            </label>
            <label>
              Стоимость, ₽
              <input
                type="number"
                placeholder="Рубли"
                min={0}
                max={999999}
                required
                {...register('price')}
              />
            </label>
          </div>
          <div className="pair snug">
            <div className="chips">
              {options.map((n) => (
                <button
                  type="button"
                  className="chip"
                  aria-pressed={values.duration === String(n)}
                  key={n}
                  onClick={() => set('duration', String(n))}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="chips">
              {!!student?.price && (
                <button
                  type="button"
                  className="chip"
                  aria-pressed={values.price === String(student.price)}
                  onClick={() => set('price', String(student.price))}
                >
                  {cost(student.price)}
                </button>
              )}
              <button
                type="button"
                className="chip"
                aria-pressed={values.price === '0'}
                onClick={() => set('price', '0')}
              >
                Бесплатно
              </button>
            </div>
          </div>
          {student && (student.price !== null || student.duration !== null) && (
            <small className="hint">
              В карточке ученика —{' '}
              {[
                student.duration && student.duration + ' мин',
                student.price !== null && cost(student.price),
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          )}
          {!row && (
            <>
              <label className="check">
                <input type="checkbox" {...register('weekly')} />
                Повторять каждую неделю
              </label>
              {values.weekly && (
                <label>
                  До какой даты включительно
                  <input type="date" required min={values.date || today} {...register('until')} />
                </label>
              )}
            </>
          )}
          {row?.series_id && (
            <label>
              Изменить
              <select {...register('scope')}>
                <option value="one">Только это занятие</option>
                <option value="following">Это и последующие</option>
              </select>
            </label>
          )}
          {values.scope === 'following' && (
            <small>
              Прошедшие, проведённые и отменённые занятия останутся без изменений. Для оплаченных
              сохранится цена.
            </small>
          )}
        </fieldset>
        {conflicts.length ? (
          <div className="warning" role="alert">
            <strong>
              <AlertTriangle size={17} />
              Пересечение в расписании
            </strong>
            <ul>
              {conflicts.map((c) => (
                <li key={c.id}>
                  {pretty(dateOf(c.starts_at, zone))}, {clock(c.starts_at, zone)}–
                  {clock(c.ends_at, zone)}
                </li>
              ))}
            </ul>
            Измените время или подтвердите сохранение.
          </div>
        ) : (
          <Notice error={cmd.error} retryOriginal={cmd.retryOriginal} />
        )}
        {issue && (
          <div role="alert" className="notice">
            {issue}
          </div>
        )}
        <div className="actions">
          <button type="submit" data-ui="save-lesson" className="btn dark" disabled={cmd.pending}>
            {cmd.separate && !conflicts.length
              ? 'Запланировать отдельно'
              : conflicts.length
                ? 'Сохранить с пересечением'
                : row
                  ? 'Сохранить'
                  : values.weekly
                    ? 'Запланировать серию'
                    : 'Запланировать'}
          </button>
        </div>
      </form>
    </Sheet>
  )
}
