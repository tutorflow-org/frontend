import { DeadlineField } from '../../ui/DeadlineField'
import { useState } from 'react'
import { Check, PenLine, Undo2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useWorkspace } from '../../shared/workspace'
import { useSave } from '../../shared/useCommand'
import { Avatar, Confirm, Notice, Sheet, useEditorExit } from '../../ui/primitives'
import { studentReadOptions } from '../connections/studentCalendar'
import { AttachmentInputs, useFileQueue } from '../materials/AttachmentInputs'
import { Instruction } from './Instruction'
import { Files, WorkSummary, WorkText } from './WorkSummary'
import {
  answerUnavailable,
  canReview,
  deadline,
  draftChanged,
  dueInput,
  returnDeadline,
  studentState,
  type Details,
  type Work,
} from './summary'

type Mode = 'answer' | 'grade' | 'return' | 'deadline' | 'edit'
const labels = {
  answer: 'Ответ на задание',
  grade: 'Оценить работу',
  return: 'Вернуть на доработку',
  deadline: 'Изменить срок',
  edit: 'Изменить условие',
}
function Action({
  data,
  mode,
  latest,
  retry,
  accept,
}: {
  data: Details
  mode: Mode
  latest?: Details
  retry: () => void
  accept: (data: Details) => void
}) {
  const { api, close, notify, zone, now } = useWorkspace()
  const exit = useEditorExit(close)
  const { work } = data
  const save = useSave()
  const answer = mode === 'answer'
  const previous =
    answer && 'draft' in data
      ? (data.draft ?? data.events.findLast((e) => e.kind === 'submitted'))
      : undefined
  const initial = previous ? ('text' in previous ? previous.text : (previous.answer ?? '')) : ''
  const [text, change] = useState(initial)
  const files = previous?.files ?? []
  const queue = useFileQueue(
    files.map((id, i) => ({ id, title: 'Вложение ' + (i + 1) })),
    save.clear,
  )
  const [oldDue, setOldDue] = useState(() =>
    mode === 'deadline' ? work.due_at : mode === 'return' ? returnDeadline(work.due_at, now) : null,
  )
  const [due, setDue] = useState(dueInput(oldDue, zone))
  const [grade, setGrade] = useState(work.grade ?? '')
  const [message, setMessage] = useState('')
  const busy = save.pending || queue.uploading
  const dirty =
    text !== initial ||
    queue.items.length !== files.length ||
    queue.items.some((file, i) => file.id !== files[i]) ||
    (mode === 'grade' && grade !== (work.grade ?? '')) ||
    due !== dueInput(oldDue, zone)
  const check = work.completion === 'check'
  const review = mode === 'grade' || mode === 'return'
  const unavailable = answer && latest ? answerUnavailable(latest.work, now) : ''
  const otherDraft = answer && latest && draftChanged(data, latest)
  const changed =
    latest &&
    ((answer && (unavailable || otherDraft || latest.work.version !== work.version)) ||
      (review && (latest.work.version !== work.version || !canReview(latest.work, mode))))
  const blocked =
    (answer || review) && (changed || !latest || save.error?.code === 'homework_changed')
  const canContinue =
    review &&
    changed &&
    canReview(latest.work, mode) &&
    'student_id' in work &&
    'student_id' in latest.work &&
    latest.work.connection_id === work.connection_id

  function acceptLatest(fresh: Details) {
    save.clear()
    setMessage('')
    if (mode === 'return') {
      const currentDue = returnDeadline(fresh.work.due_at, now)
      if (due === dueInput(oldDue, zone)) setDue(dueInput(currentDue, zone))
      setOldDue(currentDue)
    }
    if (mode === 'grade') setGrade('')
    accept(fresh)
  }

  const submit = async (draft: boolean) => {
    if (busy || blocked) return
    const version = work.version
    const comment = text.trim() || null
    function done() {
      notify(
        draft
          ? 'Черновик сохранён'
          : answer
            ? work.grading === 'auto'
              ? 'Зачтено'
              : 'Ответ отправлен на проверку'
            : 'Задание обновлено',
      )
      exit.saved()
    }
    if (answer) {
      await queue.prepare((files) =>
        save.run(
          api.homework.change(work.id, {
            kind: draft ? 'saveHomeworkDraft' : 'submitHomework',
            body: { version, text: check ? '' : text, files: check ? [] : files },
          }),
          done,
        ),
      )
      return
    }
    if (mode === 'grade') {
      await save.run(
        api.homework.change(work.id, { kind: 'gradeHomework', body: { version, grade, comment } }),
        done,
      )
      return
    }
    let due_at
    try {
      due_at = deadline(due, zone, oldDue)
    } catch {
      setMessage('Проверьте дату и время сдачи.')
      return
    }
    const action =
      mode === 'return'
        ? api.homework.change(work.id, {
            kind: 'returnHomework',
            body: { version, due_at, comment },
          })
        : api.homework.change(work.id, {
            kind: 'changeHomeworkDeadline',
            body: { version, due_at },
          })
    await save.run(action, done)
  }
  return (
    <Sheet
      title={labels[mode]}
      id="homework-action"
      close={close}
      isLeaving={exit.isLeaving}
      dirty={dirty}
    >
      <form
        className="stack sheet-body hw-body"
        onSubmit={(e) => {
          e.preventDefault()
          void submit(false)
        }}
      >
        <WorkSummary data={changed ? latest : data} />
        {!busy && blocked && (
          <div className="notice stack" role="alert">
            {!changed ? (
              <>
                Загрузите актуальную версию задания. Введённые данные останутся в форме.
                <button type="button" className="btn" onClick={retry}>
                  Обновить задание
                </button>
              </>
            ) : answer ? (
              unavailable ? (
                <span>
                  {unavailable} {!check && 'Ваш ответ остался в форме.'}
                </span>
              ) : (
                <>
                  <span>
                    {otherDraft ? 'Черновик изменился в другой вкладке.' : 'Задание изменилось.'}{' '}
                    Проверьте условие и срок сдачи.
                    {!check && ' Ваш текст и вложения остались в форме.'}
                  </span>
                  {otherDraft && 'draft' in latest && latest.draft && (
                    <section className="stack">
                      <strong>Новый черновик</strong>
                      <WorkText value={latest.draft.text} label="Текст черновика" />
                      <Files id={work.id} files={latest.draft.files} answer />
                      <small>При сохранении или сдаче ваш ответ заменит этот черновик.</small>
                    </section>
                  )}
                  <button type="button" className="btn" onClick={() => acceptLatest(latest)}>
                    {check ? 'Перейти к новой версии' : 'Продолжить с моим ответом'}
                  </button>
                </>
              )
            ) : canContinue ? (
              <>
                Задание изменилось. Проверьте обновлённый ответ и время сдачи. Ваш комментарий
                остался в форме.
                <button type="button" className="btn" onClick={() => acceptLatest(latest)}>
                  Продолжить проверку
                </button>
              </>
            ) : (
              'Задание изменилось. Сейчас проверка недоступна. Вы можете скопировать свой комментарий.'
            )}
          </div>
        )}
        <fieldset className="form-fields" disabled={busy}>
          {answer && !check && (
            <>
              <label>
                Ваше решение
                <textarea
                  rows={5}
                  value={text}
                  placeholder="Напишите решение или прикрепите файл"
                  onChange={(e) => change(e.target.value)}
                  maxLength={50000}
                />
              </label>
              <AttachmentInputs queue={queue} />
            </>
          )}
          {mode === 'grade' &&
            (work.grading === 'points' || work.grading === 'mark' ? (
              <label>
                {work.grading === 'points' ? 'Баллы из ' + work.maximum : 'Оценка от 1 до 5'}
                <input
                  type="number"
                  disabled={!!blocked}
                  step={work.grading === 'points' ? 0.5 : 1}
                  min={work.grading === 'points' ? 0 : 1}
                  max={work.maximum ?? 5}
                  required
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                />
              </label>
            ) : (
              <label>
                Результат
                <select
                  required
                  disabled={!!blocked}
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                >
                  <option value="">Выберите результат</option>
                  <option value="1">Зачтено</option>
                  <option value="0">Не зачтено</option>
                </select>
              </label>
            ))}
          {(mode === 'grade' || mode === 'return') && (
            <label>
              Комментарий
              <textarea
                rows={3}
                value={text}
                onChange={(e) => change(e.target.value)}
                maxLength={10000}
              />
            </label>
          )}
          {(mode === 'deadline' || mode === 'return') && (
            <DeadlineField
              value={due}
              disabled={!!blocked}
              onChange={(next) => {
                setDue(next)
                setMessage('')
              }}
            />
          )}
          {message && <p role="alert">{message}</p>}
          {!blocked && <Notice error={save.error} retryOriginal={save.retryOriginal} />}
          <div className="hw-submit">
            {answer && !check && (
              <button
                type="button"
                className="btn"
                disabled={!!blocked}
                onClick={() => void submit(true)}
              >
                Сохранить черновик
              </button>
            )}
            <button
              type="submit"
              className="btn dark"
              disabled={!!blocked || (answer && !check && !text.trim() && !queue.items.length)}
            >
              {answer
                ? check
                  ? 'Подтвердить выполнение'
                  : 'Сдать задание'
                : mode === 'grade'
                  ? 'Сохранить результат'
                  : mode === 'return'
                    ? 'Вернуть ученику'
                    : 'Сохранить срок'}
            </button>
          </div>
        </fieldset>
      </form>
    </Sheet>
  )
}

function Options({ work, choose }: { work: Work; choose: (mode: Mode) => void }) {
  const { api, now, close, notify } = useWorkspace()
  const save = useSave()
  const [confirm, ask] = useState<string>()
  if (work.status === 'cancelled') return null
  if (work.archived || ('disconnected' in work && work.disconnected))
    return (
      <p className="hw-hint">
        {work.archived ? 'Занятия приостановлены. ' : ''}Доступна только история.
      </p>
    )
  const graded = work.status === 'graded'
  const submitted = work.status === 'submitted'
  if (!('student_id' in work)) {
    if (graded) return null
    if (studentState(work, now).expired)
      return (
        <p className="hw-hint">
          {submitted
            ? 'Срок замены истёк. Последний ответ на проверке.'
            : 'Чтобы сдать работу, попросите репетитора продлить срок.'}
        </p>
      )
    return (
      <div className="hw-reply">
        {submitted && (
          <p className="hw-hint">
            {work.due_at
              ? 'Заменить ответ можно до проверки и только в срок.'
              : 'До проверки можно заменить ответ.'}
          </p>
        )}
        <button className="btn dark" onClick={() => choose('answer')}>
          {work.completion === 'check' ? <Check aria-hidden /> : <PenLine aria-hidden />}
          {submitted
            ? 'Заменить ответ'
            : work.completion === 'check'
              ? 'Отметить выполнение'
              : 'Написать ответ'}
        </button>
      </div>
    )
  }
  return (
    <>
      <div className="hw-options">
        {canReview(work, 'grade') && (
          <div className="hw-review-options">
            <button className="btn dark" onClick={() => choose('grade')}>
              {graded ? <PenLine aria-hidden /> : <Check aria-hidden />}
              {graded ? 'Исправить результат' : 'Проверить'}
            </button>
            {canReview(work, 'return') && (
              <button className="btn" onClick={() => choose('return')}>
                <Undo2 aria-hidden />
                Вернуть на доработку
              </button>
            )}
          </div>
        )}
        {!graded && (
          <div className="hw-manage-options">
            {work.status === 'assigned' && (
              <button className="link" onClick={() => choose('edit')}>
                Изменить условие
              </button>
            )}
            <button className="link" onClick={() => choose('deadline')}>
              Изменить срок
            </button>
            <button
              className="link danger"
              disabled={save.pending}
              onClick={() => ask(work.version)}
            >
              Отменить задание
            </button>
          </div>
        )}
      </div>
      {confirm && (
        <Confirm
          title="Отменить задание?"
          body="Сдать работу будет нельзя. Прежние ответы сохранятся в истории."
          ok="Отменить задание"
          onNo={() => ask(undefined)}
          onYes={() => {
            const version = confirm
            ask(undefined)
            void save.run(
              api.homework.change(work.id, { kind: 'cancelHomework', body: { version } }),
              () => {
                notify('Задание отменено')
                close()
              },
            )
          }}
        />
      )}
      <Notice error={save.error} retryOriginal={save.retryOriginal} />
    </>
  )
}

export function HomeworkCard({ id }: { id: string }) {
  const { profile, api, close, students } = useWorkspace()
  const [editing, edit] = useState<{ data: Details; mode: Mode }>()
  const detail = useQuery<Details>({
    queryKey: ['workspace', 'homework', profile.id, 'details', id],
    queryFn: ({ signal }) => api.homework.get(profile.role === 'student', id, signal),
    ...studentReadOptions,
  })
  if (editing)
    return editing.mode === 'edit' ? (
      <Instruction work={editing.data.work} />
    ) : (
      <Action
        data={editing.data}
        mode={editing.mode}
        latest={detail.isError ? undefined : detail.data}
        retry={() => void detail.refetch()}
        accept={(data) => edit({ data, mode: editing.mode })}
      />
    )
  const data = detail.data
  const work = !detail.isError && data?.work
  const student = work && 'student_id' in work && students.find((s) => s.id === work.student_id)
  return (
    <Sheet
      title="Задание"
      close={close}
      id="homework-card"
      headerActions={
        student && (
          <span className="hw-recipient" title={student.name}>
            <Avatar name={student.name} personId={student.id} />
            <span>{student.name}</span>
          </span>
        )
      }
    >
      <div className="stack sheet-body hw-body">
        {detail.isError ? (
          <div role="alert">
            Задание недоступно.{' '}
            <button className="link" onClick={() => void detail.refetch()}>
              Повторить
            </button>
          </div>
        ) : !data ? (
          <p role="status">Загружаем задание…</p>
        ) : (
          <>
            <WorkSummary data={data} />
            {'draft' in data && data.draft && (
              <section className="hw-note" data-ui="homework-draft">
                <strong>Сохранён черновик</strong>
                <p className="hw-hint">
                  Его видите только вы.
                  {data.work.status === 'submitted' && ' На проверке предыдущий ответ.'}
                </p>
                <WorkText value={data.draft.text} label="Текст черновика" />
                <Files id={data.work.id} files={data.draft.files} answer />
              </section>
            )}
            <Options work={data.work} choose={(mode) => edit({ mode, data })} />
          </>
        )}
      </div>
    </Sheet>
  )
}
