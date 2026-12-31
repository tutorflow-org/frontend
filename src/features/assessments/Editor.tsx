import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react'
import type { Models } from '../../api/client'
import { useWorkspace } from '../../shared/workspace'
import { Action, Segments, Tag } from '../../ui/fenloop/Controls'
import { useBank, useDeparture, useTestCommand } from './hooks'
import { asInput, blankCard, kinds, pageSize, type Card, type Entry } from './model'
import { Attached, Back, CardView, Feedback, PageButtons, PromptExit, Waiting } from './Shared'
import { AddOriginal } from './Exam'

function FromCatalog({ add }: { add: (card: Card) => void }) {
  const { key, tests } = useBank()
  const cache = useQueryClient()
  const [offset, setOffset] = useState(0)
  const [search, find] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const query = { kind: 'card' as const, search, offset, limit: pageSize + 1 }
  const cards = useQuery({
    queryKey: [...key, 'catalog', query],
    queryFn: ({ signal }) => tests.catalog(query, signal),
  })
  async function insert(item: Models['AssessmentSummary']) {
    wait(true)
    try {
      const data = await cache.fetchQuery({
        queryKey: [...key, 'entry', item.id],
        queryFn: ({ signal }) => tests.get(item.id, signal),
      })
      if (!data.ready || !data.cards[0] || data.version_id !== item.version_id) {
        warn('Карточка изменилась. Выберите её ещё раз.')
        await cards.refetch()
        return
      }
      add({ ...data.cards[0], bank_version_id: data.version_id })
    } catch {
      warn('Не удалось открыть карточку. Повторите выбор.')
    } finally {
      wait(false)
    }
  }
  return (
    <section className="at-frame">
      <label>
        Мои карточки
        <input
          type="search"
          value={search}
          maxLength={200}
          onChange={(e) => {
            find(e.target.value)
            setOffset(0)
          }}
        />
      </label>
      {!cards.data ? (
        <Waiting query={cards} />
      ) : (
        <>
          {!cards.data.length && <p>Готовых карточек по запросу нет.</p>}
          {cards.data.slice(0, pageSize).map((c) => (
            <button
              type="button"
              className="at-list-row"
              disabled={busy || !c.ready}
              key={c.id}
              onClick={() => void insert(c)}
            >
              <Plus />
              <span>
                {c.title || 'Без названия'}
                {!c.ready && ' (черновик)'}
              </span>
            </button>
          ))}
          <PageButtons total={cards.data.length} offset={offset} set={setOffset} />
        </>
      )}
      <Feedback error={error} />
    </section>
  )
}

type Block = Models['Block']
function AddFile({ add }: { add: (block: Block) => void }) {
  const { api, profile } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const [open, expand] = useState(false)
  const [file, setFile] = useState<File>()
  const [search, find] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const task = useTestCommand()
  const query = { scope: 'library' as const, search, offset, limit: pageSize + 1 }
  const list = useQuery({
    enabled: open,
    queryKey: ['workspace', 'materials', profile.id, query],
    queryFn: ({ signal }) => api.materials(query, signal),
  })
  const [uploadKey, setKey] = useState('')
  async function upload() {
    if (!file) return
    const c = new AbortController()
    controller.current = c
    const item = await task.run(['upload', uploadKey], (key) =>
      api.uploadMaterial(file, key, c.signal),
    )
    if (item && !c.signal.aborted) {
      add({ kind: file.type.startsWith('image/') ? 'image' : 'file', value: item.id })
      expand(false)
      setFile(undefined)
    }
  }
  if (!open)
    return (
      <Action variant="outline" onClick={() => expand(true)}>
        Рисунок или файл
      </Action>
    )
  return (
    <div className="at-frame">
      <label>
        PDF, JPEG или PNG до 25 МБ
        <input
          type="file"
          accept=".jpeg,.jpg,.png,.pdf"
          disabled={task.pending}
          onChange={(e) => {
            setKey(crypto.randomUUID())
            setFile(e.target.files?.[0])
          }}
        />
      </label>
      <div className="at-row">
        <Action busy={task.pending} disabled={!file} onClick={() => void upload()}>
          Прикрепить
        </Action>
        <Action
          variant="plain"
          disabled={task.pending}
          onClick={() => {
            expand(false)
            setFile(undefined)
          }}
        >
          Отмена
        </Action>
      </div>
      <Feedback error={task.error} />
      <label>
        Или найти в материалах
        <input
          type="search"
          maxLength={200}
          value={search}
          onChange={(e) => {
            find(e.target.value)
            setOffset(0)
          }}
        />
      </label>
      {!list.data ? (
        <Waiting query={list} />
      ) : (
        <>
          {list.data.slice(0, pageSize).map((m) => (
            <button
              type="button"
              disabled={task.pending}
              key={m.id}
              className="link"
              onClick={() => {
                add({ kind: m.kind.startsWith('image/') ? 'image' : 'file', value: m.id })
                expand(false)
                setFile(undefined)
              }}
            >
              {m.title}
            </button>
          ))}
          <PageButtons total={list.data.length} offset={offset} set={setOffset} />
        </>
      )}
    </div>
  )
}

function EditCard({ card, patch }: { card: Card; patch: (change: Partial<Card>) => void }) {
  const select = card.kind === 'single' || card.kind === 'multiple'
  const manual = card.kind === 'free' || card.kind === 'file'
  const add = (block: Block) => patch({ blocks: [...card.blocks, block] })
  if (card.bank_version_id || card.external_id)
    return (
      <section className="at-stack">
        <CardView card={card} number={1} showKey />
        <small>
          {card.external_id
            ? 'Оригинал ФИПИ сохраняется с указанием источника.'
            : 'Копия из банка. Измените исходную карточку для следующих работ.'}
        </small>
      </section>
    )
  return (
    <div className="at-stack">
      <label>
        Заголовок вопроса
        <input
          value={card.title ?? ''}
          maxLength={200}
          onChange={(e) => patch({ title: e.target.value })}
        />
      </label>
      {card.blocks.map(({ kind, value }, i) => (
        <div className="at-edit-row" key={i}>
          {kind === 'file' || kind === 'image' ? (
            <Attached id={value} image={kind === 'image'} label={'Вложение ' + (i + 1)} />
          ) : (
            <label>
              {kind === 'formula' ? 'Формула LaTeX' : kind === 'link' ? 'Ссылка' : 'Условие'}
              <textarea
                value={value}
                maxLength={20000}
                rows={kind === 'text' ? 4 : 2}
                onChange={(e) =>
                  patch({
                    blocks: card.blocks.map((b, n) =>
                      i === n ? { ...b, value: e.target.value } : b,
                    ),
                  })
                }
              />
            </label>
          )}
          <Action
            variant="plain"
            aria-label={'Убрать блок ' + (i + 1)}
            onClick={() => patch({ blocks: card.blocks.filter((_, n) => n !== i) })}
          >
            <X />
          </Action>
        </div>
      ))}
      {card.blocks.length < 50 && (
        <div className="at-row">
          <Action variant="outline" onClick={() => add({ kind: 'text', value: '' })}>
            Текст
          </Action>
          <Action variant="outline" onClick={() => add({ kind: 'formula', value: '' })}>
            Формула
          </Action>
          <Action variant="outline" onClick={() => add({ kind: 'link', value: '' })}>
            Ссылка
          </Action>
          <AddFile add={add} />
        </div>
      )}
      <div className="at-two">
        <label>
          Формат ответа
          <select
            value={card.kind}
            onChange={(e) => {
              const kind = e.target.value as Card['kind']
              const nextSelect = kind === 'single' || kind === 'multiple'
              patch({
                kind,
                options: nextSelect ? (select ? card.options : ['', '']) : [],
                keys:
                  nextSelect && select ? card.keys.slice(0, kind === 'single' ? 1 : undefined) : [],
                manual: kind === 'free' || kind === 'file',
              })
            }}
          >
            {Object.entries(kinds).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Баллы
          <input
            type="number"
            min={0.5}
            step={0.5}
            max={100000}
            required
            value={card.max_points || ''}
            onChange={(e) => patch({ max_points: Number(e.target.value) })}
          />
        </label>
      </div>
      {select && (
        <div className="at-stack">
          <p>Отметьте верные варианты.</p>
          {card.options.map((o, i) => (
            <div key={i} className="at-edit-row">
              <input
                aria-label={'Верный вариант ' + (i + 1)}
                type={card.kind === 'single' ? 'radio' : 'checkbox'}
                name="correct-option"
                disabled={!o.trim()}
                checked={card.keys.includes(o)}
                onChange={(e) =>
                  patch({
                    keys: e.target.checked
                      ? card.kind === 'single'
                        ? [o]
                        : [...card.keys, o]
                      : card.keys.filter((k) => k !== o),
                  })
                }
              />
              <input
                aria-label={'Вариант ' + (i + 1)}
                maxLength={500}
                value={o}
                onChange={(e) =>
                  patch({
                    options: card.options.map((v, n) => (n === i ? e.target.value : v)),
                    keys: card.keys.map((k) => (k === o ? e.target.value : k)).filter(Boolean),
                  })
                }
              />
              <Action
                variant="plain"
                aria-label={'Убрать вариант ' + (i + 1)}
                onClick={() =>
                  patch({
                    options: card.options.filter((_, n) => i !== n),
                    keys: card.keys.filter((k) => k !== o),
                  })
                }
              >
                <X />
              </Action>
            </div>
          ))}
          {card.options.length < 50 && (
            <Action variant="outline" onClick={() => patch({ options: [...card.options, ''] })}>
              Ещё вариант
            </Action>
          )}
        </div>
      )}
      {card.kind === 'short' && (
        <label>
          Верные ответы, по одному в строке
          <textarea
            rows={2}
            value={card.keys.join('\n')}
            onChange={(e) => patch({ keys: e.target.value ? e.target.value.split('\n') : [] })}
          />
        </label>
      )}
      {!manual && (
        <label className="at-check">
          <input
            type="checkbox"
            checked={card.manual}
            onChange={(e) => patch({ manual: e.target.checked })}
          />
          Проверю вручную
        </label>
      )}
      {(manual || card.manual || !card.keys.length) && (
        <small>Этот ответ проверит репетитор.</small>
      )}
      <details>
        <summary>Обратная связь</summary>
        {(['correct_feedback', 'partial_feedback', 'incorrect_feedback'] as const).map(
          (field, i) => (
            <label key={field}>
              {['Верно', 'Частично верно', 'Неверно'][i]}
              <textarea
                rows={2}
                maxLength={10000}
                value={card[field] ?? ''}
                onChange={(e) => patch({ [field]: e.target.value })}
              />
            </label>
          ),
        )}
      </details>
    </div>
  )
}

export function Editor({
  initial,
  include,
  kind = 'test',
}: {
  initial?: Entry
  include?: Entry
  kind?: 'test' | 'card'
}) {
  const { tests, go } = useBank()
  const { notify } = useWorkspace()
  const [original] = useState(initial)
  const card = (original?.kind ?? kind) === 'card'
  const [title, rename] = useState(original?.title ?? include?.title ?? '')
  const [subject, setSubject] = useState(original?.subject ?? include?.subject ?? '')
  const [tags, setTags] = useState(original?.tags.join(', ') ?? '')
  const [instruction, explain] = useState(original?.instruction ?? '')
  const [cards, change] = useState<Card[]>(
    () =>
      original?.cards ??
      (include ? [{ ...include.cards[0]!, bank_version_id: include.version_id }] : [blankCard()]),
  )
  const [index, focus] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [preview, show] = useState(false)
  const [picker, choose] = useState<'bank' | 'exam'>()
  const task = useTestCommand()
  const guard = useDeparture(dirty)
  const current = cards[index]
  function update(items: Card[], n = index) {
    setDirty(true)
    change(items)
    focus(Math.max(0, Math.min(n, items.length - 1)))
    show(false)
    choose(undefined)
  }
  function add(item: Card) {
    if (cards.length === 1 && JSON.stringify(current) === JSON.stringify(blankCard()))
      update([item])
    else if (!card && cards.length < 200) update([...cards, item], cards.length)
  }
  function move(direction: number) {
    const next = cards.slice()
    next.splice(index, 1)
    next.splice(index + direction, 0, current!)
    update(next, index + direction)
  }
  async function save() {
    const body: Models['AssessmentInput'] = {
      title,
      subject: subject || null,
      instruction,
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      kind: card ? 'card' : 'test',
      cards: cards.map(asInput),
    }
    if ((body.tags?.length ?? 0) > 50 || body.tags?.some((tag) => tag.length > 200)) {
      task.setError('Укажите до 50 меток. В каждой может быть до 200 символов.')
      return
    }
    const invalid = cards.findIndex(
      (c) =>
        !c.max_points ||
        c.max_points > 100000 ||
        !Number.isInteger(2 * c.max_points) ||
        c.keys.length > 100 ||
        c.keys.some((k) => k.length > 500),
    )
    if (invalid >= 0) {
      focus(invalid)
      show(false)
      choose(undefined)
      task.setError(
        'Вопрос № ' +
          (invalid + 1) +
          '. Укажите от 0,5 до 100 000 баллов с шагом 0,5 и до 100 ответов по 500 символов.',
      )
      return
    }
    const result = await task.run(['save', original?.id, original?.version_id, body], (key) =>
      original
        ? tests.save(original.id, { ...body, version_id: original.version_id }, key)
        : tests.create(body, key),
    )
    if (result) {
      guard.allow()
      notify('Сохранено в банке')
      go({ entry: result.id, from: card ? original?.version_id : undefined }, true)
    }
  }
  return (
    <>
      <PromptExit blocker={guard.blocker} />
      <Back
        onClick={() => go({ entry: original?.id ?? include?.id, tab: card ? 'cards' : undefined })}
      />
      <form
        className="at-grid"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
        onChange={() => setDirty(true)}
      >
        <fieldset className="card at-panel at-aside" disabled={task.pending}>
          <h2>{card ? 'Карточка' : 'Сборка теста'}</h2>
          <label>
            Название
            <input value={title} maxLength={200} onChange={(e) => rename(e.target.value)} />
          </label>
          <label>
            Предмет
            <input value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
          </label>
          <label>
            Метки через запятую
            <input value={tags} onChange={(e) => setTags(e.target.value)} />
          </label>
          <label>
            Инструкция
            <textarea
              rows={3}
              maxLength={20000}
              value={instruction}
              onChange={(e) => explain(e.target.value)}
            />
          </label>
          {!card && (
            <>
              <div className="at-between">
                <h3>Вопросы</h3>
                <Tag>{cards.length} из 200</Tag>
              </div>
              <div className="at-numbers">
                {cards.map((q, i) => (
                  <button
                    type="button"
                    key={i}
                    title={q.title || kinds[q.kind]}
                    aria-pressed={i === index}
                    onClick={() => {
                      focus(i)
                      choose(undefined)
                      show(false)
                    }}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
              {cards.length < 200 && (
                <div className="at-row">
                  <Action
                    variant="outline"
                    onClick={() => update([...cards, blankCard()], cards.length)}
                  >
                    <Plus />
                    Новый вопрос
                  </Action>
                  <Action variant="outline" onClick={() => choose('bank')}>
                    Из банка
                  </Action>
                  <Action variant="outline" onClick={() => choose('exam')}>
                    ФИПИ
                  </Action>
                </div>
              )}
            </>
          )}
          <Feedback error={task.error} />
          <Action type="submit" busy={task.pending}>
            Сохранить в банк
          </Action>
          <small>Незаконченные вопросы можно сохранить в черновике.</small>
        </fieldset>
        <fieldset className="card at-panel" disabled={task.pending}>
          {picker ? (
            <>
              <div className="at-between">
                <h2>Добавить вопрос</h2>
                <Action variant="plain" onClick={() => choose(undefined)}>
                  Отмена
                </Action>
              </div>
              {picker === 'bank' ? <FromCatalog add={add} /> : <AddOriginal add={add} />}
            </>
          ) : current ? (
            <div key={index} className="at-stack">
              <div className="at-between">
                <h2>Вопрос {index + 1}</h2>
                <Segments
                  label="Вид вопроса"
                  value={preview ? 'view' : 'edit'}
                  choose={(v) => show(v === 'view')}
                  options={[
                    { id: 'edit', label: 'Редактор' },
                    { id: 'view', label: 'Как у ученика' },
                  ]}
                />
              </div>
              {preview ? (
                <CardView card={current} number={index + 1} />
              ) : (
                <EditCard
                  card={current}
                  patch={(fields) =>
                    update(cards.map((q, i) => (i === index ? { ...q, ...fields } : q)))
                  }
                />
              )}
              {!card && (
                <div className="at-row">
                  <Action
                    variant="outline"
                    disabled={!index}
                    aria-label="Поднять вопрос"
                    onClick={() => move(-1)}
                  >
                    <ChevronUp />
                  </Action>
                  <Action
                    variant="outline"
                    disabled={index === cards.length - 1}
                    aria-label="Опустить вопрос"
                    onClick={() => move(1)}
                  >
                    <ChevronDown />
                  </Action>
                  <Action
                    variant="plain"
                    onClick={() => update(cards.filter((_, i) => i !== index))}
                  >
                    Убрать вопрос
                  </Action>
                </div>
              )}
            </div>
          ) : (
            <p>Добавьте первый вопрос.</p>
          )}
        </fieldset>
      </form>
    </>
  )
}
