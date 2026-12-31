import { GraphPad } from './GraphPad'
import { useLayoutEffect, useRef } from 'react'
import { Bookmark, Check, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { Action } from '../../ui/fenloop/Controls'
import RichText from '../../ui/fenloop/RichText'
import { sheetQuestion, autoPoints, type Question, type TestSheet } from '../study'
import { sampleById } from './exam'
import { TaskMaterial, TaskList } from './TaskMaterial'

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
  if (q.pairs) {
    const size = q.pairs.length
    return (
      <fieldset className="qa-match" disabled={locked}>
        <legend>Заполните таблицу ответов</legend>
        <div>
          {q.pairs.map((v, i) => (
            <label key={v}>
              {'АБВГД'[i]}
              <select
                aria-label={'Ответ для ' + 'АБВГД'[i]}
                value={value[i]?.trim() ?? ''}
                onChange={(e) => {
                  const chars = [...value.padEnd(size)]
                  chars[i] = e.target.value || ' '
                  set([chars.join('')])
                }}
              >
                <option value="">–</option>
                {q.list?.map((row, n) => (
                  <option value={n + 1} key={row}>
                    {n + 1}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </fieldset>
    )
  }
  const math = sampleById.get(q.id)?.subject.startsWith('Математика')
  const sequence = q.unordered || q.list || q.digits
  return (
    <label className="qa-short">
      Краткий ответ
      <input
        readOnly={locked}
        value={value}
        aria-label="Краткий ответ"
        inputMode={sequence ? 'numeric' : undefined}
        autoComplete="off"
        placeholder={sequence ? 'Введите цифры' : math ? 'Введите число' : 'Введите ответ'}
        onChange={(e) => set([e.target.value])}
      />
      <small>
        {sequence
          ? q.digits
            ? q.digits + ' цифры без пробелов и запятых'
            : 'Цифры без пробелов и запятых'
          : math
            ? 'Целое число или десятичная дробь'
            : q.word === 'phrase'
              ? 'Запишите слова без пробела'
              : 'Без кавычек и точки в конце'}
      </small>
    </label>
  )
}

export function validAnswer(q: Question, answer: string[]) {
  const value = answer[0] ?? ''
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
  const nav = useRef<HTMLDivElement>(null)
  const section = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const row = nav.current
    const active = row?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (row && active)
      row.scrollLeft = active.offsetLeft - row.clientWidth / 2 + active.offsetWidth / 2
    if (section.current) section.current.scrollTop = 0
  }, [cursor])
  const hasSource = !!q.original || !!q.passage || !!q.visual
  const instructions = (
    <>
      {q.written === 'Сочинение' && q.stem.includes('\n\n') ? (
        <>
          <RichText value={q.stem.split('\n\n')[0]!} />
          <details className="qa-fold">
            <summary>Требования к сочинению</summary>
            <RichText value={q.stem.split('\n\n').slice(1).join('\n\n')} />
          </details>
        </>
      ) : (
        <RichText value={q.stem} />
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
              onClick={() => jump(i)}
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
        <span>
          Сохранено {count} из {items.length}
        </span>
      </div>
      <div className="qa-main" ref={section}>
        <div className="qa-title">
          <div>
            <h3>Задание {sample ? '№ ' + sample.position : cursor + 1}</h3>
            <span>
              {sample && !sheet.variant ? sample.exam + ', ' : ''}
              {q.topic}
            </span>
          </div>
          <button
            aria-pressed={marked}
            className="qa-flag"
            onClick={() =>
              patch({ marks: marked ? marks.filter((x) => x !== id) : [...marks, id] })
            }
          >
            <Bookmark size={18} fill={marked ? 'currentColor' : 'none'} />
            {marked ? 'Отмечено' : 'На потом'}
          </button>
        </div>
        <div className={'qa-body' + (q.passage ? ' qa-reading' : '')}>
          <div key={q.passage?.[0] ?? id} className={'qa-left' + (q.visual ? ' qa-figure' : '')}>
            {hasSource ? <TaskMaterial q={q} /> : instructions}
          </div>
          <div className="qa-right" key={'answer-' + id}>
            {hasSource && !q.original && <div className="qa-prompt">{instructions}</div>}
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
                <Action disabled={!dirty || !ready} onClick={() => save()}>
                  <Check />
                  {practice && !q.written ? 'Проверить ответ' : 'Сохранить ответ'}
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
                  : saved[id]
                    ? 'Ответ сохранён'
                    : q.written
                      ? practice || sheet.selfStudy
                        ? 'Развёрнутый ответ для самопроверки'
                        : 'После сдачи ответ проверит репетитор'
                      : sheet.reveal === 'instant'
                        ? 'После сохранения ответ нельзя изменить'
                        : 'До сдачи ответ можно изменить'}
              </p>
            )}
          </div>
        </div>
      </div>
      <footer className="qa-foot">
        <Action
          variant="outline"
          aria-label="Предыдущий вопрос"
          disabled={!cursor}
          onClick={() => jump(cursor - 1)}
        >
          <ChevronLeft />
          <span>Назад</span>
        </Action>
        <Action
          variant={cursor === items.length - 1 ? 'primary' : 'plain'}
          onClick={submit}
          disabled={dirty}
        >
          {practice ? 'Завершить тренировку' : 'Сдать тест'}
        </Action>
        <Action
          variant="outline"
          aria-label="Следующий вопрос"
          disabled={cursor === items.length - 1}
          onClick={() => jump(cursor + 1)}
        >
          <span>Далее</span>
          <ChevronRight />
        </Action>
      </footer>
    </div>
  )
}
