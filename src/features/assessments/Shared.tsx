import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Blocker } from 'react-router'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Confirm } from '../../ui/primitives'
import RichText, { materialUrl } from '../../ui/fenloop/RichText'
import { Action, Tag } from '../../ui/fenloop/Controls'
import { OpenAttachment } from '../../ui/OpenAttachment'
import { moment } from '../homework/summary'
import { useBank } from './hooks'
import { kinds, pageSize, type Answer } from './model'

export function PromptExit({ blocker }: { blocker: Blocker }) {
  return blocker.state === 'blocked' ? (
    <Confirm
      title="Выйти без сохранения?"
      body="Введённые изменения будут потеряны."
      ok="Выйти"
      onNo={blocker.reset}
      onYes={blocker.proceed}
    />
  ) : null
}
export function Feedback({ error }: { error: string }) {
  return error ? (
    <p className="at-error" role="alert">
      {error}
    </p>
  ) : null
}
export function Waiting({
  query,
}: {
  query: { isError: boolean; refetch: () => Promise<unknown> }
}) {
  return query.isError ? (
    <div role="alert" className="at-row">
      Не удалось загрузить данные.{' '}
      <Action variant="outline" onClick={() => void query.refetch()}>
        Повторить
      </Action>
    </div>
  ) : (
    <p role="status">Загружаем…</p>
  )
}
export function Back({
  onClick,
  children = 'В банк заданий',
}: {
  onClick: () => void
  children?: string
}) {
  return (
    <button className="link at-back" type="button" onClick={onClick}>
      <ArrowLeft size={18} />
      {children}
    </button>
  )
}
export function PageButtons({
  offset,
  total,
  set,
}: {
  offset: number
  total: number
  set: (n: number) => void
}) {
  if (!offset && total <= pageSize) return null
  return (
    <div className="at-row">
      <Action
        variant="outline"
        disabled={!offset}
        onClick={() => set(Math.max(0, offset - pageSize))}
      >
        <ChevronLeft />
        Назад
      </Action>
      <span>Страница {1 + offset / pageSize}</span>
      <Action variant="outline" disabled={total <= pageSize} onClick={() => set(offset + pageSize)}>
        Дальше
        <ChevronRight />
      </Action>
    </div>
  )
}
export function DateTime({ value }: { value: string }) {
  const { zone } = useWorkspace()
  return <time dateTime={value}>{moment(value, zone).replace(' · ', ', ')}</time>
}
function ImagePreview({
  issue,
  id,
  read,
}: {
  issue?: string
  id: string
  read: (signal: AbortSignal) => Promise<Blob>
}) {
  const { key } = useBank()
  const ref = useRef<HTMLImageElement>(null)
  const q = useQuery({
    queryKey: [...key, 'image', issue, id],
    queryFn: ({ signal }) => read(signal),
    gcTime: 0,
    retry: false,
  })
  useEffect(() => {
    const img = ref.current
    if (!img || !q.data || !['image/png', 'image/jpeg'].includes(q.data.type)) return
    const url = URL.createObjectURL(q.data)
    img.src = url
    return () => URL.revokeObjectURL(url)
  }, [q.data])
  return q.data?.type.startsWith('image/') ? <img ref={ref} alt="Иллюстрация к заданию" /> : null
}
export function Attached({
  issue,
  id,
  image,
  label,
}: {
  issue?: string
  id: string
  image?: boolean
  label: string
}) {
  const { api, profile } = useWorkspace()
  const read = (signal: AbortSignal) =>
    issue
      ? api.assessments.file(profile.role === 'student', issue, id, signal)
      : api.materialContent(id, undefined, signal)
  return (
    <div className="at-files">
      {image && <ImagePreview id={id} issue={issue} read={read} />}
      <OpenAttachment title={label} label={label} read={read} />
    </div>
  )
}
export function CardView({
  card,
  number,
  issue,
  showKey = false,
  options = true,
}: {
  card: Models['PublicCard']
  number: number
  issue?: string
  showKey?: boolean
  options?: boolean
}) {
  const origin = card.origin
  return (
    <div className="at-card-body">
      <div className="at-between">
        <h3>
          № {origin?.position ?? number}
          {card.title && !origin ? ' — ' + card.title : ''}
        </h3>
        <Tag>{kinds[card.kind]}</Tag>
      </div>
      {origin && (
        <div className="at-row">
          <small>
            {origin.source} № {origin.code}, редакция {origin.revision}
          </small>
          {materialUrl(origin.url) && (
            <a className="link" href={origin.url} target="_blank" rel="noreferrer">
              Источник
            </a>
          )}
        </div>
      )}
      {origin?.passage && <blockquote>{origin.passage}</blockquote>}
      {card.blocks.map(({ kind, value }, i) =>
        kind === 'file' || kind === 'image' ? (
          <Attached
            key={i}
            id={value}
            image={kind === 'image'}
            issue={issue}
            label={(kind === 'file' ? 'Файл ' : 'Рисунок ') + (i + 1)}
          />
        ) : kind === 'link' ? (
          materialUrl(value) ? (
            <a key={i} className="link" href={value} target="_blank" rel="noreferrer">
              {value}
            </a>
          ) : null
        ) : origin ? (
          <p className="at-text" key={i}>
            {value}
          </p>
        ) : (
          <RichText key={i} value={kind === 'formula' ? '$$\n' + value + '\n$$' : value} />
        ),
      )}
      {options && card.options.length > 0 && (
        <ol>
          {card.options.map((o, i) => (
            <li key={i}>{o}</li>
          ))}
        </ol>
      )}
      <small>Максимум баллов — {card.max_points}</small>
      {showKey && 'keys' in card && Array.isArray(card.keys) && card.keys.length > 0 && (
        <details>
          <summary>{issue ? 'Ключ проверки' : 'Ключ автора'}</summary>
          {card.keys.join(', ')}
        </details>
      )}
    </div>
  )
}
export function ReadAnswer({ issue, answer }: { issue: string; answer?: Answer }) {
  if (!answer) return <p>Пропуск</p>
  return (
    <div className="at-text">
      {answer.text || answer.selected?.join(', ')}
      {answer.files?.map((id, i) => (
        <Attached issue={issue} key={id} id={id} label={'Файл ответа ' + (i + 1)} />
      ))}
    </div>
  )
}
