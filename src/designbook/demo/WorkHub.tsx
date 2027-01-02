import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowRight, ArrowUpRight, ChevronRight, Copy, Plus, Send } from 'lucide-react'
import { Avatar, Heading } from '../../ui/primitives'
import { Folio, Sheet, Easel as Practice } from '../../ui/fenloop/Marks'
import { Segments, DialogPanel } from '../../ui/fenloop/Controls'
import { useWorkspace } from '../../shared/workspace'
import { pretty } from '../../shared/time'
import { useBook } from '../state'
import { students, uuid } from '../model'
import { score, awaitingReview } from '../study'
import { norm } from '../Teaching'
import { useTemplates, editorPath, shelfPath } from './useTemplates'
import { formats, scope, questionCount, revealLabels, type Template } from './exam'
import { useCards } from '../../learning/context'
import { tutor, todayIn } from './store'
import { practiceHistory, summarize, total, type WorkResult } from './studentReport'
import { Accuracy, Topics } from './StudentProgress'
import { Download, SearchBox, WorkItems } from './WorkBuilder'
import pencil from '../assets/pencil.webp'

const symbols = { test: Folio, practice: Practice, paper: Sheet }
function Label({ work }: { work: Template }) {
  const Symbol = symbols[work.format]
  return (
    <>
      <span className="ex-icon">
        <Symbol />
      </span>
      <span className="ex-label">
        <strong>{work.title || 'Без названия'}</strong>
        <small>
          {formats[work.format]}, {questionCount(work.items.length)}
        </small>
      </span>
      <ChevronRight size={17} />
    </>
  )
}
function Intro({ bank = false }: { bank?: boolean }) {
  const { create } = useTemplates()
  return (
    <Heading
      title={bank ? 'Банк заданий' : 'Задания'}
      action={
        <button className="btn dark" onClick={() => create()}>
          <Plus />
          Собрать работу
        </button>
      }
    />
  )
}
type Stage = 'pending' | 'sent' | 'done'
type Activity = {
  id: string
  title: string
  name: string
  card: string
  format: string
  stage: Stage
  status: string
  detail: string
  open: () => void
}
export function WorkHub({ pending }: { pending: boolean }) {
  const { show, study, answers, reviewed } = useBook()
  const { profile } = useWorkspace()
  const today = todayIn('Europe/Moscow')
  const [history, inspect] = useState<{ name: string; work: WorkResult } | null>(null)
  const { drafts, ready, create } = useTemplates()
  const [query, filter] = useState('')
  const [stage, pick] = useState<'all' | Stage>(pending ? 'pending' : 'all')
  const draft = drafts[0]
  const rows: Activity[] = study.sheets.map((s) => {
    const paper = s.format === 'paper',
      practice = s.format === 'practice'
    const index = s.people[0] ?? 0
    const pending = (paper && s.done && !s.checked) || awaitingReview(s).length > 0
    const late = !!s.due && s.due < today
    return {
      id: String(s.id),
      title: s.title,
      name: s.assignment?.name ?? students[index]!,
      card: s.assignment?.card ?? uuid(100 + index),
      format: formats[s.format ?? 'test'] + ', ' + questionCount(s.items.length),
      stage: pending ? 'pending' : s.done ? 'done' : 'sent',
      status: pending
        ? 'Проверить'
        : s.done
          ? paper
            ? 'Проверено'
            : practice
              ? 'Завершено'
              : score(s) + ' из ' + s.items.length
          : late
            ? 'Срок прошёл'
            : s.started
              ? 'В работе'
              : 'Выдано',
      detail: s.done
        ? s.submittedOn
          ? 'Сдано ' + pretty(s.submittedOn)
          : ''
        : s.due
          ? 'До ' + pretty(s.due)
          : 'Без срока',
      open: () => show({ kind: 'quiz', id: s.id, inspect: true }),
    }
  })
  if (profile.id === tutor) {
    rows.unshift({
      id: 'reading',
      title: 'Сочинение',
      name: students[2]!,
      card: uuid(102),
      format: 'Развёрнутый ответ',
      stage: reviewed ? 'done' : 'pending',
      status: reviewed ? study.feedback?.points + ' из 3' : 'Проверить',
      detail: reviewed ? 'Проверено' : 'Ответ получен',
      open: () => show({ kind: 'work', role: 'tutor', item: 'reading' }),
    })
    if (answers.fraction)
      rows.push({
        id: 'fraction',
        title: 'Обыкновенные дроби',
        name: students[0]!,
        card: uuid(100),
        format: 'Краткий ответ',
        stage: answers.fraction ? 'done' : 'sent',
        status: answers.fraction ? (answers.fraction === '3/4' ? '1 из 1' : '0 из 1') : 'Выдано',
        detail: answers.fraction ? 'Проверено' : 'Сегодня до 18:00',
        open: () => show({ kind: 'work', role: 'tutor', item: 'fraction' }),
      })
  }
  const previous = useCards()
    .filter((c) => !c.archived_at)
    .flatMap((c) => practiceHistory(profile.id, c.id).map((w, i) => ({ c, w, i })))
  previous.sort((a, b) => a.i - b.i)
  for (const { c, w } of previous) {
    const summary = summarize(w.topics)
    rows.push({
      id: c.id + w.key,
      title: w.title,
      name: c.name,
      card: c.id,
      format: 'Практика, ' + questionCount(total(summary.sum)),
      stage: 'done',
      status: summary.sum.right + ' из ' + total(summary.sum),
      detail: 'Сдано ' + pretty(w.date!),
      open: () => inspect({ name: c.name, work: w }),
    })
  }
  const rank = { pending: 0, sent: 1, done: 2 }
  const matches = rows
    .filter((s) => norm(s.name + ' ' + s.title + ' ' + s.format).includes(norm(query)))
    .sort((a, b) => rank[a.stage] - rank[b.stage])
  const options = (['all', 'pending', 'sent', 'done'] as const).map((id, i) => ({
    id,
    label: (
      <>
        {['Все', 'На проверке', 'Выдано', 'Проверено'][i]}{' '}
        <b>{matches.filter((s) => id === 'all' || s.stage === id).length}</b>
      </>
    ),
  }))
  const visible = matches.filter((s) => stage === 'all' || s.stage === stage)
  const [more, setMore] = useState(5)
  return (
    <>
      <Intro />
      {history && (
        <DialogPanel title={history.work.title} onClose={() => inspect(null)}>
          <div className="bk-flow">
            <strong>
              {history.name}, {pretty(history.work.date!)}
            </strong>
            <Accuracy topics={history.work.topics} />
            <Topics rows={summarize(history.work.topics).rows} />
          </div>
        </DialogPanel>
      )}
      <div className="ex-grid ex-hub">
        <section className="card ex-box ex-board">
          <div className="ex-line">
            <h2>Работы учеников</h2>
            <SearchBox label="Ученик или работа" value={query} change={filter} />
          </div>
          <Segments label="Статус работы" value={stage} choose={pick} options={options} />
          <div>
            {visible.slice(0, more).map((row) => (
              <button
                key={row.id}
                className="ex-assignment"
                data-ui="issued-work"
                onClick={row.open}
              >
                <Avatar personId={row.card} name={row.name} />
                <span className="ex-label">
                  <strong>{row.title}</strong>
                  <small>{row.name}</small>
                </span>
                <span className="ex-kind">{row.format}</span>
                <span className="ex-state" data-stage={row.stage}>
                  <b>{row.status}</b>
                  <small>{row.detail}</small>
                </span>
                <ChevronRight size={18} />
              </button>
            ))}
          </div>
          {visible.length > more && (
            <button className="link" onClick={() => setMore(more + 7)}>
              Показать ещё
            </button>
          )}
          {!visible.length && (
            <div className="ex-blank">
              <b>
                {query
                  ? 'Ничего не нашли'
                  : stage === 'pending'
                    ? 'Нет работ на проверке'
                    : stage === 'done'
                      ? 'Пока нет проверенных работ'
                      : 'Нет выданных работ'}
              </b>
              {query || stage !== 'all' ? (
                <button
                  className="link"
                  onClick={() => {
                    filter('')
                    pick('all')
                  }}
                >
                  Показать все
                </button>
              ) : (
                <Link className="link" to="/tutor/bank">
                  Выбрать работу в банке
                </Link>
              )}
            </div>
          )}
        </section>
        <div className="v-stack">
          <section className="card ex-box ex-note">
            <img src={pencil} alt="" />
            <span>{draft ? 'Черновик' : 'Новая работа'}</span>
            <h2>{draft ? draft.title || 'Без названия' : 'Подборка по номерам'}</h2>
            <p>
              {draft
                ? formats[draft.format] + ', ' + questionCount(draft.items.length)
                : 'ЕГЭ и ОГЭ'}
            </p>
            {draft ? (
              <Link to={editorPath(draft.id)} className="btn">
                Продолжить сборку <ArrowRight />
              </Link>
            ) : (
              <button className="btn" onClick={() => create()}>
                Подобрать задания <ArrowRight />
              </button>
            )}
          </section>
          <section className="card ex-box ex-quick">
            <div className="ex-line">
              <h2>Готовые работы</h2>
              <Link to="/tutor/bank" className="v-icon" aria-label="Открыть банк заданий">
                <ArrowUpRight />
              </Link>
            </div>
            {ready.slice(0, 3).map((w) => (
              <Link className="ex-template" key={w.id} to={shelfPath(w.id)}>
                <Label work={w} />
              </Link>
            ))}
            {!ready.length && <p>Сохраните подборку, чтобы выдать её повторно.</p>}
            <Link className="link" to="/tutor/bank">
              Все работы в банке <ArrowRight size={17} />
            </Link>
          </section>
        </div>
      </div>
    </>
  )
}
export function Shelf() {
  const { ready, drafts, assign, create } = useTemplates()
  const { study } = useBook()
  const [params, change] = useSearchParams()
  const [query, filter] = useState('')
  const [stage, pick] = useState<'ready' | 'drafts'>(ready.length ? 'ready' : 'drafts')
  const list = (stage === 'ready' ? ready : drafts).filter((w) =>
    norm([w.title, scope(w.items), formats[w.format]].join(' ')).includes(norm(query)),
  )
  const work = list.find((w) => w.id === params.get('work')) ?? list[0]
  const total = study.sheets.filter((s) => s.source === work?.id).length
  return (
    <>
      <Intro bank />
      <div className="ex-grid ex-shelf">
        <section className="card ex-box ex-library">
          <Segments
            label="Мои работы"
            value={stage}
            choose={(s) => {
              pick(s)
              filter('')
            }}
            options={[
              { id: 'ready', label: 'Готовые (' + ready.length + ')' },
              { id: 'drafts', label: 'Черновики (' + drafts.length + ')' },
            ]}
          />
          <SearchBox label="Название, предмет или формат" value={query} change={filter} />
          <div>
            {list.map((w) => (
              <button
                key={w.id}
                className="ex-template"
                aria-pressed={w.id === work?.id}
                onClick={() => {
                  change({ work: w.id }, { replace: true, preventScrollReset: true })
                  if (window.matchMedia('(max-width: 980px)').matches)
                    document.getElementById('work-preview')?.scrollIntoView({ block: 'start' })
                }}
              >
                <Label work={w} />
              </button>
            ))}
          </div>
          {!list.length && (
            <p>
              {query
                ? 'Ничего не найдено'
                : stage === 'ready'
                  ? 'Готовых работ пока нет'
                  : 'Черновиков пока нет'}
            </p>
          )}
        </section>
        <section id="work-preview" className="card ex-box ex-preview">
          {work ? (
            <>
              <div className="ex-line">
                <span className="ex-tag">{work.ready ? formats[work.format] : 'Черновик'}</span>
                <small>{work.ready ? 'Выдач — ' + total : 'Сохранено автоматически'}</small>
              </div>
              <h2>{work.title || 'Без названия'}</h2>
              <p>
                {work.items.length ? scope(work.items) + ', ' : ''}
                {questionCount(work.items.length)}
              </p>
              {work.format === 'test' && (
                <small>Правильные ответы — {revealLabels[work.reveal].toLowerCase()}</small>
              )}
              {work.format === 'practice' && (
                <small>Мгновенная проверка, можно повторять без оценки.</small>
              )}
              <div className="ex-buttons">
                {work.ready ? (
                  <>
                    <button className="btn dark" onClick={() => assign(work)}>
                      <Send />
                      Выдать работу
                    </button>
                    <button className="btn" onClick={() => create(work)}>
                      <Copy />
                      Изменить копию
                    </button>
                  </>
                ) : (
                  <Link className="btn dark" to={editorPath(work.id)}>
                    Продолжить сборку <ArrowRight />
                  </Link>
                )}
              </div>
              {work.ready && work.format === 'paper' && <Download work={work} />}
              <WorkItems items={work.items} />
            </>
          ) : (
            <div className="ex-blank">
              <h2>{query ? 'Измените запрос' : 'Соберите новую работу'}</h2>
              <button className="btn" onClick={() => create()}>
                Перейти к подбору
              </button>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
