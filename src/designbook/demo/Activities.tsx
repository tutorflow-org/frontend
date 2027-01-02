import { useLive } from '../../learning/context'
import { useLocation } from 'react-router'
import { useWorkspace } from '../../shared/workspace'
import { Heading, Empty } from '../../ui/primitives'
import { StudentTasks } from './StudentTasks'
import { Materials } from '../Teaching'
import { student } from './store'
import { WorkHub, Shelf } from './WorkHub'
import { WorkBuilder } from './WorkBuilder'

export function Activities() {
  const { profile } = useWorkspace()
  const live = useLive()
  const { pathname } = useLocation()
  const [, , section, detail] = pathname.split('/')
  if (profile.role === 'tutor') {
    if (section === 'bank') return <Shelf />
    return detail === 'compose' ? (
      <WorkBuilder />
    ) : (
      <WorkHub key={detail} pending={detail === 'pending'} />
    )
  }
  const work = section === 'work'
  return (
    <>
      <Heading title={work ? 'Домашняя работа' : 'Материалы'} />
      {work ? (
        <StudentTasks original={profile.id === student} />
      ) : (
        <div className="v-activities">
          {(live ? !live.notes.length : profile.id !== student) ? (
            <Empty title="Материалов пока нет" />
          ) : (
            <Materials inside unreadOnly={detail === 'unread'} />
          )}
        </div>
      )}
    </>
  )
}
