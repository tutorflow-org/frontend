import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { useSave } from '../../shared/useCommand'
import { Sheet, Notice, useEditorExit } from '../../ui/primitives'

import { AttachmentInputs, useFileQueue } from './AttachmentInputs'
type Connection = Models['ConnectionView']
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
  const queue = useFileQueue(
    initial ? [initial] : [],
    (dirty) => {
      onDirty(dirty)
      save.clear()
    },
    target ? 5 : 1,
  )
  const { items, url, uploading } = queue
  const busy = uploading || save.pending
  async function publish() {
    if (busy || blocked || !items.length || url.trim() || recipient !== current) return
    await queue.prepare(async (ids) => {
      if (!ids[0]) return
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
    })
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
        <AttachmentInputs queue={queue} />
        <Notice error={save.error} retryOriginal={save.retryOriginal} />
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
