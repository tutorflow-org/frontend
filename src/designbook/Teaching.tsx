import { useLive } from '../learning/context'
import { MaterialContent, Notes } from './demo/StudentLibrary'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Plus,
  Printer,
  Send,
  X,
} from 'lucide-react'
import { Loupe as Search, Folio as ClipboardList, Sheet as FileText } from '../ui/fenloop/Marks'
import { Action, DialogPanel, EmptyState, Face, Field, Tag } from '../ui/fenloop/Controls'
import { Tabs } from '../ui/fenloop/Picker'
import RichText from '../ui/fenloop/RichText'
import { pretty, shift } from '../shared/time'
import { Guide, Title } from './common'
import { students, today as exampleDay } from './model'
import { formats } from './demo/exam'
import {
  library,
  findQuestion,
  makeSheet,
  questions,
  score,
  toggleIndex,
  type TestSheet,
} from './study'
import { useBook } from './state'
import reader from './assets/fennec-reader.webp'

export const norm = (value: string) =>
  value.toLowerCase().replaceAll('ё', 'е').trim().replace(/\s+/g, ' ')
export function Materials({
  inside = false,
  unreadOnly = false,
}: {
  inside?: boolean
  unreadOnly?: boolean
}) {
  const { study, show } = useBook()
  const [query, filter] = useState('')
  const [subject, pick] = useState('')
  const subjects = ['', 'Математика', 'Русский язык']
  const [tab, go] = useState<'all' | 'saved' | 'unread'>(unreadOnly ? 'unread' : 'all')
  const group = (useLive()?.notes ?? library).filter(
    (m) =>
      (!subject || subject === m.subject) &&
      norm([m.title, m.author, m.subject, m.content].join(' ')).includes(norm(query)),
  )
  const starred = group.filter((m) => study.favorites.includes(m.id))
  const unread = group.filter((m) => !study.opened.includes(m.id))
  const rows = tab === 'all' ? group : tab === 'unread' ? unread : starred
  return (
    <>
      {!inside && (
        <Title
          title="Материалы"
          draft
          sub="Библиотека ученика. Поиск по предмету, тексту или репетитору."
        />
      )}
      <div className={inside ? 'fd-library' : 'bk-twin'}>
        <section className={inside ? 'card qa-shelf' : 'bk-card bk-flow'}>
          <div className={inside ? 'qa-tools' : 'bk-flow'}>
            <label className="bk-find fh-search">
              <Search size={20} />
              <input
                aria-label="Поиск по материалам"
                type="search"
                placeholder="Поиск по материалам"
                value={query}
                onChange={(e) => filter(e.target.value)}
              />
            </label>
            {inside && (
              <select
                className="qa-subject"
                aria-label="Предмет"
                value={subject}
                onChange={(e) => pick(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s || 'Все предметы'}
                  </option>
                ))}
              </select>
            )}
            <div className="bk-row">
              {subjects.map((s) => (
                <button
                  type="button"
                  className="fh-filter"
                  key={s}
                  onClick={() => pick(s)}
                  aria-pressed={s === subject}
                >
                  {s || 'Все предметы'}
                </button>
              ))}
            </div>
          </div>
          <Tabs
            value={tab}
            choose={go}
            label="Материалы ученика"
            items={[
              { id: 'all', label: 'Все', count: group.length },
              { id: 'saved', label: 'Избранное', count: starred.length },
              { id: 'unread', label: 'Новые', count: unread.length },
            ]}
          >
            {inside ? (
              <Notes rows={rows} unreadOnly={tab === 'unread'} />
            ) : (
              rows.map((m) => (
                <div className="fh-file" key={m.id}>
                  <button
                    className="bk-task"
                    onClick={() => {
                      study.read((old) => (old.includes(m.id) ? old : [...old, m.id]))
                      show({ kind: 'read', id: m.id })
                    }}
                  >
                    <span
                      className="bk-icon"
                      data-tone={m.subject === 'Математика' ? 'blue' : 'lilac'}
                    >
                      <FileText />
                    </span>
                    <span>
                      <strong>
                        {m.title} {!study.opened.includes(m.id) && <Tag tone="mint">Новое</Tag>}
                      </strong>
                      <small>
                        {m.subject}, {m.author}
                      </small>
                    </span>
                    <span className="fh-file-info">
                      <small>{m.kind}</small>
                      <small>{m.date}</small>
                    </span>
                  </button>
                  <Action
                    className="fl-square"
                    variant="plain"
                    aria-label={'В избранное — ' + m.title}
                    aria-pressed={study.favorites.includes(m.id)}
                    onClick={() => study.favorite((list) => toggleIndex(list, m.id))}
                  >
                    <Bookmark fill={study.favorites.includes(m.id) ? 'currentColor' : 'none'} />
                  </Action>
                </div>
              ))
            )}
            {!rows.length && (
              <EmptyState
                title={
                  tab === 'saved'
                    ? 'В избранном пока пусто'
                    : tab === 'unread'
                      ? 'Новых материалов нет'
                      : 'Ничего не найдено'
                }
              >
                <Action
                  variant="quiet"
                  onClick={() => {
                    filter('')
                    pick('')
                    go('all')
                  }}
                >
                  Все материалы
                </Action>
              </EmptyState>
            )}
          </Tabs>
        </section>
        {!inside && (
          <div className="bk-card bk-flow">
            <img className="bk-inline-art" src={reader} alt="" />
            <h3>Всегда под рукой</h3>
            <p>Нажмите на закладку, чтобы быстро вернуться к материалу перед уроком.</p>
          </div>
        )}
      </div>
      {!inside && (
        <Guide title="Открытие материала — BR-038">
          Здесь показаны примеры конспектов. При подключении API доступ к каждому файлу и ссылке
          проверяет сервер. Открытие материала не меняет статус задания.
        </Guide>
      )}
    </>
  )
}
export function Reader({ id }: { id: number }) {
  const { show } = useBook()
  const m = (useLive()?.notes ?? library).find((m) => m.id === id)!
  return (
    <DialogPanel title={m.title} onClose={() => show(null)}>
      <MaterialContent note={m} />
    </DialogPanel>
  )
}
export function AssignedRows() {
  const { study } = useBook()
  return (
    <>
      {study.sheets.map((test) => (
        <AssignedRow key={test.id} teacher test={test} />
      ))}
    </>
  )
}
export function AssignedRow({
  test,
  teacher = false,
  personal = false,
}: {
  test: TestSheet
  teacher?: boolean
  personal?: boolean
}) {
  const { show } = useBook()
  const status = test.done
    ? test.format === 'paper'
      ? test.checked
        ? 'Проверено'
        : 'На проверке'
      : test.format === 'practice'
        ? 'Тренировка завершена'
        : (teacher ? 'Результат ' : '') + score(test) + ' из ' + test.items.length
    : test.due
      ? 'До ' + pretty(test.due)
      : 'Без срока'
  return (
    <button
      className={teacher ? 'bk-task fh-assignment' : 'bk-task'}
      onClick={() => show({ kind: 'quiz', id: test.id, inspect: teacher })}
    >
      <span className="bk-icon" data-tone="peach">
        <ClipboardList />
      </span>
      <span>
        <strong>{test.title}</strong>
        {!personal && (
          <small>
            {teacher
              ? (test.assignment?.name ?? test.people.map((x) => students[x]).join(', '))
              : test.assignment
                ? formats[test.format ?? 'test'] + ', ' + test.assignment.teacher
                : 'Тест от Марии Волковой'}
          </small>
        )}
        {!teacher && (
          <small>
            {status}
            {test.started && !test.done ? ', продолжить' : ''}
          </small>
        )}
      </span>
      {teacher && (
        <span className="fh-deadline">
          <small>{status}</small>
          {!test.done && <b>Выдано</b>}
        </span>
      )}
      <ChevronRight size={17} />
    </button>
  )
}
function PrintView({
  keys,
  title,
  items,
  close,
}: {
  keys: boolean
  title: string
  items: number[]
  close: () => void
}) {
  return (
    <>
      <DialogPanel title={keys ? 'Ключи для репетитора' : 'Лист для ученика'} onClose={close}>
        <div className="bk-flow">
          <strong>{title}</strong>
          <p>
            В окне печати можно сохранить PDF.{' '}
            {keys ? 'Этот лист содержит только ключи.' : 'Ответы останутся у репетитора.'}
          </p>
          <Action onClick={() => window.print()}>
            <Printer />
            Печать / PDF
          </Action>
          {items.map((id, i) => (
            <div className="bk-well" key={id}>
              <b>№ {i + 1}</b>
              {keys ? (
                findQuestion(id).correct.join(', ')
              ) : (
                <RichText value={findQuestion(id).stem} />
              )}
            </div>
          ))}
        </div>
      </DialogPanel>
      {createPortal(
        <article className="fh-paper">
          <p>Fenloop — {keys ? 'Ключи для репетитора' : 'Работа ученика'}</p>
          <h1>{title}</h1>
          {!keys && <p>Имя _____________________________ &nbsp; Дата ________________</p>}
          {items.map((id, i) => {
            const q = findQuestion(id)
            return (
              <section key={id}>
                <b>
                  № {i + 1} — {q.topic}
                </b>
                {keys ? (
                  <p>{q.correct.join(', ')}</p>
                ) : (
                  <>
                    <RichText value={q.stem} />
                    <p>{q.options?.map((s) => '◯ ' + s).join('　　 ')}</p>
                    <p>Ответ __________________________________________</p>
                  </>
                )}
              </section>
            )
          })}
        </article>,
        document.body,
      )}
    </>
  )
}
export function Bank({ inside = false }: { inside?: boolean }) {
  const { study, show } = useBook()
  const { draft, compose, title, rename } = study
  const [sheet, print] = useState<'blank' | 'keys' | null>(null)
  const [query, search] = useState('')
  const list = questions.filter((q) => norm(q.topic + ' ' + q.stem).includes(norm(query)))
  function move(i: number, dir: number) {
    const copy = draft.slice()
    copy.splice(i, 1)
    copy.splice(i + dir, 0, draft[i]!)
    compose(copy)
  }
  return (
    <>
      {!inside && (
        <Title
          title="Банк заданий"
          draft
          sub="Соберите тест из учебных примеров. Задания составлены для демонстрации."
        >
          <a className="bk-jump" href="#/tutor/work/compose">
            Сборка по номерам ЕГЭ и ОГЭ
          </a>
        </Title>
      )}
      <div className="bk-twin fh-bank">
        <section className="bk-card bk-flow">
          <div className="bk-between">
            <h3>Математика</h3>
            <Tag tone="lilac">Свои задания</Tag>
          </div>
          <label className="bk-find fh-search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Поиск по банку"
              placeholder="Тема или условие"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="fh-nums">
            {questions.map((q) => (
              <button
                key={q.id}
                aria-label={'Вопрос ' + q.id + ' — ' + q.topic}
                aria-pressed={draft.includes(q.id)}
                onClick={() => compose(toggleIndex(draft, q.id))}
              >
                {q.id}
              </button>
            ))}
          </div>
          {list.map((q) => (
            <div key={q.id} className="bk-well">
              <div className="bk-between">
                <strong>
                  № {q.id} — {q.topic}
                </strong>
                <Action
                  variant={draft.includes(q.id) ? 'outline' : 'quiet'}
                  aria-pressed={draft.includes(q.id)}
                  onClick={() => compose(toggleIndex(draft, q.id))}
                >
                  {draft.includes(q.id) ? <Check /> : <Plus />}
                  {draft.includes(q.id) ? 'Добавлено' : 'Добавить'}
                </Action>
              </div>
              <RichText value={q.stem} />
              {q.options && <small>{q.options.join(', ')}</small>}
              <details>
                <summary>Посмотреть ответ</summary>
                {q.correct.join(', ')}
              </details>
            </div>
          ))}
          {!list.length && <EmptyState title="Заданий по этому запросу нет" />}
        </section>
        <div className="bk-group fh-draft">
          <section className="bk-card bk-flow">
            <div className="bk-row">
              <h3>Черновик</h3>
              <Tag tone="blue">{draft.length}</Tag>
            </div>
            <Field
              label="Название работы"
              value={title}
              maxLength={70}
              onChange={(e) => rename(e.target.value)}
            />
            {draft.map((id, i) => (
              <div key={id} className="fh-draft-row">
                <b>
                  {i + 1}. {findQuestion(id).topic}
                </b>
                <Action
                  variant="plain"
                  disabled={i === 0}
                  className="fl-square"
                  aria-label={'Поднять вопрос ' + id}
                  onClick={() => move(i, -1)}
                >
                  <ChevronUp />
                </Action>
                <Action
                  variant="plain"
                  disabled={i === draft.length - 1}
                  className="fl-square"
                  aria-label={'Опустить вопрос ' + id}
                  onClick={() => move(i, 1)}
                >
                  <ChevronDown />
                </Action>
                <Action
                  className="fl-square"
                  variant="plain"
                  aria-label={'Убрать вопрос ' + id}
                  onClick={() => compose(draft.filter((v) => v !== id))}
                >
                  <X />
                </Action>
              </div>
            ))}
            {!draft.length && <p>Добавьте хотя бы один вопрос.</p>}
            {!title.trim() && <p>Укажите название работы.</p>}
            <Action
              disabled={!draft.length || !title.trim()}
              onClick={() => show({ kind: 'assign' })}
            >
              <Send />
              Выдать работу
            </Action>
            <div className="bk-row">
              {(['blank', 'keys'] as const).map((type) => (
                <Action
                  key={type}
                  variant="outline"
                  disabled={!draft.length || !title.trim()}
                  onClick={() => print(type)}
                >
                  <Printer />
                  {type === 'blank' ? 'Лист ученика' : 'Ключи'}
                </Action>
              ))}
            </div>
          </section>
          <div className="bk-card">
            <h3>Выданные тесты</h3>
            <AssignedRows />
          </div>
        </div>
      </div>
      {sheet && (
        <PrintView keys={sheet === 'keys'} title={title} items={draft} close={() => print(null)} />
      )}
      {!inside && (
        <Guide title="Версия для выдачи">
          Изменения черновика не затрагивают выданные тесты. Для проверки обеих ролей назначьте
          работу Анне Смирновой. Печатные листы и ключи открываются по отдельности.
        </Guide>
      )}
    </>
  )
}

export function Assign({ student }: { student?: number }) {
  const { show, study, notify, connectionFor } = useBook()
  const recipients = students
  const today = exampleDay
  const [people, pick] = useState<number[]>(student == null ? [] : [student])
  const [due, change] = useState(shift(today, 3))
  const [error, warn] = useState(false)
  const ready = !!study.draft.length && !!study.title.trim()
  return (
    <DialogPanel title="Выдать работу" onClose={() => show(null)}>
      <form
        className="bk-flow"
        onSubmit={(e) => {
          e.preventDefault()
          if (!people.length) {
            warn(true)
            e.currentTarget.querySelector('input')?.focus()
            return
          }
          if (!ready) return
          const test = makeSheet(
            study.sheets.length + 1,
            study.title.trim(),
            study.draft,
            people,
            due,
          )
          study.setSheets((s) => [test, ...s])
          show(null)
          notify('Получателей теста — ' + people.length)
        }}
      >
        <div className="bk-well">
          <strong>{study.title || 'Нет названия'}</strong>
          <small>Вопросов в тесте — {study.draft.length}</small>
        </div>
        {!ready ? (
          <a href="#bank" className="bk-jump">
            Откройте банк и заполните черновик
          </a>
        ) : (
          <>
            <fieldset className="fh-recipients">
              <legend>Получатели</legend>
              {!recipients.length && <p>Подключите ученика в разделе «Ученики».</p>}
              {recipients.map((s, i) => {
                const disabled = connectionFor(i) !== 'connected'
                return (
                  <label key={s}>
                    <input
                      type="checkbox"
                      checked={people.includes(i)}
                      disabled={disabled}
                      onChange={() => {
                        pick(toggleIndex(people, i))
                        warn(false)
                      }}
                    />
                    <Face name={s} portrait={students.indexOf(s)} />
                    {s}
                    {disabled && <small>Нет связи</small>}
                  </label>
                )
              })}
            </fieldset>
            {error && <p role="alert">Выберите хотя бы одного ученика.</p>}
            <Field
              label="Сдать до конца дня, МСК"
              type="date"
              min={today}
              max="2099-12-31"
              hint="Оставьте пустым для выдачи без срока"
              value={due}
              onChange={(e) => change(e.target.value)}
            />
            <small>
              {people.length
                ? 'Получат работу — ' + people.map((i) => recipients[i]).join(', ')
                : 'Ученик видит только своё назначение.'}
            </small>
            <Action type="submit">
              <BookOpen />
              Выдать тест
            </Action>
          </>
        )}
      </form>
    </DialogPanel>
  )
}
