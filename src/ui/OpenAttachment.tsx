import { useEffect, useRef, useState } from 'react'
import { useCommand } from '../shared/useCommand'
import { Notice } from './primitives'

export function OpenAttachment({
  title,
  label,
  read,
}: {
  title: string
  label: string
  read: (signal: AbortSignal) => Promise<Blob>
}) {
  const cmd = useCommand()
  const active = useRef<AbortController | null>(null)
  const [external, show] = useState('')
  useEffect(() => () => active.current?.abort(), [])
  function open() {
    void cmd.run(
      async () => {
        const controller = new AbortController()
        active.current = controller
        const file = await read(controller.signal)
        if (!file.type.startsWith('text/plain')) return file
        const url = new URL(await file.text())
        if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Недоступная ссылка')
        return url.href
      },
      (content) => {
        if (typeof content === 'string') {
          show(content)
          return
        }
        const url = URL.createObjectURL(content)
        const link = document.createElement('a')
        link.href = url
        const ext =
          content.type === 'image/jpeg' ? 'jpg' : content.type === 'image/png' ? 'png' : 'pdf'
        link.download = title.replace(/\.(png|jpe?g|pdf)$/i, '') + '.' + ext
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 60000)
      },
    )
  }
  return (
    <>
      {external ? (
        <a className="link" href={external} target="_blank" rel="noopener noreferrer">
          Открыть {new URL(external).hostname}
        </a>
      ) : (
        <button className="link" type="button" onClick={open} disabled={cmd.pending}>
          {label}
        </button>
      )}
      <Notice error={cmd.error} />
    </>
  )
}
