import type { ReactNode } from 'react'
import { ChevronDown, ChevronRight, Image as ImageIcon, Link2 } from 'lucide-react'
import type { Models } from '../../api/client'
import { clock, dateOf, pretty } from '../../shared/time'
import { useWorkspace } from '../../shared/workspace'
import { Avatar } from '../../ui/primitives'
import { Sheet } from '../../ui/fenloop/Marks'

type Usage = Models['UsageView']
type Material = Models['MaterialView']
const plural = new Intl.PluralRules('ru')

export function MaterialName({ item, sent }: { item: Material; sent?: string | null }) {
  const link = item.kind === 'link'
  const Icon = link ? Link2 : item.kind.startsWith('image/') ? ImageIcon : Sheet
  const type = link
    ? 'Ссылка'
    : item.kind.split('/').pop()?.toUpperCase() + ', ' + Math.ceil(item.size / 1000) + ' КБ'
  return (
    <div className="mt-name">
      <span className="mt-icon">
        <Icon size={24} aria-hidden />
      </span>
      <div>
        <strong>{item.title}</strong>
        {!item.deleted && (
          <div className="mt-info">
            {(!link || !sent) && <span>{type}</span>}
            {item.tutor_name && <span>{item.tutor_name}</span>}
            {sent && <SentDate at={sent} />}
          </div>
        )}
      </div>
    </div>
  )
}

function Source({ entry }: { entry: Usage }) {
  const { open, zone } = useWorkspace()
  const { homework_id, lesson_id, starts_at } = entry
  if (homework_id)
    return (
      <button className="link" type="button" onClick={() => open('homework', { id: homework_id })}>
        Задание <ChevronRight aria-hidden />
      </button>
    )
  if (!lesson_id) return <span>Напрямую</span>
  const date = starts_at ? dateOf(starts_at, zone) : undefined
  return (
    <button className="link" type="button" onClick={() => open('lesson', { id: lesson_id, date })}>
      Занятие{date && starts_at && ' ' + pretty(date) + ', ' + clock(starts_at, zone)}
      <ChevronRight aria-hidden />
    </button>
  )
}

function Status({ entry }: { entry: Usage }) {
  if (entry.closed)
    return <span className="mt-closed">{entry.lesson_id ? 'Откреплено' : 'Доступ закрыт'}</span>
  return !entry.sent_at ? <span>Не передано</span> : null
}

export function SentDate({ at, detailed = false }: { at: string; detailed?: boolean }) {
  const { zone, today } = useWorkspace()
  const date = dateOf(at, zone)
  const when =
    date.slice(0, 4) === today.slice(0, 4)
      ? pretty(date)
      : pretty(date, { day: 'numeric', month: 'short', year: 'numeric' }).replace(' г.', '')
  return (
    <time dateTime={at} title={when + ', ' + clock(at, zone)}>
      {detailed ? when + ', ' + clock(at, zone) : 'Отправлено ' + when}
    </time>
  )
}

function Face({ entry }: { entry: Usage }) {
  return entry.student_name ? (
    <Avatar name={entry.student_name} personId={entry.student_id ?? undefined} />
  ) : null
}

function Delivery({ entry }: { entry: Usage }) {
  return (
    <div className="mt-delivery" data-entity={entry.id}>
      <div className="mt-source">
        <Source entry={entry} />
        <Status entry={entry} />
      </div>
      {entry.sent_at && <SentDate at={entry.sent_at} />}
    </div>
  )
}

export function StudentDeliveries({ uses }: { uses: Usage[] }) {
  const [last, ...earlier] = uses
  if (!last) return null
  return (
    <div className="mt-student-deliveries">
      <Delivery entry={last} />
      {!!earlier.length && (
        <details>
          <summary>
            Ранее ({earlier.length}) <ChevronDown size={16} aria-hidden />
          </summary>
          {earlier.map((entry) => (
            <Delivery key={entry.id} entry={entry} />
          ))}
        </details>
      )}
    </div>
  )
}

export function Recipients({
  uses,
  expanded,
  toggle,
}: {
  uses: Usage[]
  expanded: boolean
  toggle: () => void
}) {
  const first = uses[0]
  if (!first) return <span className="mt-unused">Ещё не отправляли</span>
  if (uses.length === 1)
    return (
      <div className="mt-person">
        <Face entry={first} />
        <div>
          <strong>{first.student_name}</strong>
          <div className="mt-source">
            <Source entry={first} />
            <Status entry={first} />
          </div>
        </div>
      </div>
    )

  // Один ученик может получить материал и в задании, и напрямую.
  const recipients = new Map(uses.filter((u) => u.student_id).map((u) => [u.student_id, u]))
  const count = recipients.size
  const form = plural.select(count)
  const label =
    count === 1
      ? first.student_name
      : count + (form === 'one' ? ' ученик' : form === 'few' ? ' ученика' : ' учеников')
  return (
    <button className="mt-toggle" type="button" aria-expanded={expanded} onClick={toggle}>
      <span className="mt-faces">
        {[...recipients.values()].slice(0, 3).map((u) => (
          <Face key={u.student_id} entry={u} />
        ))}
      </span>
      <span>
        {count > 0 && <strong>{label}</strong>}
        <span className="mt-expand">
          {expanded ? 'Свернуть' : 'История отправок'} <ChevronDown size={16} aria-hidden />
        </span>
      </span>
    </button>
  )
}

export function History({
  item,
  action,
}: {
  item: Material
  action?: (entry: Usage) => ReactNode
}) {
  if (!item.uses.length) return null
  return (
    <ul className="material-uses" aria-label="История отправок">
      {item.uses.map((entry) => (
        <li key={entry.id} data-entity={entry.id}>
          {entry.student_name && (
            <span className="mt-person">
              <Face entry={entry} />
              {entry.student_name}
            </span>
          )}
          <span className="mt-source">
            <Source entry={entry} />
            <Status entry={entry} />
          </span>
          {entry.sent_at && (
            <SentDate at={entry.sent_at} detailed={!!action || item.uses.length > 1} />
          )}
          {action?.(entry)}
        </li>
      ))}
    </ul>
  )
}
