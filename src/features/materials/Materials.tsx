import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import type { MaterialQuery, Models, ReceivedQuery } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useCommand } from '../../shared/useCommand'
import { Heading, Notice } from '../../ui/primitives'
import { pretty, dateOf, clock } from '../../shared/time'
import { studentReadOptions } from '../connections/studentCalendar'

type Material = Models['MaterialView']
type Query = MaterialQuery & ReceivedQuery
const size = 25

function OpenContent({ item }: { item: Material }) {
  const { api, profile } = useWorkspace()
  const cmd = useCommand()
  const active = useRef<AbortController | null>(null)
  const [external, show] = useState('')
  useEffect(() => () => active.current?.abort(), [])
  const usage = profile.role === 'student' ? item.uses[0]?.id : undefined
  function open() {
    void cmd.run(
      async () => {
        const controller = new AbortController()
        active.current = controller
        const file = await api.materialContent(item.id, usage, controller.signal)
        if (item.kind !== 'link') return file
        const url = new URL(await file.text())
        if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Недоступная ссылка')
        return url.href
      },
      (content) => {
        if (typeof content === 'string') {
          show(content)
          return
        }
        const url = URL.createObjectURL(content)
        const link = document.createElement('a')
        link.href = url
        const ext = item.kind === 'image/jpeg' ? 'jpg' : item.kind === 'image/png' ? 'png' : 'pdf'
        link.download = item.title.replace(/\.(png|jpe?g|pdf)$/i, '') + '.' + ext
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 60000)
      },
    )
  }
  return (
    <>
      {external ? (
        <a className="link" href={external} target="_blank" rel="noopener noreferrer">
          Открыть {new URL(external).hostname}
        </a>
      ) : (
        <button className="link" type="button" onClick={open} disabled={cmd.pending}>
          {item.kind === 'link' ? 'Получить ссылку' : 'Скачать'}
        </button>
      )}
      <Notice error={cmd.error} />
    </>
  )
}

export function History({ item }: { item: Material }) {
  const { open, zone } = useWorkspace()
  return (
    <ul className="material-uses">
      {item.uses.map((use) => {
        const date = use.starts_at ? dateOf(use.starts_at, zone) : undefined
        const lesson = use.lesson_id
        return (
          <li key={use.id} data-entity={use.id}>
            {use.student_name && use.student_name + ' · '}
            {lesson && date && use.starts_at ? (
              <button
                className="link"
                type="button"
                onClick={() => open('lesson', { id: lesson, date })}
              >
                Занятие {pretty(date)}, {clock(use.starts_at, zone)}
              </button>
            ) : (
              'Напрямую'
            )}
            {use.sent_at && ' · Передано ' + pretty(dateOf(use.sent_at, zone))}
            {use.closed
              ? lesson
                ? ' · Откреплено'
                : ' · Доступ закрыт'
              : !use.sent_at && ' · Не передано'}
          </li>
        )
      })}
    </ul>
  )
}

function Row({ item }: { item: Material }) {
  const { open, profile } = useWorkspace()
  return (
    <article className="material-row" data-ui="material-row" data-entity={item.id}>
      <div>
        <strong>{item.title}</strong>
        {item.tutor_name && <small> · {item.tutor_name}</small>}
        {item.kind !== 'link' && !item.deleted && (
          <small> · {Math.ceil(item.size / 1000)} КБ</small>
        )}
      </div>
      <History item={item} />
      {!item.deleted && (
        <div className="chips">
          <OpenContent item={item} />
          {profile.role === 'tutor' && (
            <>
              <button type="button" className="link" onClick={() => open('share', { id: item.id })}>
                Отправить ученику
              </button>
              <button
                type="button"
                className="link"
                onClick={() => open('material', { id: item.id })}
              >
                Управление
              </button>
            </>
          )}
        </div>
      )}
    </article>
  )
}

function MaterialRows({ filters, empty }: { filters: Query; empty: string }) {
  const { api, profile } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const query = { ...filters, offset, limit: size + 1 }
  const materials = useQuery({
    queryKey: ['workspace', 'materials', profile.id, query],
    queryFn: ({ signal }) =>
      profile.role === 'student' ? api.received(query, signal) : api.materials(query, signal),
    ...studentReadOptions,
  })
  if (materials.isError)
    return (
      <button type="button" className="link" onClick={() => void materials.refetch()}>
        Повторить загрузку материалов
      </button>
    )
  if (!materials.data) return <p role="status">Загружаем материалы…</p>
  if (offset > 0 && !materials.data.length) setOffset(Math.max(0, offset - size))
  return (
    <>
      {materials.data.length ? (
        materials.data.slice(0, size).map((item) => <Row key={item.id} item={item} />)
      ) : (
        <p>{empty}</p>
      )}
      <div className="chips">
        {offset > 0 && (
          <button type="button" className="btn" onClick={() => setOffset(offset - size)}>
            Назад
          </button>
        )}
        {materials.data.length > size && (
          <button type="button" className="btn" onClick={() => setOffset(offset + size)}>
            Дальше
          </button>
        )}
      </div>
    </>
  )
}

export function AttachedMaterials({
  lesson,
  student,
  archived = false,
}: {
  lesson?: string
  student?: string
  archived?: boolean
}) {
  const { open, profile } = useWorkspace()
  return (
    <section className="attachments" data-ui="attached-materials">
      <h3>Материалы</h3>
      <MaterialRows
        filters={lesson ? { lesson_id: lesson } : { student_id: student, scope: 'sent' }}
        empty="Материалов пока нет"
      />
      {student && !archived && profile.role === 'tutor' && (
        <button type="button" className="btn" onClick={() => open('share', { student, lesson })}>
          {lesson ? 'Прикрепить материалы' : 'Поделиться материалом'}
        </button>
      )}
    </section>
  )
}

export function Materials() {
  const { profile, open } = useWorkspace()
  const [params] = useSearchParams()
  const [scope, setScope] = useState<'library' | 'sent'>('sent')
  const [search, find] = useState('')
  const batch = params.get('batch')
  const tutor = profile.role === 'tutor'
  const query = tutor
    ? { scope, search: search.trim() || undefined }
    : batch
      ? { batch_id: batch }
      : {}
  return (
    <>
      <Heading
        title="Материалы"
        action={
          tutor && (
            <button className="btn dark" onClick={() => open('library')}>
              В библиотеку
            </button>
          )
        }
      />
      {tutor ? (
        <div className="material-toolbar">
          <button
            className="btn"
            aria-pressed={scope === 'sent'}
            onClick={() => {
              setScope('sent')
              find('')
            }}
          >
            Отправленные
          </button>
          <button
            className="btn"
            aria-pressed={scope === 'library'}
            onClick={() => {
              setScope('library')
              find('')
            }}
          >
            Библиотека
          </button>
          <input
            type="search"
            maxLength={240}
            value={search}
            onChange={(event) => find(event.target.value)}
            aria-label="Поиск материалов"
            placeholder={scope === 'sent' ? 'Название или ученик' : 'Название'}
          />
        </div>
      ) : (
        batch && (
          <Link className="link" to="/materials">
            Все материалы
          </Link>
        )
      )}
      <section className="card">
        <MaterialRows
          key={JSON.stringify(query)}
          filters={query}
          empty={
            search ? 'Ничего не найдено' : batch ? 'Комплект недоступен' : 'Материалов пока нет'
          }
        />
      </section>
    </>
  )
}
