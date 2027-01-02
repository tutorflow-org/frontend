import { useWorkspace } from '../../shared/workspace'
import { StudyStatus } from '../../ui/fenloop/StudyStatus'
import { Almanac } from '../../ui/fenloop/Marks'
import { workTimeLabel, type Work, type workStatus } from './summary'
import './homework.css'

export function WorkTime({ value }: { value: string }) {
  const { zone, today } = useWorkspace()
  return <time dateTime={value}>{workTimeLabel(value, zone, today)}</time>
}

export function WorkMeta({
  work,
  status,
  inlineResult = true,
}: {
  work: Work
  status: ReturnType<typeof workStatus>
  inlineResult?: boolean
}) {
  return (
    <span className="hw-meta">
      <span className="hw-status" data-ui="homework-status" data-status={work.status}>
        <StudyStatus state={work.status}>{status.label}</StudyStatus>
        {inlineResult && status.result && <strong>{status.result}</strong>}
      </span>
      <span className="hw-due" data-overdue={status.overdue || undefined}>
        {work.status === 'cancelled' ? (
          'Сдача не требуется'
        ) : !work.due_at ? (
          'Без срока'
        ) : (
          <>
            <Almanac size={18} />
            <span>
              {status.overdue ? (
                <strong>Срок прошёл</strong>
              ) : (
                <span className="hw-until">{work.status === 'graded' ? 'Срок сдачи ' : 'До '}</span>
              )}
              <WorkTime value={work.due_at} />
            </span>
          </>
        )}
      </span>
    </span>
  )
}
