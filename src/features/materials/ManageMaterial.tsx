import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useSave } from '../../shared/useCommand'
import { Confirm, Notice, Sheet, useEditorExit } from '../../ui/primitives'
import { History } from './Materials'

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
  const [title, rename] = useState<string>()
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
      <div className="sheet-body">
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
            <h3>{item.title}</h3>
            <History item={item} />
            {assigned && (
              <p>
                Материал используется в задании. Закрытие доступа в занятиях и прямых отправках не
                меняет выданное задание.
              </p>
            )}
            <fieldset className="form-fields" disabled={save.pending}>
              <label>
                Название в библиотеке
                <input
                  maxLength={240}
                  value={title ?? item.title}
                  onChange={(event) => rename(event.target.value)}
                />
              </label>
              <button
                className="btn"
                onClick={() =>
                  void save.run(
                    api.updateLibrary(id, { library: true, title: title?.trim() || undefined }),
                    done,
                  )
                }
              >
                {item.library ? 'Сохранить название' : 'Добавить в библиотеку'}
              </button>
              {item.library && (
                <button
                  className="link"
                  onClick={() =>
                    ask({
                      title: 'Убрать из библиотеки?',
                      body: 'Переданные материалы останутся у получателей.',
                    })
                  }
                >
                  Убрать из библиотеки
                </button>
              )}
              {active.map((use) => (
                <button
                  key={use.id}
                  className="link"
                  onClick={() =>
                    ask({
                      title: use.lesson_id ? 'Открепить от занятия?' : 'Закрыть одну передачу?',
                      body:
                        'Будет закрыта одна передача для ' +
                        use.student_name +
                        '. Остальные места использования сохранятся.',
                      request: { scope: 'one', uses: [use.id] },
                    })
                  }
                >
                  {use.lesson_id ? 'Открепить от занятия' : 'Закрыть передачу'} — {use.student_name}{' '}
                  ·{' '}
                  {new Date(use.starts_at ?? use.sent_at ?? '').toLocaleString('ru-RU', {
                    timeZone: zone,
                  })}
                </button>
              ))}
              {[...recipients].map(([student_id, name]) => {
                const uses = active
                  .filter((use) => use.student_id === student_id)
                  .map((use) => use.id)
                return (
                  <button
                    className="link danger"
                    key={student_id}
                    onClick={() =>
                      ask({
                        title: 'Закрыть доступ в уроках и отправках?',
                        body:
                          name +
                          ' — затронуто передач и вложений: ' +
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
              <button
                disabled={assigned}
                className="btn danger"
                onClick={() =>
                  ask({
                    title: 'Удалить везде?',
                    body:
                      'Будет удалён материал «' +
                      item.title +
                      '». Затронуто передач и вложений: ' +
                      active.length +
                      '. Скачанные копии останутся у получателей.',
                    request: { scope: 'everywhere', uses: active.map((use) => use.id) },
                  })
                }
              >
                Удалить везде
              </button>
            </fieldset>
            <Notice error={save.error} retryOriginal={save.retryOriginal} />
            {save.error?.code === 'material_changed' && (
              <button
                className="btn"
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
