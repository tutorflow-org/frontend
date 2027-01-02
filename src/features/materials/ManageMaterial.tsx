import { useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BookmarkMinus, BookmarkPlus, Check, ChevronRight, PenLine, Trash2 } from 'lucide-react'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useSave } from '../../shared/useCommand'
import { Confirm, Notice, Sheet, useEditorExit } from '../../ui/primitives'
import { History, MaterialName } from './DeliveryHistory'

type Removal = Models['MaterialRemoval']
type Confirmed = { title: string; body: string; request?: Removal }

export function ManageMaterial({ id }: { id: string }) {
  const { api, profile, close, notify, zone } = useWorkspace()
  const save = useSave()
  const exit = useEditorExit(close)
  const detail = useQuery({
    queryKey: ['workspace', 'materials', profile.id, { material_id: id }],
    queryFn: ({ signal }) => api.materials({ material_id: id }, signal),
    staleTime: 0,
    gcTime: 0,
  })
  const item = detail.data?.[0]
  const deleteHint = useId()
  const libraryHint = useId()
  const renameButton = useRef<HTMLButtonElement>(null)
  const [title, rename] = useState<string>()
  const editing = title !== undefined
  const [confirm, ask] = useState<Confirmed>()
  const assigned = item?.uses.some((use) => use.homework_id && !use.closed)
  const active = item?.uses.filter((use) => !use.closed && !use.homework_id) ?? []
  const recipients = new Map(
    active
      .filter((use) => use.student_id && use.sent_at)
      .map((use) => [use.student_id!, use.student_name]),
  )
  function done() {
    notify('Материал обновлён')
    exit.saved()
  }
  function apply(action: Confirmed) {
    ask(undefined)
    if (action.request) void save.run(api.removeMaterial(id, action.request), done)
    else void save.run(api.updateLibrary(id, { library: false }), done)
  }
  return (
    <Sheet
      title="Управление материалом"
      id="material"
      close={close}
      isLeaving={exit.isLeaving}
      dirty={title !== undefined && title !== item?.title}
    >
      <div className="sheet-body mt-management">
        {detail.isError ? (
          <button className="btn" onClick={() => void detail.refetch()}>
            Повторить загрузку
          </button>
        ) : detail.isPending ? (
          <p role="status">Загружаем…</p>
        ) : !item || item.deleted ? (
          <p>Материал недоступен</p>
        ) : (
          <>
            <fieldset className="form-fields" disabled={save.pending}>
              {editing ? (
                <form
                  className="mt-editor"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const name = title.trim()
                    if (!name || (item.library && name === item.title)) return
                    void save.run(api.updateLibrary(id, { library: true, title: name }), done)
                  }}
                >
                  <label>
                    Название в библиотеке
                    <input
                      autoFocus
                      maxLength={240}
                      required
                      value={title}
                      onChange={(event) => rename(event.target.value)}
                    />
                  </label>
                  <div>
                    <button
                      className="btn"
                      type="button"
                      onClick={() => {
                        rename(undefined)
                        requestAnimationFrame(() => renameButton.current?.focus())
                      }}
                    >
                      Отмена
                    </button>
                    <button
                      className="btn dark"
                      disabled={!title.trim() || (item.library && title.trim() === item.title)}
                    >
                      <Check aria-hidden />
                      {item.library ? 'Сохранить название' : 'Добавить в библиотеку'}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="mt-preview">
                    <MaterialName item={item} />
                    <button
                      ref={renameButton}
                      className="icon-btn"
                      type="button"
                      title="Изменить название в библиотеке"
                      aria-label="Изменить название в библиотеке"
                      onClick={() => rename(item.title)}
                    >
                      <PenLine size={18} aria-hidden />
                    </button>
                  </div>
                  <button
                    className="mt-option"
                    type="button"
                    aria-label={item.library ? 'Убрать из библиотеки' : 'Добавить в библиотеку'}
                    aria-describedby={libraryHint}
                    onClick={() =>
                      item.library
                        ? ask({
                            title: 'Убрать из библиотеки?',
                            body: 'Материал исчезнет из библиотеки. У тех, кто уже его получил, доступ сохранится.',
                          })
                        : void save.run(api.updateLibrary(id, { library: true }), done)
                    }
                  >
                    {item.library ? <BookmarkMinus aria-hidden /> : <BookmarkPlus aria-hidden />}
                    <span>
                      {item.library ? 'Убрать из библиотеки' : 'Добавить в библиотеку'}
                      <small id={libraryHint}>
                        {item.library
                          ? item.uses.length
                            ? 'Доступ учеников сохранится.'
                            : 'Материал исчезнет из списка для отправки.'
                          : 'Можно будет выбрать его для других занятий.'}
                      </small>
                    </span>
                    <ChevronRight size={18} aria-hidden />
                  </button>
                </>
              )}
            </fieldset>
            <fieldset className="form-fields" disabled={save.pending || editing}>
              {!!item.uses.length && (
                <section className="mt-access">
                  <h3>
                    История отправок <span>{item.uses.length}</span>
                  </h3>
                  <History
                    item={item}
                    action={(entry) => {
                      if (entry.homework_id || entry.closed) return null
                      const label = entry.lesson_id ? 'Открепить от занятия' : 'Закрыть передачу'
                      const at = entry.starts_at ?? entry.sent_at
                      const date = at
                        ? ', ' +
                          new Date(at).toLocaleString('ru-RU', {
                            timeZone: zone,
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })
                        : ''
                      return (
                        <button
                          type="button"
                          className="mt-revoke"
                          aria-label={label + ' — ' + entry.student_name + date}
                          onClick={() =>
                            ask({
                              title: entry.lesson_id
                                ? 'Открепить от занятия?'
                                : 'Закрыть одну передачу?',
                              body:
                                'Получатель — ' +
                                entry.student_name +
                                date +
                                '. Остальные места использования сохранятся.',
                              request: { scope: 'one', uses: [entry.id] },
                            })
                          }
                        >
                          {entry.lesson_id ? 'Открепить' : 'Закрыть передачу'}
                        </button>
                      )
                    }}
                  />
                  {[...recipients].map(([student_id, name]) => {
                    const uses = active
                      .filter((use) => use.student_id === student_id)
                      .map((use) => use.id)
                    if (uses.length < 2) return null
                    return (
                      <button
                        className="link danger"
                        key={student_id}
                        onClick={() =>
                          ask({
                            title: 'Закрыть доступ в уроках и отправках?',
                            body:
                              name +
                              ' потеряет доступ к материалу через занятия и прямые отправки.' +
                              ' Всего передач и вложений — ' +
                              uses.length +
                              '. Другие ученики сохранят доступ.',
                            request: { scope: 'student', student_id, uses },
                          })
                        }
                      >
                        Закрыть доступ в уроках и отправках — {name}
                      </button>
                    )
                  })}
                </section>
              )}
              <button
                type="button"
                disabled={assigned}
                className="mt-option danger"
                aria-label="Удалить везде"
                aria-describedby={deleteHint}
                onClick={() =>
                  ask({
                    title: 'Удалить везде?',
                    body:
                      'Материал «' +
                      item.title +
                      '» будет удалён без возможности восстановления.' +
                      (active.length ? ' Всего передач и вложений — ' + active.length + '.' : '') +
                      ' Скачанные копии останутся у получателей.',
                    request: { scope: 'everywhere', uses: active.map((use) => use.id) },
                  })
                }
              >
                <Trash2 aria-hidden />
                <span>
                  Удалить везде
                  <small id={deleteHint}>
                    {assigned
                      ? 'Материал прикреплён к заданию, поэтому его нельзя удалить.'
                      : active.length
                        ? 'Ученики потеряют доступ. Скачанные копии останутся.'
                        : 'Восстановить материал не получится.'}
                  </small>
                </span>
                <ChevronRight size={18} aria-hidden />
              </button>
            </fieldset>
            <Notice error={save.error} retryOriginal={save.retryOriginal} />
            {save.error?.code === 'material_changed' && (
              <button
                className="btn dark"
                disabled={detail.isFetching}
                onClick={() => {
                  save.clear()
                  void detail.refetch()
                }}
              >
                Проверить изменения
              </button>
            )}
            {confirm && (
              <Confirm
                title={confirm.title}
                body={confirm.body}
                ok="Подтвердить"
                onYes={() => apply(confirm)}
                onNo={() => ask(undefined)}
              />
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}
