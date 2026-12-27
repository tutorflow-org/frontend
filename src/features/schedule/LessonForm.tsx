import { useEffect, useEffectEvent, useRef, useState, type ComponentType } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { lessonTopic } from '../../shared/calendar'
import { TimeField, validTime } from '../../ui/TimeField'
import { DateField } from '../../ui/DateField'
import { Plus, ChevronUp, ChevronDown } from 'lucide-react'
import type { Conflict, Lesson } from '../../api/client'
import { Avatar, Notice, Sheet, useEditorExit } from '../../ui/primitives'
import { clock, cost, dateOf, day, localStart, minutes, timezoneLabel } from '../../shared/time'
import { lessonPatch } from './lessonPatch'
import { weeklyRange, weekdays } from './weekly'
import { ConflictNotice, confirmSlots } from './ConflictNotice'
import { WeeklyPreview, previewInterval } from './WeeklyPreview'
import { useRemovalPreview } from './LessonRemoval'
import { useSave } from '../../shared/useCommand'
import { useWorkspace } from '../../shared/workspace'
import { NewStudent } from '../students/NewStudent'

type Fields = {
  student: string
  topic: string
  date: string
  start: string
  duration: string
  price: string
  weekly: boolean
  until: string
  days: number[] | null
}
function validDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  try {
    return day(value).toString()
  } catch {
    return ''
  }
}

function resolveStart(form: Fields, zone: string, row?: Lesson) {
  if (!form.date || !validTime(form.start)) return
  if (row && form.date === dateOf(row.starts_at, zone) && form.start === clock(row.starts_at, zone))
    return row.starts_at
  try {
    return localStart(form.date, form.start, zone)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
  }
}

export type LessonStudentField = ComponentType<{
  inputId: string
  value: string
  onChange: (id: string) => void
}>

export function LessonForm({
  row: current,
  scope = 'one',
  onBack,
  studentField: StudentField,
}: {
  row?: Lesson
  scope?: 'one' | 'following'
  onBack?: () => void
  studentField?: LessonStudentField
}) {
  const [param] = useSearchParams()
  const cache = useQueryClient()
  const {
    students,
    saveTopic,
    profile,
    api,
    zone: currentZone,
    now,
    notify,
    close,
    open,
  } = useWorkspace()
  const following = scope === 'following'
  const [{ row, zone }] = useState(() => ({
    row: current,
    zone: following ? (current?.series_timezone ?? currentZone) : currentZone,
  }))
  const series = following ? row : undefined
  const preview = useRemovalPreview(series, 'finish', 'following')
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
      topic: lessonTopic(row, following),
      student: row?.student_id || param.get('student') || '',
      date: row
        ? (series?.series_date ?? dateOf(row.starts_at, zone))
        : validDate(param.get('date')),
      start: row
        ? (series?.series_start_time ?? clock(row.starts_at, zone))
        : param.get('start') || '',
      duration: row ? String(series?.series_duration ?? minutes(row)) : '',
      price: row ? String(series?.series_price ?? row.price) : '',
      weekly: following,
      until: series?.series_until ?? '',
      days: series?.series_days ?? null,
    },
  })
  const cmd = useSave()
  const values = useWatch({ control, compute: (fields: Fields) => fields })
  const startDate = validDate(values.date)
  const days = values.days ?? (startDate ? [day(startDate).dayOfWeek] : [])
  const range = values.weekly ? weeklyRange(startDate, days, validDate(values.until)) : null
  const selectedStart = resolveStart({ ...values, date: range?.first ?? values.date }, zone, row)
  const interval = selectedStart && previewInterval(selectedStart, values.duration, zone)
  function toggleDay(weekday: number) {
    cmd.clear()
    setIssue('')
    const selection = days.includes(weekday)
      ? days.filter((d) => d !== weekday)
      : [...days, weekday].sort((a, b) => a - b)
    setValue('days', selection, { shouldDirty: true })
  }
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
  function adjustPrice(step: number) {
    const value = Number(values.price) || 0
    set('price', String(Math.min(999999, Math.max(0, value + step))))
  }
  const priceBox = useRef<HTMLDivElement>(null)
  const onWheel = useEffectEvent((delta: number) => adjustPrice(delta))
  useEffect(() => {
    const input = priceBox.current?.querySelector('input')
    if (!input) return
    let last = -Infinity
    function step(e: WheelEvent) {
      if (
        document.activeElement !== input ||
        !e.deltaY ||
        e.ctrlKey ||
        Math.abs(e.deltaX) > Math.abs(e.deltaY)
      )
        return
      e.preventDefault()
      // Group the high-frequency events from one trackpad gesture.
      if (e.timeStamp - last < 115) return
      last = e.timeStamp
      onWheel(e.deltaY < 0 ? 100 : -100)
    }
    input.addEventListener('wheel', step, { passive: false })
    return () => input.removeEventListener('wheel', step)
  }, [creating])
  function choose(id: string) {
    if (values.student === id) return
    setIssue('')
    set('student', id)
    if (values.student) {
      set('price', '')
      set('duration', '')
    }
  }
  function done(result: { id: string }) {
    const topic = values.topic.trim()
    if (saveTopic && topic !== lessonTopic(row, following)) {
      if (!saveTopic(profile.id, result.id, topic, values.weekly)) {
        setIssue('Занятие уже недоступно. Не удалось сохранить тему.')
        return
      }
      void cache.invalidateQueries({ queryKey: ['workspace'] })
    }
    reset()
    notify(
      row
        ? 'Изменения сохранены'
        : values.weekly
          ? 'Занятия запланированы'
          : 'Занятие запланировано',
    )
    exit.saved()
    if (series && series.id !== result.id) open('lesson', { id: result.id }, true)
  }
  function submit(form: Fields, confirmed: Conflict[] = []) {
    setIssue('')
    if (!row && !students.some((s) => s.id === form.student)) {
      setIssue('Выберите ученика из списка.')
      return
    }
    if (series && (!preview.data || preview.isFetching || preview.isError)) return
    if (form.weekly && !range) {
      setIssue('Выберите хотя бы один день в указанном периоде.')
      return
    }
    const weekly = form.weekly ? { timezone: zone, until: form.until || null, days } : undefined
    const starts_at = resolveStart(form, zone, row)
    if (!starts_at) {
      setIssue('Такого местного времени нет или оно неоднозначно. Выберите другое время.')
      return
    }
    const duration = Number(form.duration),
      price = Number(form.price)
    if (row) {
      const changes = lessonPatch(
        row,
        { starts_at, duration, price, topic: saveTopic ? undefined : form.topic.trim() },
        scope,
        confirmed,
        weekly,
      )
      if (!changes) {
        if (saveTopic && form.topic.trim() !== lessonTopic(row, following)) return done(row)
        exit.saved()
        return
      }
      void cmd.run(api.updateLesson(row.id, changes), done)
    } else {
      void cmd.run(
        api.addLesson({
          student_id: form.student,
          ...(!saveTopic && form.topic.trim() ? { topic: form.topic.trim() } : {}),
          starts_at,
          duration,
          price,
          confirmed_overlaps: confirmed,
          weekly: weekly ?? null,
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
      title={following ? 'Изменить повторы' : row ? 'Изменить занятие' : 'Запланировать занятие'}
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
        onSubmit={handleSubmit((v) => submit(v, confirmSlots(conflicts)))}
      >
        <fieldset className="form-fields" disabled={cmd.pending}>
          {row ? (
            <div className="person">
              <Avatar personId={row.student_id} name={row.student_name} />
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
              {StudentField ? (
                <StudentField inputId="student" value={values.student} onChange={choose} />
              ) : (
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
              )}
            </>
          )}
          <label>
            Тема занятия
            <input maxLength={150} placeholder="Необязательно" {...register('topic')} />
          </label>
          <div className="pair">
            <DateField
              label={following ? 'Начиная с' : 'Дата'}
              name="date"
              today={today}
              required
              readOnly={following}
              min={values.weekly && !row ? today : undefined}
              value={values.date}
              onChange={(v) => {
                setValue('date', v, { shouldDirty: true })
                cmd.clear()
                setIssue('')
              }}
            />
            <TimeField
              label={'Начало, ' + timezoneLabel(selectedStart ?? new Date(now).toISOString(), zone)}
              name="start"
              value={values.start}
              initialTime={clock(new Date(now).toISOString(), zone)}
              onChange={(v) => {
                setValue('start', v, { shouldDirty: true })
                cmd.clear()
                setIssue('')
              }}
            />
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
            <div className="date-field">
              <label htmlFor="lesson-price">Стоимость, ₽</label>
              <div className="price-entry" ref={priceBox}>
                <input
                  type="number"
                  id="lesson-price"
                  placeholder="Рубли"
                  min={0}
                  max={999999}
                  required
                  {...register('price')}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                      e.preventDefault()
                      adjustPrice(e.key === 'ArrowUp' ? 100 : -100)
                    }
                  }}
                />
                <div className="price-arrows">
                  <button
                    type="button"
                    aria-label="Увеличить стоимость на 100 рублей"
                    onClick={() => adjustPrice(100)}
                  >
                    <ChevronUp size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="Уменьшить стоимость на 100 рублей"
                    onClick={() => adjustPrice(-100)}
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>
              </div>
            </div>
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
                .join(', ')}
            </small>
          )}
          {interval && (
            <small className="hint" data-ui="lesson-interval">
              {interval}
            </small>
          )}
          {!row && (
            <label className="check">
              <input type="checkbox" {...register('weekly')} />
              Повторять каждую неделю
            </label>
          )}
          {values.weekly && (
            <>
              <div role="group" aria-label="Дни недели" className="weekly-days">
                {weekdays.map((label, index) => (
                  <button
                    type="button"
                    className="chip"
                    key={label}
                    aria-pressed={days.includes(index + 1)}
                    onClick={() => toggleDay(index + 1)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <DateField
                label="До какой даты включительно"
                name="until"
                today={today}
                min={values.date || today}
                value={values.until}
                onChange={(v) => {
                  setValue('until', v, { shouldDirty: true })
                  cmd.clear()
                  setIssue('')
                }}
              />
              <div className="snug">
                {values.until ? (
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setValue('until', '', { shouldDirty: true })
                      cmd.clear()
                      setIssue('')
                    }}
                  >
                    Убрать дату окончания
                  </button>
                ) : (
                  <small>Без даты окончания</small>
                )}
              </div>
              <WeeklyPreview
                days={days}
                range={range}
                start={values.start}
                zone={zone}
                localZone={currentZone}
                instant={selectedStart}
                row={series}
                preview={preview.data}
                until={values.until}
              />
              {series && preview.isFetching && (
                <small role="status">Проверяем переносы и оплаты…</small>
              )}
              {series && preview.isError && (
                <div role="alert">
                  Не удалось проверить переносы и оплаты.
                  <button type="button" className="btn" onClick={() => void preview.refetch()}>
                    Повторить
                  </button>
                </div>
              )}
            </>
          )}
        </fieldset>
        {conflicts.length ? (
          <ConflictNotice conflicts={conflicts} zone={zone} />
        ) : (
          <Notice error={cmd.error} retryOriginal={cmd.retryOriginal} />
        )}
        {issue && (
          <div role="alert" className="notice">
            {issue}
          </div>
        )}
        <div className="actions">
          <button
            type="submit"
            data-ui="save-lesson"
            className="btn dark"
            disabled={
              cmd.pending || (following && (!preview.data || preview.isFetching || preview.isError))
            }
          >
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
