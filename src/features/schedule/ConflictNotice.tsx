import { useMemo } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { Conflict } from '../../api/client'
import { dateOf, day, shift, lessonTime } from '../../shared/time'
import { shortDate, weekdays } from './weekly'

export function confirmSlots(conflicts: Conflict[]) {
  return conflicts.map(({ id, starts_at, ends_at }) => ({ id, starts_at, ends_at }))
}

function grouped(conflicts: Conflict[], zone: string) {
  type Group = {
    id: string
    name?: string | null
    first: string
    last: string
    time: string
    count: number
  }
  const groups: Group[] = []
  const latest = new Map<string, Group>()
  for (const slot of [...conflicts].sort(
    (a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at),
  )) {
    const date = dateOf(slot.starts_at, zone)
    const time = lessonTime(slot, zone)
    const key = [slot.series_id, day(date).dayOfWeek, time].join(':')
    const group = latest.get(key)
    if (slot.series_id && group && shift(group.last, 7) === date) {
      group.last = date
      group.count++
    } else {
      const item = { id: slot.id, name: slot.student_name, first: date, last: date, time, count: 1 }
      groups.push(item)
      latest.set(key, item)
    }
  }
  return groups
}

export function ConflictNotice({ conflicts, zone }: { conflicts: Conflict[]; zone: string }) {
  const until = conflicts[0]?.checked_until
  const groups = useMemo(() => grouped(conflicts, zone), [conflicts, zone])
  return (
    <div className="warning" role="alert" data-ui="lesson-conflicts">
      <strong>
        <AlertTriangle size={17} />
        Пересечение в расписании
      </strong>
      <ul>
        {groups.map(({ id, name, first, last, count, time }) => (
          <li key={id}>
            {name && name + ' · '}
            {count === 1
              ? shortDate(first)
              : weekdays[day(first).dayOfWeek - 1] +
                ', ' +
                shortDate(first) +
                ' – ' +
                shortDate(last) +
                ' (' +
                count +
                ')'}
            , {time}
          </li>
        ))}
      </ul>
      {until && <span>Проверено по {shortDate(until)} включительно.</span>}
    </div>
  )
}
