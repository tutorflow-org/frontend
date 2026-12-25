import { LessonRow } from '../schedule/LessonRows'
import { useQuery } from '@tanstack/react-query'
import { CalendarPlus } from 'lucide-react'
import { Failure } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Avatar, Sheet } from '../../ui/primitives'
import { cost } from '../../shared/time'

export function StudentCard({ id }: { id: string }) {
  const { open, close, lessons, profile, api } = useWorkspace()
  const {
    data: student,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['workspace', 'student', profile.id, id],
    queryFn: ({ signal }) => api.student(id, signal),
  })
  const history = lessons.filter((row) => row.student_id === id)
  return (
    <Sheet title="Ученик" id="student-card" close={close}>
      <div className="sheet-body">
        {student ? (
          <>
            <div className="identity">
              <Avatar name={student.name} />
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
            <button className="btn dark wide" onClick={() => open('new-lesson', { student: id })}>
              <CalendarPlus />
              Запланировать занятие
            </button>
            <h3>
              Все занятия <b className="count">{history.length}</b>
            </h3>
            {history.length ? (
              <div className="compact">
                {history.map((row) => (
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
