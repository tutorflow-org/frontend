import { useMemo, useState, type ComponentType } from 'react'
import { RelatedHomework } from '../homework/Homework'
import { AttachedMaterials } from '../materials/Materials'
import { StudentConnection } from '../connections/StudentConnection'
import { StudentActions } from './StudentActions'
import { NewStudent } from './NewStudent'
import { LessonRow } from '../schedule/LessonRows'
import { useQuery } from '@tanstack/react-query'
import { CalendarPlus } from 'lucide-react'
import { Failure, type Models, type Lesson } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Avatar, Sheet } from '../../ui/primitives'
import { cost } from '../../shared/time'

export type StudentDetails = ComponentType<{
  student: Models['StudentView']
  rows?: Lesson[]
  failed: boolean
  retry: () => void
  edit: () => void
}>

export function StudentCard({ id, details: Details }: { id: string; details?: StudentDetails }) {
  const { open, close, profile, api, now } = useWorkspace()
  const {
    data: student,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['workspace', 'student', profile.id, id],
    queryFn: ({ signal }) => api.student(id, signal),
  })
  const [editing, edit] = useState(false)
  const history = useQuery({
    queryKey: ['workspace', 'lessons', profile.id, id],
    queryFn: ({ signal }) => api.studentLessons(id, signal),
    enabled: !!student,
  })
  const ordered = useMemo(() => {
    const past = []
    const upcoming = []
    for (const row of history.data ?? []) {
      if (Date.parse(row.ends_at) <= now) past.push(row)
      else upcoming.push(row)
    }
    return [...upcoming, ...past.reverse()]
  }, [history.data, now])
  if (editing && student) return <NewStudent student={student} onBack={() => edit(false)} />
  if (Details && student)
    return (
      <Details
        student={student}
        rows={history.data ? ordered : undefined}
        failed={history.isError}
        retry={() => void history.refetch()}
        edit={() => edit(true)}
      />
    )
  return (
    <Sheet title="Ученик" id="student-card" close={close}>
      <div className="sheet-body">
        {student ? (
          <>
            <div className="identity">
              <Avatar personId={student.id} name={student.name} />
              <h2>{student.name}</h2>
            </div>
            <dl className="facts">
              <dt>Длительность</dt>
              <dd>{student.duration ? student.duration + ' мин' : '—'}</dd>
              <dt>Стоимость</dt>
              <dd>{cost(student.price)}</dd>
              {student.contacts && (
                <>
                  <dt>Контакты</dt>
                  <dd>{student.contacts}</dd>
                </>
              )}
              {student.notes && (
                <>
                  <dt>Заметки</dt>
                  <dd>{student.notes}</dd>
                </>
              )}
            </dl>
            {student.archived_at ? (
              <strong>В архиве</strong>
            ) : (
              <>
                <button className="btn wide" onClick={() => edit(true)}>
                  Изменить карточку
                </button>
                <button
                  className="btn dark wide"
                  onClick={() => open('new-lesson', { student: id })}
                >
                  <CalendarPlus />
                  Запланировать занятие
                </button>
              </>
            )}
            <StudentConnection student={student} />
            <RelatedHomework student={student.id} archived={!!student.archived_at} />
            <AttachedMaterials student={student.id} archived={!!student.archived_at} />
            <StudentActions student={student} empty={history.data?.length === 0} />
            <h3>
              Все занятия <b className="count">{history.data?.length ?? '…'}</b>
            </h3>
            {history.isError ? (
              <button className="btn" onClick={() => void history.refetch()}>
                Повторить загрузку занятий
              </button>
            ) : !history.data ? (
              <p>Загружаем занятия…</p>
            ) : history.data.length ? (
              <div className="compact">
                {ordered.map((row) => (
                  <LessonRow key={row.id} row={row} showDate />
                ))}
              </div>
            ) : (
              <p>Занятий пока нет</p>
            )}
          </>
        ) : isError ? (
          error instanceof Failure && [403, 404, 422].includes(error.status) ? (
            <p>Карточка недоступна</p>
          ) : (
            <div role="alert">
              Не удалось загрузить ученика{' '}
              <button className="btn" onClick={() => void refetch()}>
                Повторить
              </button>
            </div>
          )
        ) : (
          <p>Загружаем…</p>
        )}
      </div>
    </Sheet>
  )
}
