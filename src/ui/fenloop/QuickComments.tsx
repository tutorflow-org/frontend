import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Action } from './Controls'
import './learning.css'

const defaults = [
  'Проверь знак в ответе.',
  'Покажи промежуточные шаги.',
  'Верно, хороший ход решения!',
]
function load(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (Array.isArray(saved) && saved.every((v: unknown) => typeof v === 'string')) return saved
  } catch {
    return defaults
  }
  return defaults
}
export function QuickComments({ owner, insert }: { owner: string; insert: (s: string) => void }) {
  const key = 'fenloop.review.comments.' + owner
  const [values, set] = useState(() => load(key))
  const [text, edit] = useState('')
  const [error, fail] = useState('')
  function store(next: string[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      set(next)
      edit('')
      fail('')
    } catch {
      fail('Браузер не разрешил сохранить шаблоны.')
    }
  }
  return (
    <details className="fl-quick">
      <summary>Быстрые комментарии</summary>
      <p>Шаблоны в этом браузере. Не добавляйте личные данные.</p>
      {values.map((v, i) => (
        <div className="fl-template" key={v}>
          <button type="button" className="fl-template-text" onClick={() => insert(v)}>
            {v}
          </button>
          <Action
            variant="plain"
            className="fl-square"
            aria-label={'Удалить шаблон ' + (i + 1)}
            onClick={() => store(values.filter((t) => t !== v))}
          >
            <Trash2 />
          </Action>
        </div>
      ))}
      <div className="fl-template fl-field">
        <input
          aria-label="Новый шаблон"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (text.trim() && !values.includes(text.trim())) store([...values, text.trim()])
            }
          }}
          placeholder="Новый шаблон"
          maxLength={300}
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
        <Action
          variant="outline"
          disabled={!text.trim() || values.includes(text.trim())}
          onClick={() => store([...values, text.trim()])}
        >
          <Plus /> Сохранить
        </Action>
      </div>
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
