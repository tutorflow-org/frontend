import { lazy, Suspense } from 'react'
import { ChevronDown, ChevronRight, History, Paperclip } from 'lucide-react'
import { useWorkspace } from '../../shared/workspace'
import { Folio, Sheet as AnswerIcon } from '../../ui/fenloop/Marks'
import { OpenAttachment } from '../../ui/OpenAttachment'
import { WorkMeta, WorkTime } from './WorkMeta'
import { gradeLabel, workStatus, type Details, type Work } from './summary'

type WorkEvent = Details['events'][number]

const Formula = lazy(async () => {
  const katex = await Promise.all([import('katex'), import('katex/dist/katex.min.css')])
    .then(([module]) => module.default)
    .catch(() => null)
  return {
    default({ source }: { source: string }) {
      if (!katex) return source
      const marker = source.startsWith('$') && !source.startsWith('$$') ? 1 : 2
      try {
        const html = katex.renderToString(source.slice(marker, -marker), {
          displayMode: source.startsWith('$$') || source.startsWith('\\['),
          trust: false,
          strict: 'error',
          maxExpand: 200,
          maxSize: 20,
        })
        // Только результат KaTeX с отключёнными HTML-командами.
        return <span dangerouslySetInnerHTML={{ __html: html }} />
      } catch {
        return source
      }
    },
  }
})

// Сохраняем исходный текст вне явных пар разделителей. Пробел у края
// или цифра после закрывающего $ отличают суммы «$10 и $20» от «$x$».
const formula =
  /(?<!\\)(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^\s$](?:[^$\n]*[^\s$])?\$(?![\d$]))/

function FormattedText({ value }: { value: string }) {
  return (
    <p className="work-text">
      {value.split(formula).map((part, index) =>
        index % 2 ? (
          <Suspense key={index} fallback={part}>
            <Formula source={part} />
          </Suspense>
        ) : (
          part
        ),
      )}
    </p>
  )
}

export function WorkText({ value, label }: { value: string | null; label: string }) {
  if (!value?.trim()) return null
  const text = <FormattedText value={value} />
  if (value.length < 900 && value.split('\n', 12).length < 12) return text
  return (
    <details className="hw-long" open>
      <summary>
        {label}
        <span className="hw-collapse">Свернуть</span>
        <span className="hw-expand">Развернуть</span>
        <ChevronDown size={18} aria-hidden />
      </summary>
      {text}
    </details>
  )
}

export function Files({
  id,
  files,
  answer = false,
}: {
  id: string
  files: string[]
  answer?: boolean
}) {
  const { api, profile } = useWorkspace()
  if (!files.length) return null
  return (
    <div className="hw-files">
      {files.map((file, index) => {
        const name = 'Вложение ' + (index + 1)
        return (
          <div className="hw-file" key={file}>
            <Paperclip size={18} aria-hidden />
            <OpenAttachment
              title={name}
              label={name}
              read={(signal) =>
                answer && profile.role === 'student'
                  ? api.homework.ownAnswer(file, signal)
                  : api.homework.file(profile.role === 'student', id, file, signal)
              }
            />
            <ChevronRight size={17} aria-hidden />
          </div>
        )
      })}
    </div>
  )
}

function Answer({ event, work }: { event: WorkEvent; work: Work }) {
  const tutor = 'student_id' in work
  const label =
    work.completion === 'check'
      ? tutor
        ? 'Ученик отметил выполнение'
        : 'Вы отметили выполнение'
      : tutor
        ? 'Ответ ученика'
        : 'Ваш ответ'
  return (
    <section className="hw-note hw-answer" data-ui="homework-event" data-entity={event.id}>
      <div className="hw-caption">
        <h4>
          <AnswerIcon size={20} />
          {label}
        </h4>
        <WorkTime value={event.occurred_at} />
      </div>
      <WorkText value={event.answer} label="Текст решения" />
      <Files id={work.id} files={event.files} answer />
      {work.first_submitted_at && work.first_submitted_at !== event.occurred_at && (
        <p className="hw-hint">
          Первая сдача <WorkTime value={work.first_submitted_at} />
        </p>
      )}
    </section>
  )
}

function Review({ event, work }: { event: WorkEvent; work: Work }) {
  const revision = event.kind === 'returned'
  const tutor = 'student_id' in work
  const label = revision
    ? tutor || !event.comment
      ? 'Возврат на доработку'
      : 'Что доработать'
    : event.actor_id === null
      ? 'Автоматическая проверка'
      : tutor
        ? 'Ваша проверка'
        : 'Проверка репетитора'
  const grade = revision ? null : (work.grade ?? event.grade)
  const result = gradeLabel(work, grade)
  const failed =
    grade !== null && (work.grading === 'pass' || work.grading === 'auto') && Number(grade) === 0
  return (
    <section
      className="hw-note hw-review"
      data-ui={revision && !tutor ? 'revision-comment' : 'homework-event'}
      data-entity={event.id}
      data-review={revision ? 'revision' : failed ? 'failed' : 'graded'}
    >
      <div className="hw-caption">
        <h4>
          <Folio size={20} />
          {label}
        </h4>
        <WorkTime value={event.occurred_at} />
      </div>
      {result && <strong className="hw-grade">{result}</strong>}
      <WorkText value={event.comment} label="Комментарий" />
    </section>
  )
}

const events: Record<string, string> = {
  connected: 'Подключение',
  edited: 'Условие изменено',
  deadline: 'Срок изменён',
  submitted: 'Ответ',
  graded: 'Результат',
  returned: 'Возвращено на доработку',
  cancelled: 'Отменено',
}

function WorkHistory({ entries, work }: { entries: WorkEvent[]; work: Work }) {
  if (!entries.length) return null
  return (
    <details className="hw-history" data-ui="homework-history">
      <summary>
        <History aria-hidden size={19} />
        История изменений
        <ChevronDown aria-hidden size={18} />
      </summary>
      {entries.map((event) => (
        <section
          className="hw-event"
          key={event.id}
          data-ui="homework-event"
          data-entity={event.id}
        >
          <div className="hw-caption">
            <strong>
              {event.kind === 'submitted' && work.completion === 'check'
                ? 'Ученик отметил выполнение'
                : (events[event.kind] ?? 'Изменение')}
            </strong>
            <WorkTime value={event.occurred_at} />
          </div>
          {event.title && <strong>{event.title}</strong>}
          <WorkText value={event.instruction} label="Условие" />
          <WorkText value={event.answer} label="Текст решения" />
          {event.kind === 'submitted' && <Files id={work.id} files={event.files} answer />}
          {event.grade !== null && <p>{gradeLabel(work, event.grade)}</p>}
          <WorkText value={event.comment} label="Комментарий" />
          {event.kind === 'deadline' && (
            <p>
              {event.due_at ? (
                <>
                  До <WorkTime value={event.due_at} />
                </>
              ) : (
                'Без срока'
              )}
            </p>
          )}
        </section>
      ))}
    </details>
  )
}

function SubmissionRule({ work }: { work: Work }) {
  if (work.status !== 'assigned' && work.status !== 'revision') return null
  const method =
    work.grading === 'points' && work.maximum !== null
      ? 'Максимум баллов — ' + Number(work.maximum).toLocaleString('ru-RU')
      : work.grading === 'mark'
        ? 'Оценка от 1 до 5'
        : work.grading === 'auto'
          ? 'Автоматический зачёт'
          : 'Зачёт'
  return (
    <div className="hw-method">
      <span>
        {work.completion === 'check' ? 'Достаточно отметки' : 'Решение текстом или файлом'}
      </span>
      <span>{method}</span>
    </div>
  )
}

export function WorkSummary({ data }: { data: Details }) {
  const { now } = useWorkspace()
  const { work, events } = data
  const answer = events.findLast((event) => event.kind === 'submitted')
  // Возврат снимает текущую оценку. Комментарии прежних проверок остаются в истории.
  const review =
    work.status === 'revision'
      ? events.findLast((event) => event.kind === 'returned')
      : work.status === 'graded'
        ? events.findLast((event) => event.kind === 'graded')
        : undefined
  const history = events.filter(
    (event) => event.kind !== 'assigned' && event !== answer && event !== review,
  )
  return (
    <>
      <section className="hw-summary">
        <h3>{work.title}</h3>
        <WorkMeta work={work} status={workStatus(work, now)} inlineResult={!review} />
        <SubmissionRule work={work} />
        <WorkText value={work.instruction} label="Условие" />
        {work.status !== 'cancelled' && <Files id={work.id} files={work.files} />}
      </section>
      {review && 'draft' in data && <Review event={review} work={work} />}
      {answer && <Answer event={answer} work={work} />}
      {review && !('draft' in data) && <Review event={review} work={work} />}
      <WorkHistory entries={history} work={work} />
    </>
  )
}
