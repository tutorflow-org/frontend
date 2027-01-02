import { useState } from 'react'
import { ArrowUpRight, Bookmark, Download, Check } from 'lucide-react'
import { useBook } from '../state'
import { library, toggleIndex } from '../study'
import RichText from '../../ui/fenloop/RichText'
import { SubjectMark } from './StudentTasks'

type Note = (typeof library)[number]
function Favorite({ note: m }: { note: Note }) {
  const { study } = useBook()
  const saved = study.favorites.includes(m.id)
  return (
    <button
      className="qa-download"
      aria-label={'В избранное — ' + m.title}
      title={saved ? 'Убрать из избранного' : 'В избранное'}
      aria-pressed={saved}
      onClick={() => study.favorite((list) => toggleIndex(list, m.id))}
    >
      <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} />
    </button>
  )
}

export function MaterialContent({ note: m, inline = false }: { note: Note; inline?: boolean }) {
  const { study, show } = useBook()
  const work = study.personal.find((s) => s.id === m.work && !s.assignment)
  const fresh = !study.opened.includes(m.id)
  return (
    <div className="qa-article">
      <div className="qa-article-head">
        <span>
          {m.subject}, {m.kind.toLowerCase()}
        </span>
        <div>
          {!inline && <Favorite note={m} />}
          <a
            className="qa-download"
            href={'data:text/markdown;charset=utf-8,' + encodeURIComponent(m.content)}
            download={m.title + '.md'}
            aria-label="Скачать конспект в Markdown"
            title="Скачать в Markdown"
          >
            <Download size={19} />
          </a>
        </div>
      </div>
      {inline && <h2>{m.title}</h2>}
      <span className="qa-sender">
        {m.author}, {m.date.toLocaleLowerCase('ru')}
      </span>
      <RichText value={m.content} />
      {(work || (inline && fresh)) && (
        <div className="qa-article-foot">
          {work && (
            <button
              className="link"
              onClick={() => {
                if (fresh) study.read((old) => (old.includes(m.id) ? old : [...old, m.id]))
                show({ kind: 'quiz', id: work.id })
              }}
            >
              {work.title} <ArrowUpRight size={17} />
            </button>
          )}
          {inline && fresh && (
            <button
              onClick={() => study.read((old) => (old.includes(m.id) ? old : [...old, m.id]))}
            >
              <Check size={17} />
              Отметить прочитанным
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function Notes({ rows, unreadOnly }: { rows: Note[]; unreadOnly: boolean }) {
  const { show, study } = useBook()
  const [selected, select] = useState<number>()
  const current = rows.find((m) => m.id === selected) ?? rows[0]
  if (!current) return null
  return (
    <div className="qa-notes">
      <div className="qa-index">
        {rows.map((m) => (
          <div className="qa-note" key={m.id} data-current={m.id === current.id}>
            <button
              onClick={() => {
                select(m.id)
                study.read((old) => (old.includes(m.id) ? old : [...old, m.id]))
                if (unreadOnly || window.matchMedia('(max-width: 900px)').matches)
                  show({ kind: 'read', id: m.id })
              }}
            >
              <SubjectMark subject={m.subject} />
              <span>
                <strong>{m.title}</strong>
                {!study.opened.includes(m.id) && <span className="qa-fresh">Новое</span>}
                <small>
                  {m.author}, {m.date.toLocaleLowerCase('ru')}
                </small>
              </span>
            </button>
            <Favorite note={m} />
          </div>
        ))}
      </div>
      <article key={current.id} className="qa-preview" aria-label="Предпросмотр материала">
        <MaterialContent inline note={current} />
      </article>
    </div>
  )
}
