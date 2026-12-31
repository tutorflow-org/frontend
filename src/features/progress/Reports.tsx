import { useState, type ReactElement } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Copy, Download, ExternalLink, FilePlus2 } from 'lucide-react'
import type { Models } from '../../api/client'
import { sharedReportLinks, type Period } from '../../api/progress'
import { clock, dateOf, pretty } from '../../shared/time'
import { useCommand, useSave } from '../../shared/useCommand'
import { useWorkspace } from '../../shared/workspace'
import { Confirm, Notice, Sheet } from '../../ui/primitives'
import { dates, reportLines, type Summary } from './model'

type Report = Models['ReportView']
type ReportInput = {
  studentId: string
  period: Period
  data: Summary
  warning: ReactElement | null
}
const pageSize = 6

function stamp(value: string, zone: string) {
  const date = pretty(dateOf(value, zone), { day: 'numeric', month: 'long', year: 'numeric' })
  return date + ' в ' + clock(value, zone)
}

function Paper({ report }: { report: Models['NewReport'] & { lines: string[] } }) {
  return (
    <div className="pg-paper">
      <h3>{report.name}</h3>
      <small>{dates(report)}</small>
      <ul>
        {report.lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      {report.comment && <p>{report.comment}</p>}
    </div>
  )
}

function Composer({
  studentId,
  period,
  data,
  warning,
  close,
  saved,
}: ReportInput & { close: () => void; saved: (id: string) => void }) {
  const { api } = useWorkspace()
  const cmd = useSave()
  const [name, rename] = useState('')
  const [comment, update] = useState('')
  const [preview, show] = useState(false)
  const body = { ...period, name: name.trim(), comment: comment.trim() }
  return (
    <Sheet
      title={preview ? 'Предпросмотр отчёта' : 'Новый отчёт'}
      id="report-editor"
      dirty={!!name || !!comment}
      close={close}
      back={preview && !cmd.pending ? () => show(false) : undefined}
    >
      <form
        className="sheet-body stack"
        onSubmit={(event) => {
          event.preventDefault()
          if (!body.name || warning) return
          if (!preview) return show(true)
          void cmd.run(api.progress.create(studentId, body), ({ id }) => saved(id))
        }}
      >
        {warning}
        {preview ? (
          <>
            <Paper report={{ ...body, lines: reportLines(data) }} />
            <p>
              При сохранении зафиксируем итоги и дату формирования. Пока отчёт будет виден только
              вам.
            </p>
            <Notice error={cmd.error} retryOriginal={cmd.retryOriginal} />
            <div className="actions">
              <button
                type="button"
                className="btn"
                disabled={cmd.pending}
                onClick={() => show(false)}
              >
                Изменить
              </button>
              <button className="btn dark" disabled={cmd.pending || !!warning}>
                {cmd.pending ? 'Сохраняем…' : 'Сохранить отчёт'}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>{dates(period)}</p>
            <label>
              Имя для отчёта
              <input
                required
                autoComplete="off"
                maxLength={200}
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <label>
              Комментарий для родителя
              <textarea
                rows={5}
                maxLength={10000}
                value={comment}
                onChange={(e) => update(e.target.value)}
                placeholder="Что получилось, над чем поработать дальше"
              />
            </label>
            <p>
              В отчёт войдут имя, которое вы укажете, итоги занятий и работ, ваш комментарий.
              Контакты и заметки из карточки останутся у вас.
            </p>
            <button type="submit" className="btn dark" disabled={!body.name || !!warning}>
              Предпросмотр
            </button>
          </>
        )}
      </form>
    </Sheet>
  )
}

function DownloadReport({ id }: { id: string }) {
  const { api } = useWorkspace()
  const cmd = useCommand()
  function download() {
    void cmd.run(
      () => api.progress.pdf(id),
      (blob) => {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = 'Учебный отчёт.pdf'
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(link.href), 60000)
      },
    )
  }
  return (
    <>
      <button type="button" className="btn" onClick={download} disabled={cmd.pending}>
        <Download size={18} /> {cmd.pending ? 'Загружаем…' : 'Скачать PDF'}
      </button>
      <Notice error={cmd.error} />
    </>
  )
}

function Access({
  report,
  refresh,
}: {
  report: Report
  refresh: () => Promise<Report | undefined>
}) {
  const { api, zone, now, notify } = useWorkspace()
  const [intent, ask] = useState<boolean>()
  const [publishing, setPublishing] = useState(false)
  const [link, remember] = useState<{ page: string; pdf: string; until: string }>()
  const [manual, showManual] = useState(false)
  const cmd = useCommand()
  const until = report.expires_at
  const shared = !!until && Date.parse(until) > now
  const available = shared && link?.until === until && !cmd.pending
  const unknown = cmd.error && (!cmd.error.status || cmd.error.status >= 500)
  function change(active: boolean) {
    ask(undefined)
    remember(undefined)
    setPublishing(active)
    showManual(false)
    void cmd.run(
      async (key) => {
        const result = await api.progress.share(report.id, active, key)
        const updated = await refresh()
        const urls = sharedReportLinks(report.id, result.path)
        return urls && updated?.expires_at ? { ...urls, until: updated.expires_at } : undefined
      },
      (urls) => {
        remember(urls)
        notify(
          !active
            ? 'Ссылка отключена'
            : urls
              ? 'Ссылка готова'
              : 'Проверьте доступ в истории отчётов',
        )
      },
    )
  }
  return (
    <div className="pg-access">
      <h3>Доступ по ссылке</h3>
      {shared ? (
        <p>
          Любой, у кого есть ссылка, может открыть отчёт и скачать PDF до {stamp(until, zone)} (
          {zone}).
        </p>
      ) : (
        <p>
          {until ? 'Срок ссылки истёк.' : 'Отчёт виден только вам.'} Можно открыть доступ на 30
          дней.
        </p>
      )}
      {available && (
        <>
          <div className="pg-address">
            <input
              readOnly
              aria-label="Ссылка на отчёт"
              value={window.location.origin + link.page}
              onFocus={(event) => event.target.select()}
            />
            <button
              type="button"
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(window.location.origin + link.page)
                  notify('Ссылка скопирована')
                } catch {
                  showManual(true)
                }
              }}
            >
              <Copy size={17} /> Скопировать
            </button>
          </div>
          {manual && <small role="status">Выделите ссылку и скопируйте вручную.</small>}
          <div className="pg-inline">
            <a className="link" href={link.page} target="_blank" rel="noopener noreferrer">
              Открыть страницу <ExternalLink size={16} />
            </a>
            <a className="link" href={link.pdf} target="_blank" rel="noopener noreferrer">
              PDF по ссылке <ExternalLink size={16} />
            </a>
          </div>
        </>
      )}
      {shared && !available && !cmd.pending && !cmd.error && (
        <small>Адрес показывается при создании ссылки. Если вы его потеряли, создайте новую.</small>
      )}
      <Notice error={cmd.error} />
      {unknown ? (
        <button type="button" className="btn" onClick={() => change(publishing)}>
          Повторить запрос
        </button>
      ) : (
        <div className="pg-inline">
          <button type="button" className="btn" disabled={cmd.pending} onClick={() => ask(true)}>
            {shared ? 'Создать новую ссылку' : 'Создать ссылку'}
          </button>
          {shared && (
            <button
              type="button"
              className="link danger"
              disabled={cmd.pending}
              onClick={() => ask(false)}
            >
              Отключить ссылку
            </button>
          )}
        </div>
      )}
      {intent !== undefined && (
        <Confirm
          title={intent ? 'Открыть доступ на 30 дней?' : 'Отключить ссылку?'}
          body={
            intent
              ? 'Любой получатель сможет прочитать отчёт и скачать PDF без входа. Никому не отправим ссылку автоматически.' +
                (shared ? ' Прежняя ссылка перестанет работать.' : '')
              : 'По этой ссылке больше не откроются ни страница, ни PDF. Уже скачанные копии останутся у получателей.'
          }
          ok={intent ? 'Открыть доступ' : 'Отключить'}
          onYes={() => change(intent)}
          onNo={() => ask(undefined)}
        />
      )}
    </div>
  )
}

export function Reports({ studentId, data, period, warning }: ReportInput) {
  const { api, profile, zone, notify } = useWorkspace()
  const cache = useQueryClient()
  const [offset, page] = useState(0)
  const [expanded, expand] = useState<string>()
  const [creating, create] = useState(false)
  const key = ['workspace', 'progress', profile.id, 'reports', studentId]
  const list = useQuery({
    queryKey: [...key, offset],
    queryFn: ({ signal }) => api.progress.reports(studentId, offset, pageSize + 1, signal),
    refetchOnWindowFocus: 'always',
    gcTime: 0,
  })
  const reports = list.data ?? []
  function saved(id: string) {
    create(false)
    page(0)
    expand(id)
    void cache.invalidateQueries({ queryKey: key })
    notify('Отчёт сохранён')
  }
  return (
    <section className="card pg-reports" data-ui="reports">
      <div className="pg-inline">
        <h2>Отчёты для родителей</h2>
        <button type="button" className="btn dark" onClick={() => create(true)}>
          <FilePlus2 size={18} /> Создать отчёт
        </button>
      </div>
      {creating && (
        <Composer
          studentId={studentId}
          period={period}
          data={data}
          warning={warning}
          close={() => create(false)}
          saved={saved}
        />
      )}
      {list.isError ? (
        <div role="alert" className="pg-retry">
          Не удалось открыть историю отчётов.
          <button className="link" type="button" onClick={() => void list.refetch()}>
            Повторить загрузку
          </button>
        </div>
      ) : !list.data ? (
        <p role="status">Загружаем отчёты…</p>
      ) : (
        <>
          {!reports.length && (
            <p>
              {offset
                ? 'Других отчётов нет.'
                : 'Здесь сохранятся отчёты за выбранные периоды. Доступ по ссылке можно открыть отдельно.'}
            </p>
          )}
          {reports.slice(0, pageSize).map((report) => {
            const active = expanded === report.id
            return (
              <article key={report.id} className="pg-report" data-entity={report.id}>
                <button
                  className="pg-toggle"
                  type="button"
                  aria-expanded={active}
                  onClick={() => expand(active ? undefined : report.id)}
                >
                  <span>
                    <strong>{report.name}</strong>
                    <small>{dates(report)}</small>
                  </span>
                  <small>Создан {stamp(report.created_at, zone)}</small>
                  <ChevronDown size={20} />
                </button>
                {active && (
                  <div className="pg-detail">
                    <Paper report={report} />
                    <div>
                      <DownloadReport id={report.id} />
                      <Access
                        report={report}
                        refresh={async () => {
                          const result = await list.refetch()
                          return result.isSuccess
                            ? result.data.find((r) => r.id === report.id)
                            : undefined
                        }}
                      />
                    </div>
                  </div>
                )}
              </article>
            )
          })}
          {(offset > 0 || reports.length > pageSize) && (
            <div className="pg-inline">
              <button
                type="button"
                disabled={!offset}
                className="btn"
                onClick={() => page(offset - pageSize)}
              >
                Назад
              </button>
              <button
                type="button"
                disabled={reports.length <= pageSize}
                className="btn"
                onClick={() => page(offset + pageSize)}
              >
                Далее
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
