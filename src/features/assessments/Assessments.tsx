import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, BookOpen, Plus, Send } from 'lucide-react'
import { useWorkspace } from '../../shared/workspace'
import { Heading, Confirm } from '../../ui/primitives'
import { Action, Segments, Tag } from '../../ui/fenloop/Controls'
import { useBank, useTestCommand } from './hooks'
import { pageSize, issueStatus, type Entry } from './model'
import { Back, CardView, DateTime, Feedback, PageButtons, Waiting } from './Shared'
import { Editor } from './Editor'
import { Assign } from './Assign'
import { Corrections } from './Review'
import { Exam } from './Exam'
import { TestDesk } from './TestDesk'
import './assessments.css'

function Catalog({ kind }: { kind: 'card' | 'test' }) {
  const { tests, key, go } = useBank()
  const [offset, setOffset] = useState(0)
  const [filter, setFilter] = useState({ search: '', tag: '', subject: '' })
  const query = {
    kind,
    search: filter.search.trim() || undefined,
    tag: filter.tag.trim() || undefined,
    subject: filter.subject.trim() || undefined,
    offset,
    limit: pageSize + 1,
  }
  const items = useQuery({
    queryKey: [...key, 'catalog', query],
    queryFn: ({ signal }) => tests.catalog(query, signal),
  })
  const card = kind === 'card'
  return (
    <section className="card at-panel">
      <div className="at-between">
        <h2>{card ? 'Мои карточки' : 'Мои тесты'}</h2>
        <Action onClick={() => go({ create: kind })}>
          <Plus />
          {card ? 'Новая карточка' : 'Собрать тест'}
        </Action>
      </div>
      <div className="at-filters">
        {(['search', 'subject', 'tag'] as const).map((field) => (
          <label key={field}>
            {field === 'search' ? 'Поиск' : field === 'subject' ? 'Предмет' : 'Метка'}
            <input
              type="search"
              maxLength={200}
              value={filter[field]}
              onChange={(e) => {
                setFilter({ ...filter, [field]: e.target.value })
                setOffset(0)
              }}
            />
          </label>
        ))}
      </div>
      {!items.data ? (
        <Waiting query={items} />
      ) : (
        <>
          {!items.data.length && (
            <p>
              {Object.values(filter).some(Boolean) || offset
                ? 'По этим условиям ничего не найдено.'
                : card
                  ? 'Сохраните отдельный вопрос, чтобы использовать его в нескольких тестах.'
                  : 'Соберите тест из своих вопросов или откройте вкладку ЕГЭ для работы с оригиналами.'}
            </p>
          )}
          <div>
            {items.data.slice(0, pageSize).map((item) => (
              <button
                type="button"
                className="at-list-row"
                key={item.id}
                data-ui="assessment-entry"
                data-entity={item.id}
                onClick={() => go({ entry: item.id })}
              >
                <BookOpen size={22} aria-hidden />
                <span>
                  <strong>{item.title || 'Без названия'}</strong>
                  <small>
                    {[item.subject, !card ? 'Вопросов — ' + item.count : null, ...item.tags]
                      .filter(Boolean)
                      .join(', ')}
                  </small>
                </span>
                <Tag tone={item.ready ? 'mint' : 'peach'}>{item.ready ? 'Готово' : 'Черновик'}</Tag>
                <ArrowUpRight size={19} aria-hidden />
              </button>
            ))}
          </div>
          <PageButtons offset={offset} total={items.data.length} set={setOffset} />
        </>
      )}
    </section>
  )
}

function Issued() {
  const { tests, key, student, params, go } = useBank()
  const { students, now } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const batch = params.get('batch') || undefined
  const filter = params.get('student') || undefined
  const query = { student_id: filter, batch_id: batch, limit: pageSize + 1, offset }
  const items = useQuery({
    queryKey: [...key, 'issues', query],
    queryFn: ({ signal }) => tests.issues(student, query, signal),
    refetchInterval: 30000,
  })
  return (
    <section className="card at-panel">
      <div className="at-between">
        <h2>{student ? 'Мои тесты' : batch ? 'Последняя выдача' : 'Выданные тесты'}</h2>
        {!student && (
          <label>
            Ученик
            <select
              value={filter ?? ''}
              onChange={(e) => go({ tab: 'issues', student: e.target.value, lesson: undefined })}
            >
              <option value="">Все ученики</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {batch && (
        <button
          type="button"
          className="link"
          onClick={() => go({ tab: 'issues', student: undefined, lesson: undefined })}
        >
          Показать все выдачи
        </button>
      )}
      {!items.data ? (
        <Waiting query={items} />
      ) : (
        <>
          {!items.data.length && (
            <p>
              {offset
                ? 'На этой странице больше нет тестов.'
                : student
                  ? 'Здесь появятся тесты от репетитора.'
                  : 'Пока нет выданных тестов.'}
            </p>
          )}
          <div>
            {items.data.slice(0, pageSize).map((item) => (
              <button
                type="button"
                className="at-list-row"
                data-ui="issued-test"
                data-entity={item.id}
                key={item.id}
                onClick={() => go({ issue: item.id, batch })}
              >
                <Send aria-hidden size={21} />
                <span>
                  <strong>{item.title || 'Тест без названия'}</strong>
                  {!student && (
                    <span>
                      {students.find((s) => s.id === item.student_id)?.name ?? 'Ученик из архива'}
                    </span>
                  )}
                  <small>
                    {item.due_at ? (
                      <>
                        До <DateTime value={item.due_at} />
                      </>
                    ) : (
                      'Без срока'
                    )}
                    . Попытки {item.attempt_count} из {item.limit}
                    {item.best != null ? ', лучший результат — ' + item.best : ''}
                  </small>
                </span>
                <Tag tone={item.needs_review ? 'peach' : item.best != null ? 'mint' : 'neutral'}>
                  {issueStatus(item, now)}
                </Tag>
                <ArrowUpRight size={19} aria-hidden />
              </button>
            ))}
          </div>
          <PageButtons offset={offset} total={items.data.length} set={setOffset} />
        </>
      )}
    </section>
  )
}

function Preview({ entry }: { entry: Entry }) {
  const { tests, go, params } = useBank()
  const { notify } = useWorkspace()
  const task = useTestCommand()
  const [confirm, ask] = useState(false)
  const card = entry.kind === 'card'
  const source = params.get('from')
  async function remove() {
    ask(false)
    if (
      await task.run(['remove', entry.id, entry.version_id], (key) =>
        tests.remove(entry.id, entry.version_id, key),
      )
    ) {
      notify('Убрали из банка')
      go({ tab: card ? 'cards' : undefined }, true)
    }
  }
  return (
    <>
      <Back onClick={() => go({ tab: card ? 'cards' : undefined })} />
      <section className="card at-panel">
        <div className="at-between">
          <h2>{entry.title || 'Без названия'}</h2>
          <Tag tone={entry.ready ? 'mint' : 'peach'}>{entry.ready ? 'Готово' : 'Черновик'}</Tag>
        </div>
        {entry.subject && <p>{entry.subject}</p>}
        {!!entry.tags.length && (
          <div className="at-row">
            {entry.tags.map((t, i) => (
              <Tag key={i}>{t}</Tag>
            ))}
          </div>
        )}
        {entry.instruction && <p className="at-text">{entry.instruction}</p>}
        {entry.exam_revision && (
          <p>Шаблон {entry.exam_revision}. Состав экзаменационного варианта зафиксирован.</p>
        )}
        {!entry.count && <p>Добавьте хотя бы один вопрос.</p>}
        {!!entry.incomplete.length && (
          <p>Нужно заполнить вопросы № {entry.incomplete.join(', ')}.</p>
        )}
        {!!entry.duplicates.length && <p>Повторяются вопросы № {entry.duplicates.join(', ')}.</p>}
        <div className="at-row">
          {!card && (
            <Action
              disabled={!entry.ready || task.pending}
              onClick={() => go({ entry: entry.id, mode: 'assign' })}
            >
              <Send />
              Выдать тест
            </Action>
          )}
          {card && entry.ready && (
            <Action onClick={() => go({ entry: entry.id, mode: 'include' })}>
              <Plus />
              Создать тест с карточкой
            </Action>
          )}
          {!entry.exam_revision && (
            <Action variant="outline" onClick={() => go({ entry: entry.id, mode: 'edit' })}>
              Изменить
            </Action>
          )}
          <Action variant="plain" disabled={task.pending} onClick={() => ask(true)}>
            Удалить из банка
          </Action>
        </div>
        <Feedback error={task.error} />
        {confirm && (
          <Confirm
            title="Удалить из банка?"
            body="Эта работа исчезнет из списка. Уже выданные тесты сохранятся."
            ok="Удалить"
            onNo={() => ask(false)}
            onYes={() => void remove()}
          />
        )}
      </section>
      {card && entry.ready && source && source !== entry.version_id && !entry.cards[0]?.origin && (
        <Corrections source={source} replacement={entry.version_id} />
      )}
      {entry.cards.map((q, i) => (
        <section className="card at-panel" key={i}>
          <CardView card={q} number={i + 1} showKey />
        </section>
      ))}
    </>
  )
}

function EntryScreen({ id }: { id: string }) {
  const { params, key, tests, go } = useBank()
  const query = useQuery({
    queryKey: [...key, 'entry', id],
    queryFn: ({ signal }) => tests.get(id, signal),
  })
  const entry = query.data
  if (!entry)
    return (
      <>
        <Back onClick={() => go()} />
        <Waiting query={query} />
      </>
    )
  const mode = params.get('mode')
  if (mode === 'edit' && !entry.exam_revision) return <Editor initial={entry} />
  if (mode === 'include' && entry.ready && entry.kind === 'card') return <Editor include={entry} />
  if (mode === 'assign' && entry.ready && entry.kind === 'test') return <Assign entry={entry} />
  return <Preview entry={entry} />
}

function Main() {
  const { student, go, params } = useBank()
  const { students } = useWorkspace()
  const entry = params.get('entry')
  const issue = params.get('issue')
  const create = params.get('create')
  if (issue) return <TestDesk id={issue} />
  if (student)
    return (
      <>
        <Heading title="Тесты" />
        <Issued />
      </>
    )
  if (entry) return <EntryScreen id={entry} />
  if (create === 'test' || create === 'card') return <Editor kind={create} />
  const tab = params.get('tab') || 'tests'
  const recipient = students.find((s) => s.id === params.get('student'))
  return (
    <>
      <Heading title="Банк заданий" />
      {recipient && tab !== 'issues' && (
        <div className="at-between at-note">
          <p>Получатель — {recipient.name}. Откройте готовый тест для выдачи.</p>
          <button
            className="link"
            onClick={() => go({ student: undefined, lesson: undefined, tab })}
          >
            Сбросить
          </button>
        </div>
      )}
      <Segments
        label="Раздел банка"
        value={tab}
        choose={(tab) => go({ tab })}
        options={[
          { id: 'tests', label: 'Тесты' },
          { id: 'cards', label: 'Карточки' },
          { id: 'exam', label: 'ЕГЭ' },
          { id: 'issues', label: 'Выданные' },
        ]}
      />
      {tab === 'issues' ? (
        <Issued />
      ) : tab === 'exam' ? (
        <Exam />
      ) : (
        <Catalog kind={tab === 'cards' ? 'card' : 'test'} />
      )}
    </>
  )
}
export function Assessments() {
  const { params } = useBank()
  const { profile } = useWorkspace()
  return (
    <div className="at-work" data-ui="assessments">
      <Main key={profile.id + params.toString()} />
    </div>
  )
}
