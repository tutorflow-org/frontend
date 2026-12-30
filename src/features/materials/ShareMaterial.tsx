import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { Failure, type Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useSave } from '../../shared/useCommand'
import { Sheet, Notice, useEditorExit } from '../../ui/primitives'

type Upload = { key: string; title: string; id?: string; file?: File; url?: string; error?: string }
type Connection = Models['ConnectionView']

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

export function ShareMaterial({ library, id }: { library: boolean; id: string | null }) {
  const { api, profile, close, students } = useWorkspace()
  const [params] = useSearchParams()
  const selected = library ? null : params.get('student')
  const lesson = library ? null : params.get('lesson')
  const [student, choose] = useState(selected ?? '')
  const recipient = useQuery({
    queryKey: ['workspace', 'student', profile.id, student],
    queryFn: ({ signal }) => api.student(student, signal),
    enabled: !!student,
  })
  const connection = useQuery({
    queryKey: ['workspace', 'connection', profile.id, student],
    queryFn: ({ signal }) => api.connection(student, signal),
    enabled: !!student,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: 15000,
  })
  const source = useQuery({
    queryKey: ['workspace', 'materials', profile.id, { material_id: id }],
    queryFn: ({ signal }) => api.materials({ material_id: id }, signal),
    enabled: !!id && !library,
    staleTime: 0,
  })
  const material = source.data?.[0]
  const unavailable = recipient.data?.archived_at
    ? 'Занятия приостановлены. Материалы не отправлены.'
    : id && (!material || material.deleted)
      ? 'Материал недоступен. Отправка остановлена.'
      : ''
  const exit = useEditorExit(close)
  const [dirty, setDirty] = useState(false)
  return (
    <Sheet
      title={
        library
          ? 'Добавить в библиотеку'
          : lesson
            ? 'Прикрепить материалы'
            : 'Поделиться материалом'
      }
      close={close}
      id="share-material"
      dirty={dirty}
      isLeaving={exit.isLeaving}
    >
      <div className="sheet-body">
        {!library && !selected && (
          <label>
            Ученик
            <select value={student} disabled={dirty} onChange={(e) => choose(e.target.value)}>
              <option value="">Выберите ученика</option>
              {students.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {selected && recipient.data && <h3>{recipient.data.name}</h3>}
        {library ? (
          <Composer onDirty={setDirty} done={exit.saved} />
        ) : (
          student &&
          (recipient.isLoadingError || connection.isLoadingError || source.isLoadingError ? (
            <p role="alert">
              Не удалось проверить получателя и материал. Откройте отправку повторно.
            </p>
          ) : !recipient.data || !connection.data || (id && source.isPending) ? (
            <p role="status">Проверяем получателя…</p>
          ) : unavailable && !dirty ? (
            <p role="alert">{unavailable}</p>
          ) : (
            <Composer
              key={student}
              onDirty={setDirty}
              done={exit.saved}
              target={{ student, lesson, connection: connection.data }}
              initial={material}
              blocked={
                unavailable ||
                (recipient.isError || connection.isError || source.isError
                  ? 'Не удалось повторно проверить отправку. Вложения сохранены в форме. Ждём обновления.'
                  : '')
              }
            />
          ))
        )}
      </div>
    </Sheet>
  )
}

type Target = { student: string; lesson: string | null; connection: Connection }
function Composer({
  target,
  initial,
  blocked,
  onDirty,
  done,
}: {
  target?: Target
  blocked?: string
  initial?: Models['MaterialView']
  onDirty: (value: boolean) => void
  done: () => void
}) {
  const { api, notify } = useWorkspace()
  const save = useSave()
  const [recipient] = useState(() =>
    target?.connection.state === 'connected' ? target.connection.id : null,
  )
  const current = target?.connection.state === 'connected' ? target.connection.id : null
  const [items, setItems] = useState<Upload[]>(() =>
    initial ? [{ key: initial.id, id: initial.id, title: initial.title }] : [],
  )
  const [url, setUrl] = useState('')
  const [message, setMessage] = useState('')
  const [uploading, start] = useState(false)
  const limit = target ? 5 : 1
  const upload = useRef<AbortController | null>(null)
  useEffect(() => () => upload.current?.abort(), [])
  const busy = uploading || save.pending
  function update(next: Upload[], link = url) {
    setItems(next)
    onDirty(!!next.length || !!link)
    setMessage('')
    save.clear()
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
  async function publish() {
    if (busy || blocked || !items.length || url.trim() || recipient !== current) return
    start(true)
    const controller = new AbortController()
    upload.current = controller
    const next = [...items]
    try {
      for (const [index, row] of next.entries()) {
        if (row.id) continue
        try {
          const result = row.file
            ? await api.uploadMaterial(row.file, row.key, controller.signal)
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
      if (ids.length !== items.length || !ids[0]) return
      const action = target
        ? api.sendMaterials({
            student_id: target.student,
            lesson_id: target.lesson,
            connection_id: recipient,
            items: ids,
          })
        : api.updateLibrary(ids[0], { library: true })
      await save.run(action, () => {
        notify(
          !target
            ? 'Материал в библиотеке'
            : target.lesson
              ? 'Материалы прикреплены к занятию'
              : 'Материалы отправлены',
        )
        done()
      })
    } finally {
      if (!controller.signal.aborted) start(false)
    }
  }
  if (target && !target.lesson && !recipient)
    return <p>Для прямой отправки нужно подключить аккаунт ученика.</p>
  return (
    <>
      {target && (
        <p>
          {recipient
            ? 'Получатель · ' + target.connection.student_name
            : 'Привязки пока нет. Если ученик подключится до окончания занятия, он получит доступ к материалам.'}
        </p>
      )}
      {blocked && <p role="alert">{blocked}</p>}
      {recipient !== current && (
        <p role="alert">Подключение изменилось. Откройте отправку заново и проверьте получателя.</p>
      )}
      <fieldset className="form-fields" disabled={busy}>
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
                multiple={!!target}
                onChange={(e) => {
                  files(e.target.files)
                  e.target.value = ''
                }}
              />
            </label>
            <small>PDF, JPEG и PNG до 25 МБ{target ? ' · до пяти вложений' : ''}</small>
            <label>
              Ссылка
              <input
                type="url"
                maxLength={2083}
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value)
                  onDirty(!!items.length || !!e.target.value)
                }}
              />
            </label>
            <button type="button" className="btn" disabled={!url.trim()} onClick={addLink}>
              Добавить ссылку
            </button>
            {target && !url.trim() && (
              <LibraryPicker items={items} add={(row) => update([...items, row])} />
            )}
          </>
        )}
        {message && <p role="alert">{message}</p>}
        <Notice error={save.error} retryOriginal={save.retryOriginal} />
        {url.trim() && <small>Добавьте ссылку или очистите поле.</small>}
        <button
          className="btn dark"
          disabled={!!blocked || !items.length || !!url.trim() || recipient !== current}
          onClick={() => void publish()}
        >
          {uploading
            ? 'Сохраняем…'
            : target
              ? target.lesson
                ? 'Прикрепить к занятию'
                : 'Отправить'
              : 'Сохранить в библиотеке'}
        </button>
      </fieldset>
    </>
  )
}
