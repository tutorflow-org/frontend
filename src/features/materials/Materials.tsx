import { Paperclip, Link2, Plus, Send, Settings2, Ellipsis, X, Store } from 'lucide-react'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { Pocket, Loupe } from '../../ui/fenloop/Marks'
import { EmptyState, Segments } from '../../ui/fenloop/Controls'
import clip from '../../designbook/assets/paperclip.webp'
import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import type { MaterialQuery, Models, ReceivedQuery } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { OpenAttachment } from '../../ui/OpenAttachment'
import { Heading } from '../../ui/primitives'
import { pretty, dateOf } from '../../shared/time'
import { studentReadOptions } from '../connections/studentCalendar'
import { History, MaterialName, Recipients, StudentDeliveries } from './DeliveryHistory'

type Material = Models['MaterialView']
type Query = MaterialQuery & ReceivedQuery
const size = 25

function OpenContent({ item, lesson }: { item: Material; lesson?: string }) {
  const { api, profile } = useWorkspace()
  const source = lesson ? item.uses.find((use) => use.lesson_id === lesson) : item.uses[0]
  const usage = profile.role === 'student' ? source?.id : undefined
  if (profile.role === 'student' && (!usage || source?.closed)) return <small>Доступ закрыт</small>
  return (
    <OpenAttachment
      title={item.title}
      label={item.kind === 'link' ? 'Получить ссылку' : 'Скачать'}
      read={(signal) => api.materialContent(item.id, usage, signal)}
    />
  )
}

function LessonMaterial({ item, lesson }: { item: Material; lesson: string }) {
  const { zone } = useWorkspace()
  const sent = item.uses.find((use) => use.lesson_id === lesson)?.sent_at
  const link = item.kind === 'link'
  return (
    <article className="sl-material" data-ui="material-row" data-entity={item.id}>
      {link ? <Link2 size={21} /> : <Paperclip size={21} />}
      <div>
        <strong>{item.title}</strong>
        <small>
          {item.deleted ? 'Материал удалён' : link ? 'Ссылка' : Math.ceil(item.size / 1000) + ' КБ'}
          {sent && ', отправлено ' + pretty(dateOf(sent, zone))}
        </small>
      </div>
      {!item.deleted && <OpenContent item={item} lesson={lesson} />}
    </article>
  )
}

function MaterialActions({ item, compact = false }: { item: Material; compact?: boolean }) {
  const { open, profile } = useWorkspace()
  if (item.deleted) return null
  const share = () => open('share', { id: item.id })
  const manage = () => open('material', { id: item.id })
  return (
    <div className="mt-actions">
      <OpenContent item={item} />
      {compact ? (
        <Menu.Root>
          <Menu.Trigger
            type="button"
            className="mt-manage"
            aria-label={'Действия с материалом «' + item.title + '»'}
          >
            <Ellipsis size={21} aria-hidden />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              className="menu mt-student-menu"
              align="end"
              sideOffset={6}
              collisionPadding={10}
            >
              <Menu.Item onSelect={manage}>
                <Settings2 /> Управление
              </Menu.Item>
              <Menu.Item onSelect={share}>
                <Send /> Отправить ученику
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      ) : (
        profile.role === 'tutor' && (
          <>
            <button
              type="button"
              className="mt-share"
              aria-label="Отправить ученику"
              title="Отправить ученику"
              onClick={share}
            >
              <Send size={17} aria-hidden /> <span>Отправить</span>
            </button>
            <button
              type="button"
              className="mt-manage"
              aria-label="Управление"
              title="Управление"
              onClick={manage}
            >
              <Settings2 size={20} aria-hidden />
            </button>
          </>
        )
      )}
    </div>
  )
}

function Row({ item, catalog, search }: { item: Material; catalog: boolean; search?: string }) {
  const [expanded, setExpanded] = useState(
    () => !!search && !item.title.toLowerCase().includes(search.toLowerCase()),
  )
  const showHistory = !catalog || (expanded && item.uses.length > 1)
  return (
    <article className="material-row" data-ui="material-row" data-entity={item.id}>
      <div className={catalog ? 'mt-summary mt-catalog' : 'mt-summary'}>
        <MaterialName item={item} sent={catalog ? item.uses[0]?.sent_at : null} />
        {catalog && (
          <Recipients uses={item.uses} expanded={expanded} toggle={() => setExpanded(!expanded)} />
        )}
        <MaterialActions item={item} />
      </div>
      {showHistory && <History item={item} />}
    </article>
  )
}

function MaterialRows({
  filters,
  empty,
  full = false,
}: {
  filters: Query
  empty: string
  full?: boolean
}) {
  const { api, profile } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const lesson = profile.role === 'student' && filters.lesson_id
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
        materials.data.slice(0, size).map((item) =>
          lesson ? (
            <LessonMaterial key={item.id} item={item} lesson={lesson} />
          ) : filters.student_id && profile.role === 'tutor' ? (
            <article
              key={item.id}
              className="mt-student-file"
              data-ui="material-row"
              data-entity={item.id}
            >
              <MaterialName item={item} />
              <StudentDeliveries uses={item.uses} />
              <MaterialActions item={item} compact />
            </article>
          ) : (
            <Row
              key={item.id}
              item={item}
              catalog={full && profile.role === 'tutor'}
              search={filters.search ?? undefined}
            />
          ),
        )
      ) : full ? (
        <EmptyState title={empty} art={<img src={clip} alt="" />}>
          <span>
            {filters.search
              ? 'Попробуйте другое название.'
              : filters.batch_id
                ? 'Вернитесь ко всем материалам или уточните доступ у репетитора.'
                : profile.role === 'student'
                  ? 'Репетитор может прикрепить к уроку ссылку, изображение или PDF. Всё это появится здесь.'
                  : filters.scope === 'sent'
                    ? 'Отправьте ученику файл или ссылку. Здесь появится история отправок.'
                    : 'Сохраните файлы и ссылки, чтобы использовать их на следующих занятиях.'}
          </span>
        </EmptyState>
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

function MaterialSearch({
  search,
  find,
  byStudent = false,
}: {
  search: string
  find: (value: string) => void
  byStudent?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="mt-search">
      <Loupe size={20} />
      <input
        ref={input}
        type="search"
        maxLength={240}
        value={search}
        onChange={(event) => find(event.target.value)}
        aria-label="Поиск материалов"
        placeholder={byStudent ? 'Название или ученик' : 'Название материала'}
      />
      {search && (
        <button
          type="button"
          aria-label="Очистить поиск"
          onClick={() => {
            find('')
            input.current?.focus()
          }}
        >
          <X size={18} />
        </button>
      )}
    </div>
  )
}

function StudentMaterials({ student, canSend }: { student: string; canSend: boolean }) {
  const { open } = useWorkspace()
  const [search, find] = useState('')
  const term = search.trim()
  return (
    <section className="mt-student" data-ui="attached-materials" aria-label="Материалы ученика">
      <div className="mt-student-tools">
        <MaterialSearch search={search} find={find} />
        {canSend && (
          <button type="button" className="btn dark" onClick={() => open('share', { student })}>
            <Send size={18} aria-hidden /> Отправить материал
          </button>
        )}
      </div>
      <MaterialRows
        key={term}
        filters={{ student_id: student, scope: 'sent', search: term || undefined }}
        empty={
          term
            ? 'По этому запросу ничего не найдено.'
            : 'Этому ученику ещё не отправляли материалы.'
        }
      />
    </section>
  )
}

export function AttachedMaterials({
  lesson,
  student,
  archived = false,
  connected = true,
}: {
  lesson?: string
  student?: string
  archived?: boolean
  connected?: boolean
}) {
  const { open, profile } = useWorkspace()
  if (!lesson && student && profile.role === 'tutor') {
    return <StudentMaterials student={student} canSend={connected && !archived} />
  }
  return (
    <section className="attachments" data-ui="attached-materials">
      <h3>{profile.role === 'student' && <Pocket size={21} />}Материалы</h3>
      <MaterialRows
        filters={lesson ? { lesson_id: lesson } : { student_id: student, scope: 'sent' }}
        empty={profile.role === 'student' && lesson ? 'Пока нет' : 'Материалов пока нет'}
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
            <div className="v-actions">
              <button className="btn" onClick={() => open('library')}>
                <Plus size={19} />В библиотеку
              </button>
              <button className="btn dark" onClick={() => open('share')}>
                <Send size={18} />
                Отправить
              </button>
            </div>
          )
        }
      />
      {!tutor && batch && (
        <Link className="link" to="/materials">
          Все материалы
        </Link>
      )}
      <section className="card mt-library">
        {tutor && (
          <div className="mt-toolbar">
            <Segments
              label="Раздел материалов"
              options={
                [
                  { id: 'sent', label: 'Отправленные' },
                  { id: 'library', label: 'Библиотека' },
                ] as const
              }
              value={scope}
              choose={(next) => {
                if (next !== scope) {
                  setScope(next)
                  find('')
                }
              }}
            />
            <a className="btn" href="/shop">
              <Store size={18} />
              Магазин
            </a>
            <MaterialSearch search={search} find={find} byStudent={scope === 'sent'} />
          </div>
        )}
        <div className="fl-records">
          <MaterialRows
            full
            key={JSON.stringify(query)}
            filters={query}
            empty={
              search ? 'Ничего не найдено' : batch ? 'Комплект недоступен' : 'Материалов пока нет'
            }
          />
        </div>
      </section>
    </>
  )
}
