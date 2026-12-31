import { useContext, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Schedule } from '../../features/schedule/Schedule'
import { ArrowRight } from 'lucide-react'
import type { LessonStudentField } from '../../features/schedule/LessonForm'
import { previewInterval } from '../../features/schedule/WeeklyPreview'
import { ConflictNotice, confirmSlots } from '../../features/schedule/ConflictNotice'
import { useWorkspace } from '../../shared/workspace'
import { cap, clock, cost, dateOf, minutes, pretty } from '../../shared/time'
import { useSave } from '../../shared/useCommand'
import { PortraitContext } from '../../shared/portraits'
import { DialogPanel } from '../../ui/fenloop/Controls'
import { StudentPicker } from '../../ui/fenloop/Picker'
import { Avatar, Notice } from '../../ui/primitives'
import { useCalendarDrag } from './drag'

type Move = {
  id: string
  studentId: string
  name: string
  from: string
  to: string
  duration: number
  series: boolean
  undo?: boolean
}

export const LessonStudent: LessonStudentField = (props) => {
  const { students } = useWorkspace()
  const images = useContext(PortraitContext)
  return (
    <div className="snug v-lesson-student">
      <StudentPicker
        {...props}
        required
        options={students.map(({ id, name, duration, price }) => ({
          id,
          name,
          portrait: images?.get(id),
          hint: [duration && duration + ' мин', price !== null && cost(price)]
            .filter(Boolean)
            .join(', '),
        }))}
      />
    </div>
  )
}

function MoveSummary({ move, zone }: { move: Move; zone: string }) {
  function slot(label: string, time: string) {
    const date = dateOf(time, zone)
    return (
      <div>
        <dt>{label}</dt>
        <dd>
          <time dateTime={time}>
            {cap(pretty(date, { weekday: 'short', day: 'numeric', month: 'long' }))}
          </time>
          <strong>{previewInterval(time, String(move.duration), zone)}</strong>
        </dd>
      </div>
    )
  }
  return (
    <>
      <div className="person" tabIndex={-1} data-initial-focus>
        <Avatar name={move.name} personId={move.studentId} />
        <strong>{move.name}</strong>
      </div>
      <div className="v-move-times">
        <dl>{slot('Было', move.from)}</dl>
        <ArrowRight size={20} aria-hidden />
        <dl>{slot('Станет', move.to)}</dl>
      </div>
      {move.series && <p>Остальные занятия серии останутся в прежнее время.</p>}
    </>
  )
}

export function DemoSchedule() {
  const { profile } = useWorkspace()
  return profile.role === 'student' ? <Schedule /> : <TutorSchedule />
}

function TutorSchedule() {
  const { students, zone, api, notify } = useWorkspace()
  const images = useContext(PortraitContext)
  const [params, change] = useSearchParams()
  const selected = params.get('pupil')
  const pupil = students.find((s) => s.id === selected)
  const cmd = useSave()
  const [moving, setMoving] = useState<Move>()
  const [last, remember] = useState<Move>()
  const conflicts = cmd.error?.conflicts ?? []
  function apply(move: Move) {
    setMoving(move)
    remember(undefined)
    void cmd.run(
      api.updateLesson(move.id, {
        scope: 'one',
        starts_at: move.to,
        confirmed_overlaps: confirmSlots(conflicts),
      }),
      () => {
        setMoving(undefined)
        if (move.undo) notify('Прежнее время восстановлено')
        else remember(move)
      },
    )
  }
  useEffect(() => {
    if (!last) return
    const id = window.setTimeout(() => remember(undefined), 10000)
    return () => clearTimeout(id)
  }, [last])
  const drag = useCalendarDrag(
    zone,
    !!moving,
    (row, to) => {
      setMoving({
        id: row.id,
        studentId: row.student_id,
        name: row.student_name,
        from: row.starts_at,
        to,
        duration: minutes(row),
        series: !!row.series_id,
      })
    },
    notify,
  )
  const when = (time: string) => pretty(dateOf(time, zone)) + ' в ' + clock(time, zone)
  const cancel = () => {
    if (!cmd.pending) {
      cmd.clear()
      setMoving(undefined)
    }
  }
  return (
    <>
      <Schedule
        studentId={pupil?.id}
        drag={drag}
        filter={
          <div className="v-schedule-filter">
            <StudentPicker
              label="Фильтр по ученику"
              value={pupil?.id ?? ''}
              options={students.map(({ id, name }) => ({ id, name, portrait: images?.get(id) }))}
              onChange={(id) => {
                const next = new URLSearchParams(params)
                if (id) next.set('pupil', id)
                else next.delete('pupil')
                change(next, { replace: true, preventScrollReset: true })
              }}
            />
          </div>
        }
      />
      {moving?.undo && cmd.pending && (
        <div className="toast" role="status">
          Возвращаем прежнее время…
        </div>
      )}
      {last && !moving && !params.has('panel') && (
        <div className="toast v-move-toast" data-ui="moved-lesson" role="status">
          <span>
            {last.name}, {when(last.to)}
          </span>
          <button onClick={() => apply({ ...last, from: last.to, to: last.from, undo: true })}>
            Вернуть
          </button>
        </div>
      )}
      {moving && (!moving.undo || cmd.error) && (
        <DialogPanel
          compact
          title={
            cmd.error && !conflicts.length ? 'Не удалось перенести занятие' : 'Перенести занятие?'
          }
          onClose={cancel}
        >
          <div className="stack v-move" data-ui="confirm-lesson-move">
            <MoveSummary move={moving} zone={zone} />
            {conflicts.length ? (
              <ConflictNotice conflicts={conflicts} zone={zone} />
            ) : (
              <Notice error={cmd.error} retryOriginal={cmd.retryOriginal} />
            )}
            <div className="actions">
              <button className="btn" disabled={cmd.pending} onClick={cancel}>
                Отмена
              </button>
              <button className="btn dark" disabled={cmd.pending} onClick={() => apply(moving)}>
                {cmd.pending
                  ? 'Переносим…'
                  : conflicts.length
                    ? 'Перенести с пересечением'
                    : cmd.error
                      ? 'Повторить'
                      : 'Перенести'}
              </button>
            </div>
          </div>
        </DialogPanel>
      )}
    </>
  )
}
