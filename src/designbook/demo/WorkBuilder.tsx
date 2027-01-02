import { useBook } from '../state'
import { variantTasks } from './variants'
import { TaskMaterial, TaskList } from './TaskMaterial'
import { uid } from './store'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download as DownloadIcon,
  Plus,
  X,
} from 'lucide-react'
import { Heading } from '../../ui/primitives'
import { Loupe } from '../../ui/fenloop/Marks'
import { Segments } from '../../ui/fenloop/Controls'
import RichText from '../../ui/fenloop/RichText'
import { findQuestion, questions, type Question } from '../study'
import { norm } from '../Teaching'
import {
  bankLinks,
  blankTemplate,
  formats,
  questionCount,
  sampleById,
  samples,
  subjects,
  type Exam,
  type Format,
  type Template,
} from './exam'
import { RevealChoice } from './Issue'
import { downloadSheet } from './worksheet'
import {
  itemLimit,
  itemLimitNotice,
  shelfPath,
  templateLimitNotice,
  useTemplates,
} from './useTemplates'

export function Prompt({ question: q, compact = true }: { question: Question; compact?: boolean }) {
  if (q.original) return <TaskMaterial q={q} />
  return (
    <div className="ex-prompt">
      <TaskMaterial q={q} compact={compact} />
      <RichText value={q.stem} />
      <TaskList q={q} />
      {q.options && (
        <div className="ex-options">
          {q.options.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
      )}
    </div>
  )
}
export function SearchBox({
  value,
  change,
  label,
}: {
  value: string
  change: (s: string) => void
  label: string
}) {
  return (
    <label className="ex-search">
      <Loupe size={19} />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  )
}
export function WorkItems({
  items,
  update,
}: {
  items: number[]
  update?: (items: number[]) => void
}) {
  function move(i: number, direction: number) {
    const next = items.slice()
    next.splice(i, 1)
    next.splice(i + direction, 0, items[i]!)
    update?.(next)
  }
  return (
    <div className="ex-items">
      {items.map((id, i) => {
        const sample = sampleById.get(id)
        const q = findQuestion(id)
        return (
          <section key={i + '-' + id} className="ex-item">
            <div className="ex-line">
              <strong>
                {i + 1}. {q.topic}
                {update && sample && (
                  <small>
                    {' '}
                    {sample.exam} № {sample.position}
                  </small>
                )}
                {items.indexOf(id) !== i && <small> (повтор)</small>}
              </strong>
              {update && (
                <div className="ex-controls">
                  <button
                    aria-label={'Поднять задание ' + (i + 1)}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ChevronUp />
                  </button>
                  <button
                    aria-label={'Опустить задание ' + (i + 1)}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ChevronDown />
                  </button>
                  <button
                    aria-label={'Убрать задание ' + (i + 1)}
                    onClick={() => update(items.filter((_, k) => k !== i))}
                  >
                    <X />
                  </button>
                </div>
              )}
            </div>
            {!update && sample && (
              <small>
                {sample.exam} № {sample.position}, {sample.subject}
              </small>
            )}
            <Prompt question={q} />
            <details>
              <summary>{q.written ? 'Для проверки' : 'Ответ'}</summary>
              {q.correct.join(', ')}
            </details>
          </section>
        )
      })}
    </div>
  )
}
export function Download({ work }: { work: Template }) {
  const { notify } = useBook()
  const content = work.items.map(findQuestion)
  const download = (keys = false) =>
    downloadSheet(work.title, content, keys).catch(() =>
      notify('PDF недоступен. Проверьте исходные материалы и разрешение на печать.'),
    )
  return (
    <div className="ex-download">
      <button className="btn" onClick={() => download()}>
        <DownloadIcon />
        Лист PDF
      </button>
      <button className="btn" onClick={() => download(true)}>
        Ключи PDF
      </button>
    </div>
  )
}
const choices = [
  { id: 'samples', label: 'Примеры' },
  { id: 'official', label: 'ФИПИ' },
  { id: 'local', label: 'Базовые' },
] as const
const formatChoices = (Object.keys(formats) as Format[]).map((id) => ({
  id,
  label: id === 'paper' ? 'Лист PDF' : formats[id],
}))
export function WorkBuilder() {
  const { list, full, put, finish } = useTemplates()
  const [params, navigate] = useSearchParams()
  const [fresh] = useState(uid)
  const key = params.get('draft') ?? fresh
  const existing = list.find((w) => w.id === key)
  const draft = existing ?? blankTemplate(key)
  const { title, items, exam, subject, position, format } = draft
  const [query, search] = useState('')
  const [source, pick] = useState<(typeof choices)[number]['id']>('samples')
  const [side, focus] = useState<'questions' | 'draft'>('questions')
  const [count, display] = useState(6)
  if (existing?.ready || (!existing && (key !== fresh || full)))
    return (
      <section className="card ex-box">
        <h2>{existing ? 'Работа сохранена' : 'Черновик недоступен'}</h2>
        {!existing && full && <p>{templateLimitNotice}</p>}
        <Link className="link" to={existing ? shelfPath(key) : '/tutor/bank'}>
          К банку заданий
        </Link>
      </section>
    )
  const patch = (fields: Partial<Template>) => {
    if (!put({ ...draft, ...fields })) return
    if (!params.has('draft')) navigate({ draft: key }, { replace: true, preventScrollReset: true })
  }
  const group = [...samples, ...variantTasks].filter(
    (q) =>
      q.exam === exam &&
      q.subject === subject &&
      Boolean('original' in q && q.original) === (source === 'official'),
  )
  const nums = [...new Set(group.map((q) => q.position))].sort((a, b) => a - b)
  const selected = position && nums.includes(position) ? position : undefined
  const options =
    source === 'local' ? questions : group.filter((q) => !selected || selected === q.position)
  const filtered = options.filter((q) => norm(q.topic + ' ' + q.stem).includes(norm(query)))
  const atLimit = items.length >= itemLimit
  const valid = !!items.length && items.length <= itemLimit && !!title.trim()
  function reset() {
    search('')
    display(6)
  }
  function change(e: Exam, s: string) {
    reset()
    patch({ exam: e, subject: s, position: undefined })
  }
  return (
    <>
      <Heading
        title="Сборка работы"
        action={
          <Link className="btn" to="/tutor/bank">
            Мои работы
          </Link>
        }
      />
      <div className="ex-mobile-switch">
        <Segments
          label="Этап сборки"
          value={side}
          choose={(pane) => {
            focus(pane)
            window.scrollTo(0, 0)
          }}
          options={[
            { id: 'questions', label: 'Подбор заданий' },
            { id: 'draft', label: 'Черновик (' + items.length + ')' },
          ]}
        />
      </div>
      <div className="ex-grid ex-build" data-pane={side}>
        <section className="card ex-box ex-search-pane">
          <div className="ex-line">
            <h2>Подбор заданий</h2>
            <Segments
              label="Источник"
              value={source}
              choose={(s) => {
                pick(s)
                reset()
              }}
              options={choices}
            />
          </div>
          {source !== 'local' && (
            <>
              <div className="ex-filters">
                <Segments
                  label="Экзамен"
                  value={exam}
                  choose={(e) => change(e, subject === 'Русский язык' ? subject : subjects[e][0]!)}
                  options={[
                    { id: 'ЕГЭ', label: 'ЕГЭ' },
                    { id: 'ОГЭ', label: 'ОГЭ' },
                  ]}
                />
                <select
                  aria-label="Предмет"
                  value={subject}
                  onChange={(e) => change(exam, e.target.value)}
                >
                  {subjects[exam].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="ex-nums" role="group" aria-label="Номер задания">
                <span>Номер</span>
                {[undefined, ...nums].map((n) => (
                  <button
                    key={n ?? 'all'}
                    aria-pressed={selected === n}
                    aria-label={n ? 'Задание № ' + n : 'Все номера'}
                    onClick={() => {
                      patch({ position: n })
                      reset()
                    }}
                  >
                    {n ?? 'Все'}
                  </button>
                ))}
              </div>
            </>
          )}
          {source === 'official' && !group.length ? (
            <div className="ex-message">
              <h3>Оригиналы пока не подключены</h3>
              <p>
                {exam}, {subject}
                {selected ? ', № ' + selected : ''}. Для этой подборки ещё нет проверенных
                материалов ФИПИ.
              </p>
              <a href={bankLinks[exam]} target="_blank" rel="noreferrer" className="link">
                Открыть банк {exam} на сайте ФИПИ <ArrowUpRight size={18} />
              </a>
              <button className="btn" onClick={() => pick('samples')}>
                Перейти к учебным примерам
              </button>
            </div>
          ) : (
            <>
              <SearchBox
                label="Тема или текст задания"
                value={query}
                change={(s) => {
                  search(s)
                  display(6)
                }}
              />
              <div className="ex-line ex-source">
                <small>
                  {source === 'local'
                    ? 'Базовые упражнения Fenloop'
                    : source === 'official'
                      ? 'ФИПИ'
                      : 'Учебные примеры Fenloop'}
                </small>
                <small>{questionCount(filtered.length)}</small>
              </div>
              {atLimit && (
                <p className="ex-explain" role="status">
                  {itemLimitNotice}
                </p>
              )}
              <div className="ex-results">
                {filtered.slice(0, count).map((q) => {
                  const n = items.filter((id) => id === q.id).length
                  const sample = sampleById.get(q.id)
                  return (
                    <article className="ex-question" key={q.id}>
                      <div className="ex-line">
                        <strong>
                          {sample ? '№ ' + sample.position + '  /  ' : ''}
                          {q.topic}
                        </strong>
                        {n > 0 && (
                          <small className="ex-added">
                            <Check size={16} />В черновике{n > 1 ? ' × ' + n : ''}
                          </small>
                        )}
                      </div>
                      <Prompt question={q} />
                      <div className="ex-line">
                        <details>
                          <summary>{q.written ? 'Для проверки' : 'Ответ'}</summary>
                          {q.correct.join(', ')}
                        </details>
                        <button
                          className="ex-add"
                          disabled={atLimit}
                          title={atLimit ? itemLimitNotice : undefined}
                          onClick={() => patch({ items: [...items, q.id] })}
                        >
                          <Plus size={17} />
                          {n ? 'Ещё раз' : 'Добавить'}
                        </button>
                      </div>
                    </article>
                  )
                })}
                {!filtered.length && (
                  <div className="ex-message">
                    Совпадений нет
                    <button className="link" onClick={reset}>
                      Сбросить поиск
                    </button>
                  </div>
                )}
                {filtered.length > count && (
                  <button className="btn" onClick={() => display(count + 6)}>
                    Показать ещё
                  </button>
                )}
              </div>
            </>
          )}
        </section>
        <section className="card ex-box ex-draft">
          <div className="ex-line">
            <h2>
              Черновик <span className="ex-count">{items.length}</span>
            </h2>
            {existing && (
              <small className="ex-added">
                <Check size={17} />
                Сохранено
              </small>
            )}
          </div>
          <label>
            Название работы
            <input
              value={title}
              maxLength={70}
              onChange={(e) => patch({ title: e.target.value })}
              placeholder="Например, уравнения"
            />
          </label>
          <Segments
            label="Формат работы"
            value={format}
            choose={(f) => patch({ format: f })}
            options={formatChoices}
          />
          {format === 'test' ? (
            <RevealChoice value={draft.reveal} onChange={(reveal) => patch({ reveal })} />
          ) : (
            <p className="ex-explain">
              {format === 'practice'
                ? 'Мгновенная проверка и повторные попытки без оценки.'
                : 'Ученик получит лист для печати. Ключи можно скачать отдельно.'}
            </p>
          )}
          {format === 'test' && draft.reveal === 'instant' && (
            <small>После показа ключа ответ изменить нельзя.</small>
          )}
          {items.length ? (
            <WorkItems items={items} update={(items) => patch({ items })} />
          ) : (
            <div className="ex-blank">
              <b>Добавьте первое задание</b>
              <p>Здесь появятся условия целиком. Их можно будет переставить или убрать.</p>
            </div>
          )}
          <div className="ex-save">
            {items.length > 0 && !title.trim() && (
              <small>Введите название, чтобы сохранить работу.</small>
            )}
            <button className="btn dark" disabled={!valid} onClick={() => finish(draft)}>
              Сохранить в банк
            </button>
          </div>
        </section>
      </div>
    </>
  )
}
