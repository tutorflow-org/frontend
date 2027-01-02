import { useLive } from '../../learning/context'
import { lessonTopic } from '../../shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { Almanac, Timepiece } from '../../ui/fenloop/Marks'
import { Tag } from '../../ui/fenloop/Controls'
import { useSearchParams } from 'react-router'
import { RelatedHomework } from '../homework/Homework'
import { AttachedMaterials } from '../materials/Materials'
import { Avatar, Sheet } from '../../ui/primitives'
import { useWorkspace } from '../../shared/workspace'
import { cap, dateOf, lessonState, lessonTime, minutes, pretty, shift } from '../../shared/time'
import { calendarPeriod, studentReadOptions, validDate } from './studentCalendar'
import './studentLesson.css'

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
  const start = row && dateOf(row.starts_at, zone)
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
        ) : !row || !start ? (
          <p role="alert">Занятие недоступно</p>
        ) : (
          <>
            <div className="sl-tutor">
              <Avatar personId={row.tutor_id} name={row.tutor_name} />
              <div>
                <small>Репетитор</small>
                <h3>{row.tutor_name}</h3>
              </div>
              <Tag
                tone={
                  row.status === 'completed'
                    ? 'mint'
                    : row.status === 'cancelled'
                      ? 'neutral'
                      : 'blue'
                }
              >
                {lessonState(row, now)}
              </Tag>
            </div>
            {lessonTopic(row) && <p className="lesson-topic">{lessonTopic(row)}</p>}
            <div className="sl-time">
              <div>
                <Almanac />
                <time dateTime={start}>
                  <b>
                    {pretty(start)} {start.slice(0, 4)}
                  </b>
                  <small>{cap(pretty(start, { weekday: 'long' }))}</small>
                </time>
              </div>
              <div>
                <Timepiece />
                <div>
                  <b>{lessonTime(row, zone)}</b>
                  <small>{minutes(row)} мин</small>
                </div>
              </div>
            </div>
            {row.overlaps && <p className="meta overlap-label">Пересечение с другим занятием</p>}
            {live && (
              <>
                <RelatedHomework lesson={row.id} />
                <AttachedMaterials lesson={row.id} />
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}
