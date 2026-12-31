import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Plus, X } from 'lucide-react'
import type { Models } from '../../api/client'
import { Action, Segments, Tag } from '../../ui/fenloop/Controls'
import { useWorkspace } from '../../shared/workspace'
import { materialUrl } from '../../ui/fenloop/RichText'
import { useBank, useDeparture, useTestCommand } from './hooks'
import { examProblems, pageSize, type ExamItem, type Card } from './model'
import { Feedback, PageButtons, PromptExit, Waiting } from './Shared'

export function ExamPicker({
  template,
  selected,
  pick,
}: {
  template: Models['TemplateView']
  selected: ExamItem[]
  pick: (item: ExamItem) => void
}) {
  const [position, setPosition] = useState(1)
  const [offset, setOffset] = useState(0)
  const { key, tests } = useBank()
  const query = { position, offset, limit: pageSize + 1 }
  const items = useQuery({
    queryKey: [...key, 'exam', query],
    queryFn: ({ signal }) => tests.questions(query, signal),
  })
  return (
    <div className="at-stack">
      <div className="at-between">
        <h3>Номер задания</h3>
        <span>Максимум баллов — {template.maxima[position - 1]}</span>
      </div>
      <div className="at-numbers" role="group" aria-label="Номер задания ЕГЭ">
        {template.maxima.map((_, i) => (
          <button
            type="button"
            key={i}
            aria-pressed={i + 1 === position}
            onClick={() => {
              setPosition(i + 1)
              setOffset(0)
            }}
          >
            {i + 1}
            {selected.some((q) => q.position === i + 1) && <Check size={14} aria-label="Выбрано" />}
          </button>
        ))}
      </div>
      {!items.data ? (
        <Waiting query={items} />
      ) : (
        <>
          {!items.data.length && (
            <p>Для № {position} пока нет проверенных заданий. Выберите другой номер.</p>
          )}
          {items.data.slice(0, pageSize).map((q) => {
            const chosen = selected.some((item) => item.id === q.id)
            return (
              <article className="at-frame" data-ui="exam-question" data-entity={q.id} key={q.id}>
                <div className="at-between">
                  <strong>ФИПИ № {q.code}</strong>
                  <small>Проверено {q.checked_on}</small>
                </div>
                {q.passage && <blockquote>{q.passage}</blockquote>}
                <p className="at-text">{q.content}</p>
                <div className="at-between">
                  {materialUrl(q.source) && (
                    <a className="link" href={q.source} target="_blank" rel="noreferrer">
                      Источник
                    </a>
                  )}
                  <Action variant={chosen ? 'quiet' : 'outline'} onClick={() => pick(q)}>
                    {chosen ? <Check /> : <Plus />}
                    {chosen
                      ? 'Убрать'
                      : selected.some((item) => item.position === position)
                        ? 'Заменить'
                        : 'Добавить'}
                  </Action>
                </div>
              </article>
            )
          })}
          <PageButtons offset={offset} total={items.data.length} set={setOffset} />
        </>
      )}
    </div>
  )
}

export function AddOriginal({ add }: { add: (card: Card) => void }) {
  const { key, tests } = useBank()
  const template = useQuery({
    queryKey: [...key, 'template'],
    queryFn: ({ signal }) => tests.template(signal),
  })
  if (!template.data) return <Waiting query={template} />
  const spec = template.data
  return (
    <ExamPicker
      template={spec}
      selected={[]}
      pick={(q) =>
        add({
          external_id: q.id,
          blocks: [{ kind: 'text', value: q.content }],
          options: [],
          keys: [],
          manual: true,
          origin: {
            source: 'ФИПИ',
            url: q.source,
            code: q.code,
            revision: q.revision,
            position: q.position,
            passage: q.passage,
            checked_on: q.checked_on,
          },
          max_points: spec.maxima[q.position - 1]!,
          kind: q.position === 27 ? 'free' : 'short',
        })
      }
    />
  )
}

export function Exam() {
  const { go, tests, key } = useBank()
  const { notify } = useWorkspace()
  const [selected, select] = useState<ExamItem[]>([])
  const [full, setFull] = useState(false)
  const guard = useDeparture(!!selected.length)
  const task = useTestCommand()
  const template = useQuery({
    queryKey: [...key, 'template'],
    queryFn: ({ signal }) => tests.template(signal),
  })
  if (!template.data) return <Waiting query={template} />
  const spec = template.data
  const { missing, incompatible } = examProblems(spec, selected, full)
  function pick(q: ExamItem) {
    const others = selected.filter((item) => item.position !== q.position)
    select(
      selected.some((item) => item.id === q.id)
        ? others
        : [...others, q].sort((a, b) => a.position - b.position),
    )
  }
  async function assemble() {
    const body = { questions: selected.map((q) => q.id), full }
    const result = await task.run(['assemble', body], (key) => tests.assemble(body, key))
    if (result) {
      guard.allow()
      notify('Работа сохранена в банке')
      go({ entry: result.id }, true)
    }
  }
  return (
    <div className="at-grid">
      <PromptExit blocker={guard.blocker} />
      <section className="card at-panel">
        <div className="at-between">
          <h2>
            {spec.subject}, ЕГЭ {spec.year}
          </h2>
          <Tag>{spec.maxima.length} заданий</Tag>
        </div>
        <p>Оригиналы из проверенного каталога ФИПИ. Ответы проверяет репетитор.</p>
        {materialUrl(spec.specs_url) && (
          <a className="link" href={spec.specs_url} target="_blank" rel="noreferrer">
            Спецификация экзамена
          </a>
        )}
        <ExamPicker template={spec} selected={selected} pick={pick} />
      </section>
      <section className="card at-panel at-aside">
        <h2>
          Выбрано {selected.length} из {spec.maxima.length}
        </h2>
        <Segments
          label="Объём варианта"
          value={full ? 'full' : 'training'}
          options={[
            { id: 'training', label: 'Подборка' },
            { id: 'full', label: 'Весь вариант' },
          ]}
          choose={(v) => setFull(v === 'full')}
        />
        {full && <small>Время по шаблону — {spec.minutes} мин.</small>}
        {selected.map((q) => (
          <div key={q.id} className="at-between">
            <span>
              № {q.position}, код {q.code}
            </span>
            <Action variant="plain" aria-label={'Убрать № ' + q.position} onClick={() => pick(q)}>
              <X />
            </Action>
          </div>
        ))}
        {!!missing.length && <p>Осталось добавить № {missing.join(', ')}.</p>}
        {!!incompatible.length && (
          <p>Для № {incompatible.join(', ')} нужен один и тот же исходный текст.</p>
        )}
        <Feedback error={task.error} />
        <Action
          busy={task.pending}
          disabled={!selected.length || !!missing.length || !!incompatible.length}
          onClick={() => void assemble()}
        >
          Сохранить в банк
        </Action>
      </section>
    </div>
  )
}
