import { useLive } from '../learning/context'
import { sheetTeacher } from './study'
import { SubmittedAnswer } from './demo/GraphPad'
import { Deadline } from './demo/Deadline'
import { todayIn } from './demo/store'
import { Paper } from './demo/Paper'
import { ExamDesk, validAnswer } from './demo/ExamDesk'
import { TaskMaterial, TaskList } from './demo/TaskMaterial'
import { useState } from 'react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { Action, DialogPanel, Tag } from '../ui/fenloop/Controls'
import RichText from '../ui/fenloop/RichText'
import { dateOf, pretty } from '../shared/time'
import { QuickComments } from '../ui/fenloop/QuickComments'
import { useBook } from './state'
import { students, zone } from './model'
import {
  autoPoints,
  expired,
  closeExpired,
  pointsFor,
  sheetQuestion,
  score,
  awaitingReview,
  awaitingScore,
  gradedCount,
  type TestSheet,
  type Assessment,
} from './study'

function ReviewComments({ insert }: { insert: (text: string) => void }) {
  const owner = useLive()?.profile.id ?? 'showcase'
  return <QuickComments key={owner} owner={owner} insert={insert} />
}

export function Review() {
  const { study, review, show, notify } = useBook()
  const [points, give] = useState(study.feedback?.points)
  const [comment, edit] = useState(study.feedback?.comment ?? '')
  return (
    <>
      <fieldset className="fh-score">
        <legend>Баллы из 3</legend>
        {[0, 1, 2, 3].map((n) => (
          <Action
            key={n}
            variant={points === n ? 'primary' : 'quiet'}
            aria-pressed={points === n}
            onClick={() => give(n)}
          >
            {n}
          </Action>
        ))}
      </fieldset>
      <label className="fl-field">
        Комментарий к ответу
        <textarea
          rows={3}
          value={comment}
          onChange={(e) => edit(e.target.value)}
          placeholder="Что получилось, над чем поработать"
        />
      </label>
      <ReviewComments insert={(s) => edit((old) => [old.trim(), s].filter(Boolean).join(' '))} />
      <small>
        {points == null
          ? 'Выберите балл. Ноль тоже считается оценкой.'
          : 'После сохранения ученица сразу увидит оценку и комментарий.'}
      </small>
      <Action
        disabled={points == null}
        onClick={() => {
          if (points === undefined) return
          study.grade({ points, comment: comment.trim() })
          review(true)
          show(null)
          notify('Оценка сохранена — ' + points + ' из 3')
        }}
      >
        <Check />
        {study.feedback ? 'Сохранить изменения' : 'Сохранить оценку'}
      </Action>
    </>
  )
}
function Results({
  sheet,
  inspect,
  initialQuestion,
}: {
  sheet: TestSheet
  inspect: boolean
  initialQuestion?: number
}) {
  const { study, notify, show } = useBook()
  const pending = awaitingReview(sheet)
  const [position, move] = useState(
    initialQuestion ?? (inspect && pending.length ? sheet.items.indexOf(pending[0]!) : 0),
  )
  const [drafts, change] = useState<Record<number, Assessment>>({})
  const [confirm, ask] = useState(false)
  const id = sheet.items[position]!
  const item = sheetQuestion(sheet, id)
  const points = pointsFor(sheet, id)
  const history = sheet.reviews[id] ?? []
  const last = history.at(-1)
  const draft = drafts[id] ?? last ?? { points: pending.includes(id) ? -1 : points, comment: '' }
  const dirty = Object.keys(drafts).length
  const total = score(sheet)
  const practice = sheet.format === 'practice'
  const graded = gradedCount(sheet)
  const selfCheck = (sheet.selfStudy || practice) && item.written
  function resultNotice() {
    if (pending.length) {
      const remaining = graded - pending.length
      return remaining
        ? 'Проверено ' + remaining + ', верно ' + total + '.'
        : 'Ожидаем оценку репетитора.'
    }
    if (practice) return 'Тренировка без оценки.'
    if (sheet.selfStudy && graded < sheet.items.length)
      return graded
        ? 'В баллах учтены только краткие ответы. Развёрнутые ответы проверьте самостоятельно.'
        : 'Проверьте развёрнутые ответы самостоятельно.'
    return inspect ? 'Ответы ученика.' : 'Тест сдан. Ответы проверены.'
  }
  function edit(value: Partial<Assessment>) {
    const next = { ...draft, ...value }
    const all = { ...drafts }
    if (
      next.points === (pending.includes(id) ? -1 : points) &&
      next.comment === (last?.comment ?? '')
    )
      delete all[id]
    else all[id] = next
    change(all)
  }
  function save() {
    const reviews = {
      ...sheet.reviews,
      [id]: [...history, { ...draft, comment: draft.comment.trim() }],
    }
    study.setSheets((sheets) => sheets.map((s) => (s.id === sheet.id ? { ...s, reviews } : s)))
    const all = { ...drafts }
    delete all[id]
    change(all)
    notify('Оценка и комментарий видны ученику')
  }
  if (awaitingScore(sheet))
    return (
      <DialogPanel title={sheet.title} onClose={() => show(null)}>
        <p role="status">Ждём результат проверки кратких ответов…</p>
      </DialogPanel>
    )
  return (
    <DialogPanel
      title={inspect ? (practice ? 'Тренажёр' : 'Результаты теста') : sheet.title}
      onClose={() => (dirty ? ask(true) : show(null))}
    >
      <div className="bk-flow qa-review-sheet">
        {confirm ? (
          <>
            <h3>Есть несохранённые оценки</h3>
            <p>
              Проверьте ответы с пометкой «Черновик». Ученик увидит только сохранённые изменения.
            </p>
            <Action onClick={() => ask(false)}>Остаться</Action>
            <Action variant="outline" onClick={() => show(null)}>
              Выйти без сохранения
            </Action>
          </>
        ) : (
          <>
            <strong>
              {inspect ? sheet.title : practice ? 'Тренировка завершена' : 'Результат теста'}
            </strong>
            {inspect &&
              sheet.people.map((i) => (
                <div key={i} className="bk-between">
                  {sheet.assignment?.name ?? students[i]}{' '}
                  <Tag tone={(sheet.assignment || i === 0) && sheet.done ? 'mint' : 'blue'}>
                    {(sheet.assignment || i === 0) && sheet.done
                      ? pending.length
                        ? 'На проверке'
                        : practice
                          ? 'Тренировка завершена'
                          : total + ' из ' + graded
                      : expired(sheet, todayIn(zone))
                        ? 'Срок прошёл'
                        : sheet.started
                          ? 'В работе'
                          : 'Выдано'}
                  </Tag>
                </div>
              ))}
            {inspect && practice && sheet.started && !sheet.done && sheet.assignment && (
              <p>
                Сохранено ответов — {Object.keys(sheet.saved).length} из {sheet.items.length}.
              </p>
            )}
            {inspect && !sheet.done && sheet.assignment && <Deadline sheet={sheet} />}
            {sheet.done && (
              <div className="bk-well">
                <h2>
                  {pending.length
                    ? 'На проверке — ' + pending.length
                    : !graded
                      ? 'Самопроверка'
                      : total + ' из ' + graded + ', ' + Math.round((total * 100) / graded) + '%'}
                </h2>
                <p>
                  {resultNotice()} Пропущено — {sheet.items.filter((n) => !sheet.saved[n]).length}.
                </p>
              </div>
            )}
            <div className="fh-nums" aria-label="Разбор по вопросам">
              {sheet.items.map((number, i) => (
                <button
                  type="button"
                  key={number}
                  aria-pressed={i === position}
                  aria-label={'Разбор вопроса ' + (i + 1) + (drafts[number] ? ', черновик' : '')}
                  className={sheet.done && pointsFor(sheet, number) ? 'fh-done' : ''}
                  onClick={() => move(i)}
                >
                  {i + 1}
                  {drafts[number] ? (
                    <span aria-hidden>✎</span>
                  ) : sheet.done && pointsFor(sheet, number) ? (
                    <Check size={14} />
                  ) : null}
                </button>
              ))}
            </div>
            <div className="bk-well">
              <div className="bk-between">
                <strong>
                  № {position + 1} — {item.topic}
                </strong>
                {pending.includes(id) ? (
                  <Tag tone="blue">На проверке</Tag>
                ) : selfCheck ? (
                  <Tag tone="blue">Самопроверка</Tag>
                ) : (
                  sheet.done && <Tag tone={points ? 'mint' : 'peach'}>{points} из 1</Tag>
                )}
              </div>
              <TaskMaterial q={item} compact />
              <RichText value={item.stem} />
              <TaskList q={item} />
              {sheet.done && (
                <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {inspect ? 'Ответ ученика' : 'Ваш ответ'} —{' '}
                  {sheet.saved[id] ? (
                    <SubmittedAnswer question={item} answer={sheet.saved[id]!} />
                  ) : (
                    'Пропуск'
                  )}
                </div>
              )}
              {inspect && item.correct.length > 0 && (
                <p>
                  {item.written ? 'Для проверки' : 'Ключ'} — {item.correct.join(', ')}
                </p>
              )}
              {!inspect && selfCheck && sheet.done && item.correct.length > 0 && (
                <div>
                  <strong>Для самопроверки</strong>
                  <RichText value={item.correct.join(', ')} />
                </div>
              )}
              {!inspect &&
                !item.written &&
                item.correct.length > 0 &&
                sheet.done &&
                (sheet.reveal === 'end' || sheet.reveal === 'instant' || practice) && (
                  <p>Правильный ответ — {item.correct.join(', ')}</p>
                )}
            </div>
            {inspect && sheet.done && !practice ? (
              <>
                <fieldset className="fh-score">
                  <legend>
                    {item.written
                      ? 'Ручная проверка, баллы из 1'
                      : 'Автоматическая оценка ' + autoPoints(sheet, id) + ' из 1'}
                  </legend>
                  {[0, 1].map((n) => (
                    <Action
                      key={n}
                      variant={n === draft.points ? 'primary' : 'quiet'}
                      aria-pressed={n === draft.points}
                      onClick={() => edit({ points: n })}
                    >
                      {n}
                    </Action>
                  ))}
                  {drafts[id] && <Tag tone="peach">Черновик</Tag>}
                </fieldset>
                <label className="fl-field">
                  Комментарий к ответу
                  <textarea
                    rows={2}
                    maxLength={1500}
                    value={draft.comment}
                    onChange={(e) => edit({ comment: e.target.value })}
                  />
                </label>
                <ReviewComments
                  insert={(s) =>
                    edit({ comment: [draft.comment.trim(), s].filter(Boolean).join(' ') })
                  }
                />
                <Action disabled={!drafts[id] || draft.points < 0} onClick={save}>
                  <Check />
                  Сохранить оценку
                </Action>
                {history.length > 0 && (
                  <details className="bk-code">
                    <summary>История проверки ({history.length})</summary>
                    {history.map((v, i) => (
                      <p key={i}>
                        {v.points} из 1 — {v.comment || 'Без комментария'}
                      </p>
                    ))}
                  </details>
                )}
              </>
            ) : (
              last?.comment && (
                <div className="bk-well">
                  <strong>Комментарий репетитора</strong>
                  <RichText value={last.comment} />
                </div>
              )
            )}
            <div className="bk-between">
              <Action variant="outline" disabled={!position} onClick={() => move(position - 1)}>
                <ChevronLeft />
                Назад
              </Action>
              <Action
                variant="outline"
                disabled={position === sheet.items.length - 1}
                onClick={() => move(position + 1)}
              >
                Далее
                <ChevronRight />
              </Action>
            </div>
          </>
        )}
      </div>
    </DialogPanel>
  )
}

export function Quiz({
  id,
  inspect = false,
  initialQuestion,
}: {
  id: number
  inspect?: boolean
  initialQuestion?: number
}) {
  const { study, notify, show } = useBook()
  const sheet = study.sheets.find((s) => s.id === id)!
  const [changes, setChanges] = useState<Record<number, string[]>>(() =>
    inspect || sheet.done ? {} : (study.writing[id] ?? {}),
  )
  const [confirm, ask] = useState(false)
  const [leaving, leave] = useState(false)
  const [next, request] = useState<number | null>(null)
  const position = sheet.items[sheet.cursor]!
  const q = sheetQuestion(sheet, position)
  const practice = sheet.format === 'practice'
  const locked = !q.written && sheet.reveal === 'instant' && !!sheet.saved[position] && !practice
  const given = changes[position] ?? sheet.saved[position] ?? []
  const dirty = Object.keys(changes).length > 0
  const missing = sheet.items.filter((i) => !sheet.saved[i])
  function edit(next: Record<number, string[]>) {
    setChanges(next)
    if (q.written) study.saveWriting((all) => ({ ...all, [id]: next }))
  }
  function patch(partial: Partial<TestSheet>) {
    const today = todayIn(zone)
    if (expired(sheet, today)) {
      study.setSheets((sheets) => closeExpired(sheets, today))
      notify('Срок сдачи истёк')
      return
    }
    study.setSheets((sheets) => sheets.map((s) => (s.id === id ? { ...s, ...partial } : s)))
  }
  function jump(cursor: number) {
    if (cursor === sheet.cursor && !confirm) return
    if (dirty && cursor !== sheet.cursor) {
      ask(false)
      request(cursor)
      return
    }

    patch({ cursor })
    ask(false)
  }
  function save(clear = false, cursor = sheet.cursor) {
    const saved = { ...sheet.saved }
    if (clear) delete saved[position]
    else saved[position] = given.map((v) => v.trim())
    const after = { ...changes }
    delete after[position]
    edit(after)
    patch({ saved, cursor })
    request(null)
    if (clear) notify('Ответ очищен')
  }
  if (sheet.format === 'paper') return <Paper sheet={sheet} inspect={inspect} />
  if (sheet.done || inspect)
    return <Results sheet={sheet} inspect={inspect} initialQuestion={initialQuestion} />
  if (expired(sheet, todayIn(zone)))
    return (
      <DialogPanel title={sheet.title} onClose={() => show(null)}>
        <p>Срок сдачи истёк. Чтобы продолжить, попросите репетитора продлить срок.</p>
      </DialogPanel>
    )
  return (
    <DialogPanel title={sheet.title} onClose={() => (dirty ? leave(!leaving) : show(null))}>
      {leaving ? (
        <div className="bk-flow">
          <h3>Есть несохранённые ответы</h3>
          <p>Если выйти, пробный ввод исчезнет. Сохранённые ответы останутся.</p>
          <Action onClick={() => leave(false)}>Остаться</Action>
          <Action
            variant="outline"
            onClick={() => {
              edit({})
              show(null)
            }}
          >
            Выйти без сохранения
          </Action>
        </div>
      ) : !sheet.started ? (
        <div className="bk-flow">
          <strong>{sheetTeacher(sheet)}</strong>
          <div className="bk-well">
            <h3>Вопросов — {sheet.items.length}</h3>
            <p>
              {sheet.selfStudy
                ? 'Одна попытка. За каждый правильный краткий ответ начисляется один учебный балл.'
                : practice
                  ? 'Тренажёр без оценки. Проверяйте ответы и пробуйте снова.'
                  : 'Одна попытка. За каждый правильный ответ начисляется один учебный балл.'}
            </p>
            <strong>
              {sheet.due ? 'До ' + pretty(sheet.due) + ', 23:59 МСК' : 'Без ограничения по времени'}
            </strong>
          </div>
          <p>
            {practice
              ? 'Результат тренировки не повлияет на успеваемость.'
              : sheet.reveal === 'instant'
                ? 'После сохранения вы увидите правильный ответ. Исправить свой ответ уже не получится.'
                : sheet.reveal === 'end'
                  ? 'Правильные ответы откроются после сдачи. До этого можно менять ответы.'
                  : 'Сохраняйте ответ на каждый вопрос. До сдачи можно вернуться к любому из них.'}
          </p>
          {sheet.items.some((n) => sheetQuestion(sheet, n).written) && (
            <p>
              Развёрнутые ответы{' '}
              {practice || sheet.selfStudy
                ? 'можно сверить самостоятельно.'
                : 'проверяет репетитор после сдачи.'}
            </p>
          )}
          {sheet.assignment && sheet.due && (
            <small>Когда срок истечёт, в результат попадут только сохранённые ответы.</small>
          )}
          <Action onClick={() => patch({ started: true })}>
            {practice ? 'Начать тренировку' : 'Начать тест'}
          </Action>
        </div>
      ) : next !== null ? (
        <div className="bk-flow">
          <h3>Сохранить ответ перед переходом?</h3>
          <p>
            Без сохранения останется последний подтверждённый ответ. Если его нет, вопрос будет
            пропущен.
          </p>
          <Action
            disabled={!validAnswer(q, given)}
            onClick={() =>
              save(
                false,
                !q.written && (sheet.reveal === 'instant' || practice) ? sheet.cursor : next,
              )
            }
          >
            {!q.written && (sheet.reveal === 'instant' || practice)
              ? 'Сохранить и проверить'
              : 'Сохранить и перейти'}
          </Action>
          <Action
            variant="outline"
            onClick={() => {
              edit({})
              patch({ cursor: next })
              request(null)
            }}
          >
            Перейти без сохранения
          </Action>
          <Action variant="plain" onClick={() => request(null)}>
            Остаться
          </Action>
        </div>
      ) : confirm ? (
        <div className="bk-flow">
          <h3>{practice ? 'Завершить тренировку?' : 'Сдать тест?'}</h3>
          <p>
            Без ответа — {missing.length}. {dirty ? 'Пробный ввод не учитывается. ' : ''}После сдачи
            изменить ответы не получится.
          </p>
          <Action
            variant="outline"
            onClick={() => jump(missing.length ? sheet.items.indexOf(missing[0]!) : sheet.cursor)}
          >
            {missing.length
              ? 'К пропущенному вопросу'
              : practice
                ? 'Продолжить тренировку'
                : 'Продолжить тест'}
          </Action>
          <Action
            onClick={() => {
              patch({ done: true, submittedOn: dateOf(new Date().toISOString(), zone) })
              edit({})
              notify(practice ? 'Тренировка завершена' : 'Тест сдан')
            }}
          >
            Подтвердить сдачу
          </Action>
        </div>
      ) : (
        <ExamDesk
          sheet={sheet}
          dirty={dirty}
          locked={locked}
          given={given}
          jump={jump}
          change={(v) => edit({ [position]: v })}
          patch={patch}
          save={save}
          submit={() => ask(true)}
        />
      )}
    </DialogPanel>
  )
}
