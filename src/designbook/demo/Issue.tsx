import { useState } from 'react'
import { Send } from 'lucide-react'
import { Action, DialogPanel, Face } from '../../ui/fenloop/Controls'
import { shift } from '../../shared/time'
import { useBook } from '../state'
import { decodeSource, sourceReady } from './sourceMaterial'
import { findQuestion, makeSheet } from '../study'
import { ChoiceMenu } from './ChoiceMenu'
import { DueField } from './Deadline'
import { formats, questionCount, revealLabels, type Reveal } from './exam'
import { useTemplates } from './useTemplates'
import { read, account, todayIn } from './store'
import { useCards, useLive, deliveryId } from '../../learning/context'
import { Link } from 'react-router'

export function RevealChoice({
  value,
  onChange,
}: {
  value: Reveal
  onChange: (s: Reveal) => void
}) {
  return (
    <ChoiceMenu
      name="ex-reveal"
      label="Правильные ответы"
      value={value}
      onChange={onChange}
      options={(Object.keys(revealLabels) as Reveal[]).map((id) => ({
        id,
        label: revealLabels[id],
      }))}
    />
  )
}

export function Issue({ student, template }: { student?: number; template?: string }) {
  const { study, show, notify } = useBook()
  const { ready } = useTemplates()
  const live = useLive()
  const owner = live?.profile.id ?? read().selected.tutor
  const cards = useCards().filter((c) => !c.archived_at)
  const [stamp] = useState(Date.now)
  const [selected, select] = useState(template ?? ready[0]?.id)
  const work = ready.find((w) => w.id === selected)
  const [recipients, pick] = useState<string[]>(
    student != null && cards[student]?.link ? [cards[student]!.id] : [],
  )
  const [reveal, change] = useState<Reveal>(work?.reveal ?? 'never')
  const today = todayIn('Europe/Moscow')
  const [due, schedule] = useState(shift(today, 3))
  const [error, warn] = useState('')
  const connected = cards.filter((c) => c.link)
  const [checking, setChecking] = useState(false)
  async function submit() {
    if (!work || !recipients.length) {
      warn('Выберите хотя бы одного ученика.')
      return
    }
    const questions = work.items.map(findQuestion)
    if (questions.some((q) => !q)) {
      warn('В банке отсутствует одно из заданий. Проверьте состав работы.')
      return
    }
    const sources = questions.flatMap((q) => (q.original ? [q.original] : []))
    if (sources.length) {
      setChecking(true)
      try {
        for (const source of sources) {
          if (work.format === 'paper' && !sourceReady(source, 'print'))
            throw new Error('Печать недоступна')
          if (
            (work.format === 'practice' || (work.format === 'test' && reveal !== 'never')) &&
            !sourceReady(source, 'keys')
          )
            throw new Error('Показ ответов недоступен')
          await decodeSource(source, 'assign')
        }
      } catch {
        warn('Работа не выдана. Проверьте комплектность оригиналов и разрешение на выдачу.')
        return
      } finally {
        setChecking(false)
      }
    }
    const targets = connected.filter((c) => recipients.includes(c.id))
    if (targets.length !== recipients.length) {
      warn('Список учеников изменился. Откройте выдачу заново.')
      return
    }
    const start = live ? deliveryId() : Math.max(stamp, ...study.sheets.map((s) => s.id + 1))
    const tests = targets.map((c, i) => ({
      ...makeSheet(
        start + i,
        work.title,
        work.items,
        [cards.findIndex((card) => card.id === c.id)],
        due,
      ),
      source: work.id,
      format: work.format,
      reveal: work.format === 'test' ? reveal : ('never' as const),
      assignment: {
        owner,
        card: c.id,
        name: c.name,
        recipient: c.link!,
        teacher: live?.profile.display_name ?? account(read(), owner).profile.display_name,
      },
    }))
    study.setSheets((sheets) => [...tests, ...sheets])
    if (live) {
      setChecking(true)
      try {
        await live.flush()
      } catch {
        warn('Не удалось подтвердить выдачу. Проверьте статус сохранения.')
        return
      } finally {
        setChecking(false)
      }
    }
    show(null)
    notify('Работа выдана. Получателей — ' + tests.length)
  }
  return (
    <DialogPanel title="Выдать работу" onClose={() => show(null)}>
      <form
        className="bk-flow ex-issue"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        {work ? (
          <>
            <ChoiceMenu
              label="Работа из банка"
              value={work.id}
              onChange={(id) => {
                select(id)
                change(ready.find((w) => w.id === id)!.reveal)
              }}
              options={ready.map((w) => ({
                id: w.id,
                label: w.title,
                detail: formats[w.format] + ', ' + questionCount(w.items.length),
              }))}
            />
            <small>
              {formats[work.format]}, {questionCount(work.items.length)}
            </small>
            <ChoiceMenu
              label="Получатели"
              multiple
              value={recipients}
              onChange={(ids) => {
                pick(ids)
                warn('')
              }}
              options={connected.map((c) => ({
                id: c.id,
                label: c.name,
                icon: <Face name={c.name} portrait={c.portrait} />,
              }))}
            />
            {cards.length > connected.length || !connected.length ? (
              <small>
                Здесь только подключённые ученики.{' '}
                <Link className="link" to="/tutor/people?invite=1" onClick={() => show(null)}>
                  Пригласить ученика
                </Link>
              </small>
            ) : null}
            <DueField today={today} value={due} onChange={schedule} />
            {work.format === 'test' && <RevealChoice value={reveal} onChange={change} />}
            {work.format === 'test' && reveal === 'instant' && (
              <small>
                После сохранения ответ фиксируется. Ученик увидит ключ и не сможет изменить ответ.
              </small>
            )}
            {work.format === 'paper' && (
              <small>
                Ученик скачает лист в PDF и передаст решение вне платформы. Ключи останутся у вас.
              </small>
            )}
            {work.format === 'practice' && (
              <small>
                Ученик сможет повторять вопросы с мгновенной проверкой. Тренировка не влияет на
                успеваемость.
              </small>
            )}
            {error && <p role="alert">{error}</p>}
            <Action type="submit" disabled={!connected.length || checking}>
              <Send />
              {work.format === 'test'
                ? 'Выдать тест'
                : work.format === 'practice'
                  ? 'Выдать тренажёр'
                  : 'Выдать письменную работу'}
            </Action>
          </>
        ) : (
          <>
            <p>Сначала сохраните готовую работу в банке.</p>
            <Link className="btn dark" to="/tutor/bank" onClick={() => show(null)}>
              Открыть банк заданий
            </Link>
          </>
        )}
      </form>
    </DialogPanel>
  )
}
