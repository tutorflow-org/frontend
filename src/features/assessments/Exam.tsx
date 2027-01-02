import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Plus, X } from 'lucide-react'
import type { Models } from '../../api/client'
import { Action, Segments, Tag } from '../../ui/fenloop/Controls'
import { useWorkspace } from '../../shared/workspace'
import { materialUrl } from '../../ui/fenloop/RichText'
import { useBank, useDeparture, useTestCommand } from './hooks'
import { examProblems, pageSize, type ExamItem, type Card } from './model'
import { ExamMaterial } from './ExamMaterial'
import { Confirm } from '../../ui/primitives'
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
    queryKey: [...key, 'exam', template.revision, query],
    queryFn: ({ signal }) => tests.questions(template.revision, query, signal),
  })
  return (
    <div className="at-stack">
      <div className="at-between">
        <h3>Номер задания</h3>
        <span>Максимум баллов — {template.maxima[position - 1]}</span>
      </div>
      <div className="at-numbers" role="group" aria-label={'Номер задания ' + template.exam}>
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
                  <strong>
                    {q.revision === 'demo' ? 'Пример' : 'ФИПИ'} № {q.code}
                  </strong>
                  <small>
                    {q.revision === 'demo' ? 'Учебное задание' : 'Проверено ' + q.checked_on}
                  </small>
                </div>
                <ExamMaterial origin={q} content={q.content} />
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

type Template = Models['TemplateView']

function useTemplates() {
  const { key, tests } = useBank()
  return useQuery({
    queryKey: [...key, 'templates'],
    queryFn: ({ signal }) => tests.templates(signal),
    staleTime: 300000,
  })
}
function TemplateOptions({
  items,
  spec,
  pick,
}: {
  items: Template[]
  spec: Template
  pick: (value: Template) => void
}) {
  const exams = [...new Set(items.map((item) => item.exam))]
  const choose = (test: (item: Template) => boolean) => {
    const item = items.find(test)
    if (item && item.revision !== spec.revision) pick(item)
  }
  return (
    <div className="at-exam-select">
      <Segments
        label="Экзамен"
        value={spec.exam}
        options={exams.map((id) => ({ id, label: id }))}
        choose={(name) => choose((item) => item.exam === name)}
      />
      <Segments
        label="Предмет и уровень"
        value={spec.revision}
        options={items
          .filter((item) => item.exam === spec.exam)
          .map((item) => ({ id: item.revision, label: item.subject }))}
        choose={(revision) => choose((item) => item.revision === revision)}
      />
    </div>
  )
}
export function AddOriginal({ add }: { add: (card: Card) => void }) {
  const { key, tests } = useBank()
  const all = useTemplates()
  const [chosen, setChosen] = useState<Template>()
  const original = useQuery({
    queryKey: [...key, 'template'],
    queryFn: ({ signal }) => tests.template(signal),
    enabled: !chosen,
    staleTime: 300000,
  })
  const spec = chosen ?? original.data
  if (!spec) return <Waiting query={original} />
  if (!all.data) return <Waiting query={all} />
  return (
    <div className="at-stack">
      <TemplateOptions items={all.data} spec={spec} pick={setChosen} />
      <ExamPicker
        key={spec.revision}
        template={spec}
        selected={[]}
        pick={({ content, id, source, ...origin }) =>
          add({
            external_id: id,
            blocks: [{ kind: 'text', value: content }],
            options: [],
            keys: [],
            manual: true,
            origin: {
              ...origin,
              source: origin.revision === 'demo' ? 'Демо' : 'ФИПИ',
              url: source,
            },
            max_points: spec.maxima[origin.position - 1]!,
            kind: spec.written.includes(origin.position) ? 'free' : 'short',
          })
        }
      />
    </div>
  )
}
export function Exam() {
  const all = useTemplates()
  const [chosen, setChosen] = useState<Template>()
  if (!all.data) return <Waiting query={all} />
  const spec = chosen ?? all.data[0]
  if (!spec) return <p>Шаблонов пока нет.</p>
  return <BuildExam key={spec.revision} items={all.data} spec={spec} change={setChosen} />
}
function BuildExam({
  items,
  spec,
  change,
}: {
  items: Template[]
  spec: Template
  change: (v: Template) => void
}) {
  const { go, tests } = useBank()
  const { notify } = useWorkspace()
  const [selected, select] = useState<ExamItem[]>([])
  const [full, setFull] = useState(false)
  const [next, request] = useState<Template>()
  const guard = useDeparture(!!selected.length)
  const task = useTestCommand()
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
    const result = await task.run(['assemble', spec.revision, body], (key) =>
      tests.assemble(spec.revision, body, key),
    )
    if (result) {
      guard.allow()
      notify('Работа сохранена в банке')
      go({ entry: result.id }, true)
    }
  }
  return (
    <div className="at-grid">
      <PromptExit blocker={guard.blocker} />
      {next && (
        <Confirm
          title="Сменить шаблон?"
          body="Выбранные задания останутся в каталоге, но текущая подборка будет очищена."
          ok="Сменить"
          onNo={() => request(undefined)}
          onYes={() => change(next)}
        />
      )}
      <TemplateOptions
        items={items}
        spec={spec}
        pick={(v) => (selected.length ? request(v) : change(v))}
      />
      <section className="card at-panel">
        <div className="at-between">
          <h2>
            {spec.subject} · {spec.exam}
            {spec.year ? ' ' + spec.year : ''}
          </h2>
          <Tag>{spec.maxima.length} заданий</Tag>
        </div>
        <p>
          Выберите номер и добавьте задание из каталога. Развёрнутые ответы проверяет репетитор.
        </p>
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
            <details className="at-picked">
              <summary>
                № {q.position} · {q.code}
              </summary>
              <ExamMaterial origin={q} content={q.content} />
            </details>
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
