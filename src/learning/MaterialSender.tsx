import { useState } from 'react'
import { useLive } from './context'
import { useBook } from '../designbook/state'

export function MaterialSender({ card }: { card: string }) {
  const live = useLive()
  const { notify } = useBook()
  const [busy, setBusy] = useState(false)
  const member = live?.members.find((m) => m.card === card && m.recipient && !m.archived)
  if (!live || !member) return null
  return (
    <details className="learn-material">
      <summary>Отправить материал</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget
          const fields = new FormData(form)
          const title = String(fields.get('title')).trim()
          const content = String(fields.get('content')).trim()
          if (!title || !content) return
          setBusy(true)
          try {
            await live.send(member, { title, content, subject: String(fields.get('subject')) })
            notify('Материал отправлен')
            form.reset()
            form.closest('details')?.removeAttribute('open')
          } catch {
            notify('Не удалось подтвердить отправку')
          } finally {
            setBusy(false)
          }
        }}
      >
        <label>
          Название
          <input name="title" required maxLength={150} />
        </label>
        <label>
          Предмет
          <select name="subject">
            <option>Математика</option>
            <option>Русский язык</option>
          </select>
        </label>
        <label>
          Конспект
          <textarea
            required
            name="content"
            maxLength={50000}
            placeholder="Текст, Markdown или формулы LaTeX"
          />
        </label>
        <button className="btn dark" disabled={busy}>
          Отправить ученику
        </button>
      </form>
    </details>
  )
}
