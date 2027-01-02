import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { Check, ChevronRight, Copy, Pencil } from 'lucide-react'
import type { Lesson, Models } from '../../api/client'
import { StudentConnection } from '../../features/connections/StudentConnection'
import type { StudentDetails } from '../../features/students/StudentCard'
import { StudentActions } from '../../features/students/StudentActions'
import { useWorkspace } from '../../shared/workspace'
import {
  cap,
  clock,
  cost,
  dateOf,
  isLive,
  lessonState,
  minutes,
  money,
  pretty,
  relativeDay,
} from '../../shared/time'
import { Avatar, Sheet } from '../../ui/primitives'
import { Tabs } from '../../ui/fenloop/Picker'
import { Almanac } from '../../ui/fenloop/Marks'
import { useBook } from '../state'
import { AttachedMaterials } from '../../features/materials/Materials'
import { StudentAssignments } from '../../features/homework/Homework'
import { StudentSummary } from '../../features/progress/Progress'
import type { ResultFilter } from '../../features/progress/model'
import { useCards, useLive, useConnectionState } from '../../learning/context'
import { lessonSummary, practiceHistory, studentWork, summarize, total } from './studentReport'
import { Accuracy, StudentHomework, StudentProgress } from './StudentProgress'

function tabName(label: string, short: string) {
  return (
    <>
      <span className="sc-full">{label}</span>
      <span className="sc-short">{short}</span>
    </>
  )
}
const tabs = [
  { id: 'overview', label: 'Обзор' },
  { id: 'lessons', label: tabName('Занятия', 'Уроки') },
  { id: 'work', label: tabName('Домашние работы', 'ДЗ') },
  { id: 'materials', label: 'Материалы' },
  { id: 'progress', label: tabName('Успеваемость', 'Прогресс') },
  { id: 'contacts', label: tabName('Контакты', 'Связь') },
] as const
type Section = (typeof tabs)[number]['id']
type Student = Models['StudentView']

function Jump({ children, go }: { children: ReactNode; go: () => void }) {
  return (
    <h3>
      <button className="sc-jump" onClick={go}>
        {children}
        <ChevronRight size={19} />
      </button>
    </h3>
  )
}

function Contact({
  label,
  value,
  compact,
}: {
  label: string
  value: string | null
  compact: boolean
}) {
  const [copied, copy] = useState(false)
  const [failed, fail] = useState(false)
  async function save() {
    try {
      await navigator.clipboard.writeText(value!)
      copy(true)
      setTimeout(() => copy(false), 1800)
    } catch {
      fail(true)
    }
  }
  return (
    <div className="sc-contact">
      <div>
        <span>{label}</span>
        <p title={compact ? value || undefined : undefined}>{value || 'Не указано'}</p>
        {failed && <small role="alert">Выделите контакт и скопируйте вручную.</small>}
      </div>
      {value && (
        <button
          className="icon-btn"
          aria-label={(copied ? 'Скопировано, ' : 'Скопировать контакт, ') + label}
          onClick={() => void save()}
        >
          {copied ? <Check /> : <Copy />}
        </button>
      )}
    </div>
  )
}

function Contacts({ student, compact = false }: { student: Student; compact?: boolean }) {
  const { profile, guardian } = useWorkspace()
  return (
    <div className={compact ? 'sc-contacts compact' : 'sc-contacts'}>
      <Contact label="Ученик" value={student.contacts} compact={compact} />
      {guardian && (
        <Contact label="Родитель" value={guardian.read(profile.id, student.id)} compact={compact} />
      )}
      {!!student.notes && (
        <div className="sc-note">
          <span>Личная заметка</span>
          <p>{student.notes}</p>
        </div>
      )}
    </div>
  )
}

function LessonButton({ row, nearest = false }: { row: Lesson; nearest?: boolean }) {
  const { zone, today, now, open } = useWorkspace()
  const date = dateOf(row.starts_at, zone)
  const payment = !row.price
    ? 'Бесплатно'
    : row.paid_on
      ? 'Оплачено'
      : row.status === 'completed'
        ? 'Без оплаты'
        : cost(row.price)
  const title = nearest
    ? isLive(row, now)
      ? 'Сейчас'
      : relativeDay(date, today)
    : cap(pretty(date, { day: 'numeric', month: 'long', year: 'numeric' }))
  return (
    <button
      className={nearest ? 'sc-next' : 'sc-line'}
      data-ui={nearest ? 'student-next' : 'lesson-row'}
      data-entity={row.id}
      onClick={() => open('lesson', { id: row.id })}
    >
      {nearest && (
        <span className="sc-date">
          <b>{pretty(date, { day: 'numeric' })}</b>
          {pretty(date, { month: 'short', day: 'numeric' }).split(' ')[1]}
        </span>
      )}
      <span>
        <b>
          {title},{' '}
          <span className="sc-interval">
            {clock(row.starts_at, zone)}–{clock(row.ends_at, zone)}
          </span>
          {dateOf(row.ends_at, zone) !== date && ' (+1 день)'}
        </b>
        <small>
          {minutes(row)} мин{row.series_id && ', каждую неделю'}
          {nearest && ', ' + payment}
        </small>
      </span>
      {!nearest && (
        <span className="sc-outcome">
          <b>{lessonState(row, now)}</b>
          <small>
            {payment}
            {row.price > 0 &&
              (row.paid_on || row.status === 'completed') &&
              ', ' + money(row.price)}
          </small>
        </span>
      )}
      <ChevronRight size={18} />
    </button>
  )
}

type Filter = 'all' | 'upcoming' | 'conducted' | 'due' | 'unmarked'
function LessonHistory({
  rows,
  filter,
  choose,
}: {
  rows: Lesson[]
  filter: Filter
  choose: (key: Filter) => void
}) {
  const { now } = useWorkspace()
  const summary = lessonSummary(rows, now)
  const list = filter === 'all' ? rows : summary[filter]
  const filters = [
    ['all', 'Все занятия', rows.length],
    ['upcoming', 'Предстоящие', summary.upcoming.length],
    ['conducted', 'Проведено', summary.conducted.length],
    ['due', 'Без оплаты', summary.due.length],
    ['unmarked', 'Без отметки', summary.unmarked.length],
  ] as const
  return (
    <section>
      <div className="sc-heading sc-filters">
        {filters
          .filter(([id, , n]) => id !== 'unmarked' || n || filter === id)
          .map(([id, label, n]) => (
            <button key={id} aria-pressed={id === filter} onClick={() => choose(id)}>
              {label} <b>{n}</b>
            </button>
          ))}
      </div>
      {!list.length && <p className="sc-muted">Нет занятий для этого фильтра.</p>}
      {list.map((row) => (
        <LessonButton key={row.id} row={row} />
      ))}
    </section>
  )
}

export const StudentOverview: StudentDetails = ({ student, rows, failed, retry, edit }) => {
  const { close, open, profile, now } = useWorkspace()
  const { study, answers, reviewed, panel } = useBook()
  const [params, change] = useSearchParams()
  const [resultFilter, selectResult] = useState<ResultFilter>('all')
  const { state } = useLocation()
  const live = useLive()
  const visibleTabs = live ? tabs : tabs.filter((tab) => tab.id !== 'materials')
  const section = visibleTabs.find((t) => t.id === params.get('cardTab'))?.id ?? 'overview'
  const request = params.get('cardLessons')
  const filter =
    request === 'upcoming' || request === 'conducted' || request === 'due' || request === 'unmarked'
      ? request
      : 'all'
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const current = root.current
    if (!current) return
    const body = current.querySelector('[role=tabpanel]')
    if (body) body.scrollTop = 0
    current
      .querySelector('[aria-selected=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [section])
  function go(tab: Section, by: Filter = 'all') {
    if (tab !== 'progress') selectResult('all')
    const next = new URLSearchParams(params)
    if (tab === 'lessons' && by !== 'all') next.set('cardLessons', by)
    else next.delete('cardLessons')
    if (tab === 'overview') next.delete('cardTab')
    else next.set('cardTab', tab)
    change(next, { replace: true, state, preventScrollReset: true })
  }
  const card = student.id
  const owner = profile.id
  const mine = useCards()
  const account = mine.find((s) => s.id === card)
  const remoteState = useConnectionState(card)
  const connectionState = live ? remoteState : account?.state
  const connected = live ? connectionState === 'connected' : !!account?.link
  const archived = !!student.archived_at
  const recipient =
    !archived && connected
      ? mine.filter((s) => !s.archived_at).findIndex((s) => s.id === card)
      : undefined
  const rate = [
    student.price != null && cost(student.price),
    student.duration && student.duration + ' мин',
  ]
    .filter(Boolean)
    .join(' за ')
  const current = studentWork(
    owner,
    card,
    study.sheets,
    answers.fraction,
    reviewed ? study.feedback?.points : undefined,
  )
  const history = live ? [] : practiceHistory(owner, card)
  const works = [...current, ...history]
  const topics = works.flatMap((w) => w.topics)
  const { practice, sum } = summarize(topics)
  const pending = current.filter((w) => w.status === 'pending').length
  const active = current.filter((w) => w.status === 'active').length
  const summary = lessonSummary(rows ?? [], now)
  const next = summary.upcoming[0]
  const lessonsState = failed ? (
    <button className="btn" onClick={retry}>
      Повторить загрузку занятий
    </button>
  ) : !rows ? (
    <p role="status">Загружаем занятия…</p>
  ) : null
  return (
    <Sheet
      id="student-card"
      close={() => {
        if (!panel) close()
      }}
      title={
        <span className="sc-person">
          <Avatar personId={student.id} name={student.name} />
          <span>
            <span className="sc-name" title={student.name}>
              {student.name}
            </span>
            <span className="sc-sub">
              <span>
                {archived
                  ? 'В архиве'
                  : connected
                    ? 'Подключён'
                    : connectionState === 'pending'
                      ? 'Ожидает подключения'
                      : connectionState === 'expired'
                        ? 'Срок ссылки истёк'
                        : connectionState === 'loading'
                          ? 'Проверяем…'
                          : connectionState === 'unavailable'
                            ? 'Статус недоступен'
                            : 'Без аккаунта'}
              </span>
              {rate && <span>{rate}</span>}
            </span>
          </span>
        </span>
      }
      headerActions={
        !archived && (
          <div className="sc-actions">
            <button
              className="btn"
              aria-label="Изменить карточку"
              title="Изменить карточку"
              onClick={edit}
            >
              <Pencil />
              <span>Изменить</span>
            </button>
            <button className="btn dark" onClick={() => open('new-lesson', { student: card })}>
              <Almanac />
              Запланировать занятие
            </button>
          </div>
        )
      }
    >
      <div className="sc-body" ref={root}>
        <Tabs label="Карточка ученика" items={visibleTabs} value={section} choose={go}>
          {section === 'overview' && (
            <div className={live ? 'sc-brief' : 'sc-columns sc-overview'}>
              <section className="sc-lessons">
                <Jump go={() => go('lessons')}>{live ? 'Ближайшее занятие' : 'Занятия'}</Jump>
                {lessonsState ?? (
                  <>
                    {next ? (
                      <LessonButton row={next} nearest />
                    ) : (
                      <p className="sc-muted">Нет запланированных занятий</p>
                    )}
                    <div className="sc-counts">
                      <button onClick={() => go('lessons', 'conducted')}>
                        {live ? 'Всего проведено' : 'Проведено'} <b>{summary.conducted.length}</b>
                      </button>
                      <button onClick={() => go('lessons', 'due')}>
                        Без оплаты <b>{summary.due.length}</b>
                        {summary.debt > 0 && <span>{money(summary.debt)}</span>}
                      </button>
                      {!!summary.unmarked.length && (
                        <button onClick={() => go('lessons', 'unmarked')}>
                          Без отметки <b>{summary.unmarked.length}</b>
                        </button>
                      )}
                    </div>
                  </>
                )}
                {!live && (
                  <div className="sc-lower">
                    <Jump go={() => go('contacts')}>Контакты</Jump>
                    <Contacts student={student} compact />
                  </div>
                )}
              </section>
              {live ? (
                <>
                  <StudentSummary
                    studentId={card}
                    onFilter={(filter) => {
                      selectResult(filter)
                      go('progress')
                    }}
                  />
                  {(student.contacts || student.notes) && (
                    <section className="sc-reference">
                      <Jump go={() => go('contacts')}>Контакты и заметки</Jump>
                      <Contacts student={student} compact />
                    </section>
                  )}
                </>
              ) : (
                <section>
                  <Jump go={() => go('progress')}>Успеваемость</Jump>
                  <Accuracy topics={topics} />
                  {!!total(sum) && (
                    <div className="sc-practice">
                      {practice.length ? (
                        <>
                          <h4>Стоит повторить</h4>
                          {practice.slice(0, 2).map((t) => (
                            <button key={t.name} onClick={() => go('progress')}>
                              <b>{t.name}</b>
                              <span>
                                {t.right} из {total(t)} верно
                              </span>
                            </button>
                          ))}
                        </>
                      ) : (
                        <p className="sc-muted">Повторяющихся затруднений пока нет.</p>
                      )}
                    </div>
                  )}
                  <div className="sc-lower">
                    <Jump go={() => go('work')}>Домашние работы</Jump>
                    <button className="sc-work-count" onClick={() => go('work')}>
                      <span>
                        <b>{works.length - active - pending}</b>Проверено
                      </span>
                      <span>
                        <b>{active}</b>У ученика
                      </span>
                      <span>
                        <b>{pending}</b>На проверке
                      </span>
                    </button>
                  </div>
                </section>
              )}
            </div>
          )}
          {section === 'lessons' &&
            (lessonsState ?? (
              <LessonHistory rows={rows ?? []} filter={filter} choose={(by) => go('lessons', by)} />
            ))}
          {section === 'work' &&
            (live ? (
              <StudentAssignments student={card} archived={archived} connected={connected} />
            ) : (
              <StudentHomework current={current} history={history} recipient={recipient} />
            ))}
          {section === 'materials' && (
            <AttachedMaterials student={card} archived={archived} connected={connected} />
          )}
          {section === 'progress' &&
            (live ? (
              <StudentSummary studentId={card} initial={resultFilter} />
            ) : (
              <StudentProgress works={works} />
            ))}
          {section === 'contacts' && (
            <div className="sc-columns">
              <section>
                <h3>Контакты и заметки</h3>
                <p className="sc-muted">Эти данные видны только вам.</p>
                <Contacts student={student} />
                {!student.notes && <p className="sc-muted">Личных заметок пока нет.</p>}
              </section>
              <section>
                <h3>Подключение</h3>
                <StudentConnection student={student} />
                <div className="sc-lower">
                  <h3>Управление карточкой</h3>
                  <StudentActions student={student} empty={!failed && rows?.length === 0} />
                </div>
              </section>
            </div>
          )}
        </Tabs>
      </div>
    </Sheet>
  )
}
