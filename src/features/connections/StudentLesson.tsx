import { useLive } from '../../learning/context'
import { lessonTopic } from '../../shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { RelatedHomework } from '../homework/Homework'
import { AttachedMaterials } from '../materials/Materials'
import { Avatar, Sheet } from '../../ui/primitives'
import { useWorkspace } from '../../shared/workspace'
import { cap, dateOf, lessonState, lessonTime, minutes, pretty, shift } from '../../shared/time'
import { calendarPeriod, studentReadOptions, validDate } from './studentCalendar'

export function StudentLessonPanel({ id }: { id: string | null }) {
  const live = useLive()
  const { api, profile, zone, today, now, close } = useWorkspace()
  const [params] = useSearchParams()
  const date = validDate(params.get('date'), today)
  const period = calendarPeriod(shift(date, -2), 5, zone)
  const detail = useQuery({
    queryKey: ['workspace', 'student-lesson', profile.id, id, period],
    queryFn: ({ signal }) => api.studentCalendar(period, signal),
    enabled: !!id,
    ...studentReadOptions,
  })
  const row = detail.data?.lessons.find((item) => item.id === id)
  return (
    <Sheet title="Занятие" id="student-lesson" close={close}>
      <div className="sheet-body">
        {detail.isError ? (
          <div role="alert">
            Не удалось проверить доступ к занятию.
            <button type="button" className="btn" onClick={() => void detail.refetch()}>
              Повторить
            </button>
          </div>
        ) : id && detail.isPending ? (
          <p role="status">Загружаем занятие…</p>
        ) : !row ? (
          <p role="alert">Занятие недоступно</p>
        ) : (
          <>
            <div className="identity">
              <Avatar personId={row.tutor_id} name={row.tutor_name} />
              <div>
                <h2>{row.tutor_name}</h2>
                {lessonTopic(row) && <p className="lesson-topic">{lessonTopic(row)}</p>}
                <small>{lessonState(row, now)}</small>
              </div>
            </div>
            <div className="date-box">
              <CalendarClock size={23} />
              <div>
                <strong>
                  {cap(
                    pretty(dateOf(row.starts_at, zone), {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    }),
                  )}
                </strong>
                <small>
                  {lessonTime(row, zone)}, {minutes(row)} мин
                </small>
              </div>
            </div>
            {live && (
              <>
                <RelatedHomework lesson={row.id} />
                <AttachedMaterials lesson={row.id} />
              </>
            )}
            {row.overlaps && <p className="meta overlap-label">Пересечение с другим занятием</p>}
          </>
        )}
      </div>
    </Sheet>
  )
}
