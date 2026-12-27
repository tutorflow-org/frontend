import { Deadline } from './Deadline'
import { todayIn } from './store'
import { Download } from 'lucide-react'
import { Action, DialogPanel } from '../../ui/fenloop/Controls'
import { dateOf, pretty } from '../../shared/time'
import { zone } from '../model'
import { useBook } from '../state'
import { sheetQuestion, expired, type TestSheet } from '../study'
import { Prompt } from './WorkBuilder'
import { downloadSheet } from './worksheet'

export function Paper({ sheet, inspect }: { sheet: TestSheet; inspect: boolean }) {
  const { study, notify, show } = useBook()
  const content = sheet.items.map((item) => sheetQuestion(sheet, item))
  const download = (keys = false) =>
    downloadSheet(sheet.title, content, keys).catch(() =>
      notify('PDF недоступен. Проверьте исходные материалы и разрешение на печать.'),
    )
  function complete() {
    if (!inspect && expired(sheet, todayIn(zone))) {
      notify('Срок сдачи истёк')
      return
    }
    const partial = inspect
      ? { checked: true }
      : { done: true, submittedOn: dateOf(new Date().toISOString(), zone) }
    study.setSheets((sheets) => sheets.map((s) => (s.id === sheet.id ? { ...s, ...partial } : s)))
    notify(inspect ? 'Работа проверена' : 'Репетитор увидит, что решение передано')
    show(null)
  }
  return (
    <DialogPanel title={sheet.title} onClose={() => show(null)}>
      <div className="bk-flow">
        <strong>{inspect ? sheet.assignment?.name : sheet.assignment?.teacher}</strong>
        {inspect && !sheet.done ? (
          <Deadline sheet={sheet} />
        ) : (
          <p>
            Письменная работа, {sheet.due ? 'до ' + pretty(sheet.due) + ', 23:59 МСК' : 'без срока'}
          </p>
        )}
        <div className="bk-row">
          <Action onClick={() => download()}>
            <Download />
            Скачать лист PDF
          </Action>
          {inspect && (
            <Action variant="outline" onClick={() => download(true)}>
              Ключи PDF
            </Action>
          )}
        </div>
        {sheet.checked ? (
          <strong>Проверено</strong>
        ) : sheet.done ? (
          inspect ? (
            <Action onClick={complete}>Отметить проверенной</Action>
          ) : (
            <strong>На проверке</strong>
          )
        ) : inspect ? (
          <p>Ученик ещё не передал решение.</p>
        ) : expired(sheet, todayIn(zone)) ? (
          <p>Срок сдачи истёк. Попросите репетитора продлить срок.</p>
        ) : (
          <>
            <p>
              Решите задания на бумаге. Передайте решение репетитору на занятии или в вашем чате,
              затем подтвердите передачу здесь.
            </p>
            <Action variant="outline" onClick={complete}>
              Решение передано репетитору
            </Action>
          </>
        )}
        {content.map((q, i) => (
          <div className="bk-well" key={sheet.items[i]}>
            <b>
              {i + 1}. {q.topic}
            </b>
            <Prompt question={q} compact={false} />
          </div>
        ))}
      </div>
    </DialogPanel>
  )
}
