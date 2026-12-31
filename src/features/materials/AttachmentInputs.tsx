import { useState, useRef, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Failure } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'

type Upload = { key: string; title: string; id?: string; file?: File; url?: string; error?: string }

function LibraryPicker({ items, add }: { items: Upload[]; add: (item: Upload) => void }) {
  const { api, profile } = useWorkspace()
  const [search, find] = useState('')
  const [expanded, expand] = useState(false)
  const [offset, setOffset] = useState(0)
  const query = { scope: 'library' as const, search, offset, limit: 21 }
  const library = useQuery({
    enabled: expanded,
    queryKey: ['workspace', 'materials', profile.id, query],
    queryFn: ({ signal }) => api.materials(query, signal),
  })
  return (
    <details onToggle={(event) => expand(event.currentTarget.open)}>
      <summary>Выбрать из библиотеки</summary>
      <label>
        Поиск в библиотеке
        <input
          type="search"
          value={search}
          maxLength={240}
          onChange={(event) => {
            find(event.target.value)
            setOffset(0)
          }}
        />
      </label>
      {library.isError ? (
        <button type="button" className="link" onClick={() => void library.refetch()}>
          Повторить запрос
        </button>
      ) : !library.data ? (
        <p>Загружаем…</p>
      ) : library.data.length ? (
        library.data.slice(0, 20).map((item) => (
          <button
            key={item.id}
            type="button"
            className="btn wide"
            disabled={items.some((row) => row.id === item.id)}
            onClick={() => add({ key: crypto.randomUUID(), id: item.id, title: item.title })}
          >
            {item.title}
          </button>
        ))
      ) : (
        <small>Материалов нет</small>
      )}
      {offset > 0 && (
        <button type="button" className="link" onClick={() => setOffset(offset - 20)}>
          Назад
        </button>
      )}
      {library.data && library.data.length > 20 && (
        <button type="button" className="link" onClick={() => setOffset(offset + 20)}>
          Дальше
        </button>
      )}
    </details>
  )
}

export function useFileQueue(
  initial: { id: string; title: string }[],
  onDirty: (dirty: boolean) => void,
  limit = 5,
) {
  const { api, profile } = useWorkspace()
  const [items, setItems] = useState<Upload[]>(() =>
    initial.map((item) => ({ ...item, key: item.id })),
  )
  const [url, setUrl] = useState('')
  const [uploading, start] = useState(false)
  const upload = useRef<AbortController | null>(null)
  useEffect(() => () => upload.current?.abort(), [])
  async function prepare(accept: (ids: string[]) => Promise<void>) {
    if (uploading || url.trim()) return
    start(true)
    const controller = new AbortController()
    upload.current = controller
    const next = [...items]
    try {
      for (const [index, row] of next.entries()) {
        if (row.id) continue
        try {
          const result = row.file
            ? await (profile.role === 'student' ? api.homework.uploadAnswer : api.uploadMaterial)(
                row.file,
                row.key,
                controller.signal,
              )
            : await api.addLink({ url: row.url! }, row.key, controller.signal)
          if (controller.signal.aborted) return
          next[index] = { ...row, id: result.id, error: undefined }
        } catch (error) {
          if (controller.signal.aborted) return
          next[index] = {
            ...row,
            error:
              error instanceof Failure ? error.message : 'Загрузка прервалась. Повторите отправку.',
          }
        }
        setItems([...next])
      }
      const ids = next.flatMap((row) => (row.id ? [row.id] : []))

      if (ids.length === items.length) await accept(ids)
    } finally {
      if (!controller.signal.aborted) start(false)
    }
  }
  function markChanges(next: Upload[], link: string) {
    onDirty(
      !!link ||
        next.length !== initial.length ||
        next.some((row, index) => row.id !== initial[index]?.id),
    )
  }
  return { items, setItems, url, setUrl, uploading, limit, markChanges, prepare }
}

export function AttachmentInputs({ queue }: { queue: ReturnType<typeof useFileQueue> }) {
  const { profile } = useWorkspace()
  const { items, setItems, url, setUrl, limit, markChanges } = queue
  const [message, setMessage] = useState('')
  function update(next: Upload[], link = url) {
    setItems(next)
    markChanges(next, link)
    setMessage('')
  }
  function files(list: FileList | null) {
    if (!list) return
    if (list.length + items.length > limit) {
      setMessage('Можно выбрать до ' + limit + ' файлов. Выберите меньше файлов.')
      return
    }
    update([
      ...items,
      ...Array.from(list, (file) => ({ file, title: file.name, key: crypto.randomUUID() })),
    ])
  }
  function addLink() {
    const value = url.trim()
    if (!value) return
    update([...items, { key: crypto.randomUUID(), url: value, title: value }], '')
    setUrl('')
  }

  return (
    <>
      {items.map((row) => (
        <div key={row.key} className="material-row" data-ui="prepared-file">
          <strong>{row.title}</strong>
          {row.error && <p role="alert">{row.error}</p>}
          {row.id && <small>Готово к отправке</small>}
          <button
            type="button"
            className="link"
            onClick={() => update(items.filter((item) => item.key !== row.key))}
          >
            Убрать
          </button>
        </div>
      ))}
      {items.length < limit && (
        <>
          <label>
            Загрузить с устройства
            <input
              type="file"
              disabled={!!url.trim()}
              accept=".jpeg,.jpg,.png,.pdf"
              multiple={limit > 1}
              onChange={(e) => {
                files(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
          <small>
            PDF, JPEG и PNG до {profile.role === 'student' ? 5 : 25} МБ
            {limit > 1 ? ' — до пяти вложений' : ''}
          </small>
          {profile.role === 'tutor' && (
            <>
              {' '}
              <label>
                Ссылка
                <input
                  type="url"
                  maxLength={2083}
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value)
                    markChanges(items, e.target.value)
                  }}
                />
              </label>
              <button type="button" className="btn" disabled={!url.trim()} onClick={addLink}>
                Добавить ссылку
              </button>
              {limit > 1 && !url.trim() && (
                <LibraryPicker items={items} add={(row) => update([...items, row])} />
              )}
            </>
          )}
        </>
      )}
      {message && <p role="alert">{message}</p>}

      {url.trim() && <small>Добавьте ссылку или очистите поле.</small>}
    </>
  )
}
