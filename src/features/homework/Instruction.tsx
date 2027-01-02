import { RecipientPicker } from '../../ui/RecipientPicker'
import { DeadlineField } from '../../ui/DeadlineField'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import type { Models } from '../../api/client'
import { ChoiceMenu } from '../../designbook/demo/ChoiceMenu'
import { useWorkspace } from '../../shared/workspace'
import { useSave } from '../../shared/useCommand'
import { Sheet, Notice, useEditorExit } from '../../ui/primitives'
import { AttachmentInputs, useFileQueue } from '../materials/AttachmentInputs'
import { deadline, type Work } from './summary'

export function Instruction({ work }: { work?: Work }) {
  const { api, students, profile, close, notify, zone } = useWorkspace()
  const [params] = useSearchParams()
  const selected = params.get('student')
  const lesson = params.get('lesson')
  const [filesDirty, markFiles] = useState(false)
  const queue = useFileQueue(
    work?.files.map((id, i) => ({ id, title: 'Вложение ' + (i + 1) })) ?? [],
    markFiles,
  )
  const save = useSave()
  const exit = useEditorExit(close)
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { isDirty, errors },
  } = useForm({
    defaultValues: {
      student: selected ?? '',
      title: work?.title ?? '',
      instruction: work?.instruction ?? '',
      due: '',
      completion: 'solution' as Models['IssueHomework']['completion'],
      grading: 'pass' as NonNullable<Models['IssueHomework']['grading']>,
      maximum: '',
    },
  })
  const [student, completion, grading] = useWatch({
    control,
    name: ['student', 'completion', 'grading'],
  })
  const connection = useQuery({
    queryKey: ['workspace', 'connection', profile.id, student],
    queryFn: ({ signal }) => api.connection(student, signal),
    enabled: !work && !!student,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const busy = save.pending || queue.uploading
  const recipient = connection.data?.state === 'connected' ? connection.data.id : null
  const submit = handleSubmit(async (data) => {
    if (busy || (!work && (!connection.data || connection.isError))) return
    let due_at
    try {
      due_at = deadline(data.due, zone)
    } catch {
      setError('due', { message: 'Проверьте дату и время сдачи.' })
      return
    }
    await queue.prepare(async (files) => {
      const content = { title: data.title, instruction: data.instruction, files }
      const grading = data.completion === 'check' ? 'auto' : data.grading
      const request = work
        ? api.homework.change(work.id, {
            kind: 'updateHomework',
            body: { ...content, version: work.version },
          })
        : api.homework.assign({
            ...content,
            completion: data.completion,
            grading,
            maximum: grading === 'points' ? data.maximum : null,
            due_at,
            lesson_id: lesson,
            recipients: [{ student_id: data.student, connection_id: recipient }],
          })
      await save.run(request, () => {
        notify(work ? 'Условие изменено' : 'Задание выдано')
        exit.saved()
      })
    })
  })
  return (
    <Sheet
      title={work ? 'Изменить условие' : 'Новое задание'}
      id="instruction"
      dirty={isDirty || filesDirty}
      close={close}
      isLeaving={exit.isLeaving}
    >
      <form className="stack sheet-body" onSubmit={submit}>
        <fieldset className="form-fields" disabled={busy}>
          {!work && (
            <>
              {selected ? (
                <strong>{students.find((s) => s.id === selected)?.name}</strong>
              ) : (
                <Controller
                  control={control}
                  name="student"
                  rules={{ required: true }}
                  render={({ field }) => (
                    <RecipientPicker
                      value={field.value}
                      onChange={field.onChange}
                      disabled={filesDirty && !!student}
                    />
                  )}
                />
              )}
              {student &&
                (connection.isError ? (
                  <button type="button" className="link" onClick={() => void connection.refetch()}>
                    Повторить проверку подключения
                  </button>
                ) : (
                  connection.data && (
                    <small>
                      {recipient
                        ? 'Получит ' + connection.data.student_name
                        : 'Ученик пока не подключён. При первом подключении он увидит задание, если оно ещё не проверено, не отменено и срок сдачи не истёк.'}
                    </small>
                  )
                ))}
            </>
          )}
          <label>
            Название задания
            <input {...register('title')} maxLength={200} required />
          </label>
          <label>
            Условие
            <textarea
              {...register('instruction')}
              rows={4}
              maxLength={20000}
              required={!queue.items.length}
            />
          </label>
          <AttachmentInputs queue={queue} />
          {!work && (
            <>
              <Controller
                name="completion"
                control={control}
                render={({ field }) => (
                  <ChoiceMenu
                    label="Как сдать"
                    value={field.value}
                    onChange={field.onChange}
                    options={[
                      {
                        id: 'solution',
                        label: 'Прислать решение',
                        detail: 'Ответ текстом или файлом',
                      },
                      {
                        id: 'check',
                        label: 'Достаточно отметки',
                        detail: 'Ученик нажмёт «Выполнено» и получит зачёт',
                      },
                    ]}
                  />
                )}
              />
              {completion === 'solution' && (
                <>
                  <Controller
                    name="grading"
                    control={control}
                    render={({ field }) => (
                      <ChoiceMenu
                        label="Проверка"
                        value={field.value}
                        onChange={field.onChange}
                        options={[
                          { id: 'pass', label: 'Зачёт', detail: 'Вы решаете, зачесть ли работу' },
                          {
                            id: 'points',
                            label: 'Баллы',
                            detail: 'Вы задаёте максимум, шаг — 0,5 балла',
                          },
                          {
                            id: 'mark',
                            label: 'Оценка от 1 до 5',
                            detail: 'Вы ставите оценку за решение',
                          },
                          {
                            id: 'auto',
                            label: 'Автоматический зачёт',
                            detail: 'Сразу после отправки решения',
                          },
                        ]}
                      />
                    )}
                  />
                  {grading === 'points' && (
                    <label>
                      Максимум баллов
                      <input type="number" step="0.5" min="0.5" required {...register('maximum')} />
                    </label>
                  )}
                </>
              )}
              <Controller
                control={control}
                name="due"
                render={({ field }) => (
                  <DeadlineField value={field.value} onChange={field.onChange} />
                )}
              />
              {errors.due && <p role="alert">{errors.due.message}</p>}
            </>
          )}
          <Notice error={save.error} retryOriginal={save.retryOriginal} />
          <button
            className="btn dark"
            type="submit"
            disabled={!!queue.url.trim() || (!work && (!connection.data || connection.isError))}
          >
            {work ? 'Сохранить условие' : 'Выдать задание'}
          </button>
        </fieldset>
      </form>
    </Sheet>
  )
}
