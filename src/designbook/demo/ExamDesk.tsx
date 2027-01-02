import { GraphPad } from './GraphPad'
import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Bookmark, Check, LayoutGrid, RotateCcw, Sigma } from 'lucide-react'
import { DecimalField } from '../../ui/fenloop/DecimalField'
import { AnswerGrid } from '../../ui/fenloop/AnswerGrid'
import '../../ui/fenloop/exam-marker.css'
import { Action } from '../../ui/fenloop/Controls'
import RichText from '../../ui/fenloop/RichText'
import { sheetQuestion, autoPoints, decimalAnswer, type Question, type TestSheet } from '../study'
import { sampleById } from './exam'
import { TaskMaterial, TaskList } from './TaskMaterial'

function numericTask(q: Question) {
  return (
    !q.options &&
    !q.list &&
    !q.unordered &&
    !q.digits &&
    !q.written &&
    sampleById.get(q.id)?.subject.startsWith('Математика')
  )
}

function Answer({
  q,
  given,
  set,
  locked,
}: {
  q: Question
  given: string[]
  set: (v: string[]) => void
  locked: boolean
}) {
  const editor = useRef<HTMLTextAreaElement>(null)
  const [symbols, setSymbols] = useState(false)
  const value = given[0] ?? ''
  const multi = q.multiple ?? q.correct.length > 1
  if (q.options)
    return (
      <fieldset className="qa-checks" disabled={locked}>
        <legend>{multi ? 'Выберите несколько вариантов' : 'Выберите один вариант'}</legend>
        {q.options.map((s) => (
          <label key={s}>
            <input
              name="opt"
              type={multi ? 'checkbox' : 'radio'}
              checked={given.includes(s)}
              onChange={() =>
                set(
                  multi ? (given.includes(s) ? given.filter((a) => a !== s) : [...given, s]) : [s],
                )
              }
            />
            {s}
          </label>
        ))}
      </fieldset>
    )
  if (q.written) {
    const count = value.match(/[\p{L}\d]+(?:[-‑][\p{L}\d]+)*/gu)?.length ?? 0
    const theme = given[1] ?? '13.1'
    return (
      <div className="qa-long">
        {q.themes && (
          <fieldset disabled={locked}>
            <legend>Тема сочинения</legend>
            {q.themes.map((v, i) => (
              <label key={v}>
                <input
                  type="radio"
                  name="theme"
                  checked={theme === '13.' + (i + 1)}
                  onChange={() => set([value, '13.' + (i + 1)])}
                />
                <span>
                  <b>13.{i + 1}</b> {v}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <label>
          {q.written}
          <textarea
            ref={editor}
            value={value}
            readOnly={locked}
            onChange={(e) =>
              set(q.themes ? [e.target.value, theme] : [e.target.value, ...given.slice(1)])
            }
            rows={q.minWords ? 6 : 9}
            placeholder={
              q.written === 'Решение' ? 'Запишите ход решения и ответ' : 'Начните писать здесь'
            }
          />
        </label>
        {q.written === 'Решение' && !locked && (
          <div className="qa-symbols">
            <button type="button" aria-expanded={symbols} onClick={() => setSymbols(!symbols)}>
              <Sigma size={16} /> Символы
            </button>
            {symbols && (
              <div role="group" aria-label="Математические символы">
                {[...'−±×÷√²³π∞≤≥≠≈∈∠°'].map((symbol) => (
                  <button
                    type="button"
                    key={symbol}
                    onClick={() => {
                      const target = editor.current!
                      const { selectionStart: start, selectionEnd: end } = target
                      set([value.slice(0, start) + symbol + value.slice(end), ...given.slice(1)])
                      target.focus()
                      requestAnimationFrame(() => target.setSelectionRange(start + 1, start + 1))
                    }}
                  >
                    {symbol}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {q.minWords && (
          <div className="qa-caption">
            <span>
              Слов в тексте <b>{count}</b>
            </span>
            <span>Минимум {q.minWords}</span>
          </div>
        )}
      </div>
    )
  }
  if (q.list) {
    return (
      <fieldset className="qa-match">
        <legend>
          {q.pairs ? 'Таблица ответов' : q.unordered ? 'Верные варианты' : 'Вариант ответа'}
        </legend>
        <AnswerGrid
          rows={q.pairs?.length ?? 0}
          columns={q.list.length}
          value={value}
          onChange={(v) => set([v])}
          disabled={locked}
          multiple={q.unordered}
        />
        <small>
          {q.pairs
            ? 'Выберите номер для каждой буквы'
            : q.unordered
              ? 'Можно выбрать несколько вариантов'
              : 'Выберите один вариант'}
        </small>
      </fieldset>
    )
  }
  if (numericTask(q))
    return <DecimalField value={value} onChange={(v) => set([v])} readOnly={locked} />
  const sequence = q.unordered || q.digits
  return (
    <div className="qa-short">
      <label>
        {sampleById.get(q.id)?.subject === 'Русский язык' ? 'Ваш ответ' : 'Краткий ответ'}
        <input
          readOnly={locked}
          value={value}
          aria-label="Краткий ответ"
          inputMode={sequence ? 'numeric' : undefined}
          autoComplete="off"
          placeholder={sequence ? 'Введите цифры' : 'Введите ответ'}
          onChange={(e) => set([e.target.value])}
        />
      </label>
      <small>
        {sequence
          ? q.digits
            ? q.digits + ' цифры без пробелов и запятых'
            : 'Цифры без пробелов и запятых'
          : q.word === 'phrase'
            ? 'Запишите слова без пробела'
            : null}
      </small>
    </div>
  )
}

export function validAnswer(q: Question, answer: string[]) {
  const value = answer[0] ?? ''
  if (numericTask(q)) return decimalAnswer(value) !== null
  if (q.pairs) return value.length === q.pairs.length && /^\d+$/.test(value)
  if (q.digits) return new RegExp('^\\d{' + q.digits + '}$').test(value)
  if (q.unordered || q.list) return /^\d+$/.test(value)
  return !!value.trim() || !!(q.sketch && answer.length > 1)
}

export function ExamDesk({
  sheet,
  given,
  change,
  jump,
  save,
  patch,
  submit,
  dirty,
  locked,
}: {
  sheet: TestSheet
  given: string[]
  change: (v: string[]) => void
  jump: (index: number) => void
  save: (clear?: boolean) => void
  patch: (p: Partial<TestSheet>) => void
  submit: () => void
  dirty: boolean
  locked: boolean
}) {
  const { cursor, items, marks, saved } = sheet
  const id = items[cursor]!
  const q = sheetQuestion(sheet, id)
  const sample = sampleById.get(q.id)
  const count = Object.keys(saved).length
  const marked = marks.includes(id)
  const practice = sheet.format === 'practice'
  const ready = validAnswer(q, given)
  const [overview, setOverview] = useState(false)
  const nav = useRef<HTMLDivElement>(null)
  const section = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const row = nav.current
    const active = row?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (row && active && !overview)
      row.scrollLeft = active.offsetLeft - row.clientWidth / 2 + active.offsetWidth / 2
    if (section.current) section.current.scrollTop = 0
  }, [cursor, overview])
  const sharedText = q.passage || q.original
  const lines = q.stem.split('\n\n')
  const excerpt =
    sample?.subject === 'Русский язык' && !q.written && lines.length === 2 && !q.stem.includes('$')
  const textStart =
    q.passage && sheet.variant
      ? items.findIndex((n) => sheetQuestion(sheet, n).passage === q.passage)
      : -1
  const textEnd =
    q.passage && sheet.variant
      ? items.findLastIndex((n) => sheetQuestion(sheet, n).passage === q.passage)
      : -1
  const instructions = (
    <>
      {excerpt ? (
        <>
          <RichText value={lines[0]!} />
          <div className="qa-excerpt">
            {lines[1]!
              .split(/(\(\d+\))/)
              .map((part, i) => (i % 2 ? <sup key={i}>{part}</sup> : part))}
          </div>
        </>
      ) : q.written === 'Сочинение' && lines.length > 1 ? (
        <>
          <RichText value={lines[0]!} />
          <details className="qa-fold">
            <summary>Требования к сочинению</summary>
            <RichText value={lines.slice(1).join('\n\n')} />
          </details>
        </>
      ) : (
        <RichText value={q.stem} />
      )}
      {q.visual && (
        <div className="qa-figure">
          <TaskMaterial q={q} />
        </div>
      )}
      {q.sketch && (
        <GraphPad paths={given.slice(1)} change={(paths) => change([given[0] ?? '', ...paths])} />
      )}
      <TaskList q={q} preview />
    </>
  )
  const feedback =
    (locked || (practice && saved[id] && !dirty)) && (!sheet.scores || id in sheet.scores)
  return (
    <div className="qa-desk" data-ui="exam-desk">
      <div className="qa-progress">
        <button
          type="button"
          className="qa-grid-toggle"
          aria-label="Все задания"
          aria-expanded={overview}
          onClick={() => setOverview(!overview)}
        >
          <LayoutGrid size={18} />
        </button>
        <div ref={nav} className="qa-numbers" aria-label="Задания">
          {items.map((n, i) => (
            <button
              type="button"
              className={saved[n] ? 'qa-saved' : ''}
              key={n}
              aria-label={
                'Вопрос ' +
                (i + 1) +
                (saved[n] ? ', сохранён' : '') +
                (marks.includes(n) ? ', отмечен' : '')
              }
              title={sheetQuestion(sheet, n).topic}
              aria-pressed={cursor === i}
              onClick={() => {
                setOverview(false)
                jump(i)
              }}
            >
              {i + 1}
              {marks.includes(n) ? (
                <Bookmark size={12} fill="currentColor" />
              ) : saved[n] ? (
                <Check size={12} />
              ) : null}
            </button>
          ))}
        </div>
        <Action className="qa-finish" variant="outline" onClick={submit} disabled={dirty}>
          {practice ? 'Завершить тренировку' : 'Сдать тест'}
        </Action>
      </div>
      <div className="qa-main" ref={section}>
        <div className="qa-title">
          <div>
            <h3 className="fl-exam-marker">
              Задание {sample ? '№ ' + sample.position : cursor + 1}
            </h3>
            <span>
              {sample && !sheet.variant ? sample.exam + ', ' : ''}
              {q.topic}
            </span>
          </div>
          <button
            aria-label={marked ? 'Отмечено' : 'На потом'}
            aria-pressed={marked}
            className="qa-flag"
            onClick={() =>
              patch({ marks: marked ? marks.filter((x) => x !== id) : [...marks, id] })
            }
          >
            <Bookmark size={18} fill={marked ? 'currentColor' : 'none'} />
            <span>{marked ? 'Отмечено' : 'На потом'}</span>
          </button>
        </div>
        <div className={'qa-body' + (q.passage ? ' qa-reading' : '')}>
          <div key={q.passage?.[0] ?? id} className="qa-left">
            {sharedText ? (
              <TaskMaterial
                q={q}
                textTitle={
                  textEnd > textStart
                    ? 'Текст к заданиям ' + (textStart + 1) + '–' + (textEnd + 1)
                    : 'Текст к заданию'
                }
              />
            ) : (
              instructions
            )}
          </div>
          <div className="qa-right" key={'answer-' + id}>
            {q.passage && !q.original && <div className="qa-prompt">{instructions}</div>}
            <Answer q={q} given={given} set={change} locked={locked} />
            {feedback ? (
              <div className="qa-feedback" role="status">
                <strong>
                  {q.written
                    ? 'Для самопроверки'
                    : autoPoints(sheet, id)
                      ? 'Верно'
                      : practice
                        ? 'Пока неверно. Попробуйте ещё раз.'
                        : 'Неверно'}
                </strong>
                {q.written && <p>{q.correct[0]}</p>}
                {locked && q.correct.length > 0 && <p>Правильный ответ — {q.correct.join(', ')}</p>}
              </div>
            ) : null}
            {!locked && (
              <div className="qa-actions">
                <Action
                  className={saved[id] && !dirty ? 'qa-confirmed' : ''}
                  disabled={!dirty || !ready}
                  onClick={() => save()}
                >
                  {saved[id] && !dirty ? (
                    <>
                      <Check /> Сохранено
                    </>
                  ) : practice && !q.written ? (
                    'Проверить ответ'
                  ) : (
                    'Сохранить ответ'
                  )}
                </Action>
                {(dirty || saved[id]) && (
                  <Action variant="plain" onClick={() => save(true)}>
                    <RotateCcw />
                    Очистить
                  </Action>
                )}
              </div>
            )}
            {!feedback && (
              <p role="status" className="qa-status">
                {dirty
                  ? q.pairs && !ready
                    ? 'Выберите цифру для каждой буквы'
                    : !ready && given[0]
                      ? 'Проверьте формат ответа'
                      : q.written
                        ? 'Это черновик. Сохраните ответ перед сдачей.'
                        : 'Есть несохранённые изменения'
                  : q.written
                    ? practice || sheet.selfStudy
                      ? 'Развёрнутый ответ для самопроверки'
                      : 'После сдачи ответ проверит репетитор'
                    : sheet.reveal === 'instant'
                      ? 'После сохранения ответ нельзя изменить'
                      : null}
              </p>
            )}
          </div>
        </div>
      </div>
      <footer className="qa-foot">
        <Action
          variant="plain"
          aria-label="Предыдущий вопрос"
          disabled={!cursor}
          onClick={() => jump(cursor - 1)}
        >
          <ArrowLeft />
          <span>Назад</span>
        </Action>
        <div className="qa-meter" role="status">
          Сохранено{' '}
          <strong>
            {count} из {items.length}
          </strong>
          <div>
            <i style={{ width: (100 * count) / items.length + '%' }} />
          </div>
        </div>
        <Action
          variant="plain"
          aria-label="Следующий вопрос"
          disabled={cursor === items.length - 1}
          onClick={() => jump(cursor + 1)}
        >
          <span>Далее</span>
          <ArrowRight />
        </Action>
      </footer>
    </div>
  )
}
