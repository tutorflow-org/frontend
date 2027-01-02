import { useState, useRef, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { ChevronRight, Plus } from 'lucide-react'
import { useWorkspace } from '../../shared/workspace'
import { Heading, Empty, Sheet } from '../../ui/primitives'
import { Avatar } from '../../ui/primitives'
import { Loupe, MailPlus } from '../../ui/fenloop/Marks'
import { LessonStudent } from './DemoSchedule'
import { NewStudent } from '../../features/students/NewStudent'
import { StudentConnection } from '../../features/connections/StudentConnection'
import { clock, cost, dateOf, relativeDay } from '../../shared/time'
import { useCards, useLive, useConnectionState } from '../../learning/context'

export function InviteButton({ label = 'Пригласить' }: { label?: string }) {
  const [params, change] = useSearchParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  function close() {
    if (state?.inviteOverlay) return void navigate(-1)
    const next = new URLSearchParams(params)
    next.delete('invite')
    change(next, { replace: true })
  }
  return (
    <>
      <button
        className="btn"
        aria-haspopup="dialog"
        onClick={() => {
          const next = new URLSearchParams(params)
          next.set('invite', '1')
          change(next, { state: { inviteOverlay: true }, preventScrollReset: true })
        }}
      >
        <MailPlus />
        {label}
      </button>
      {params.has('invite') && !params.has('panel') && <Invite end={close} />}
    </>
  )
}

function Invite({ end }: { end: () => void }) {
  const { api, students, profile } = useWorkspace()
  const [creating, create] = useState(false)
  const [selected, select] = useState('')
  const detail = useQuery({
    queryKey: ['workspace', 'student', profile.id, selected],
    queryFn: ({ signal }) => api.student(selected, signal),
    enabled: !!selected,
  })
  if (creating)
    return (
      <NewStudent
        onAdded={(id) => {
          select(id)
          create(false)
        }}
        onBack={() => create(false)}
      />
    )
  return (
    <Sheet title="Пригласить ученика" id="invite-picker" close={end}>
      <div className="sheet-body stack">
        <p>
          Приглашение связывает аккаунт ученика с его карточкой. Ученик увидит расписание без цен и
          личных заметок.
        </p>
        {students.length > 0 && (
          <>
            <label htmlFor="invite-student">Карточка ученика</label>
            <LessonStudent inputId="invite-student" value={selected} onChange={select} />
          </>
        )}
        {detail.data && <StudentConnection key={selected} student={detail.data} />}
        {detail.isError && (
          <button className="btn" onClick={() => void detail.refetch()}>
            Повторить
          </button>
        )}
        <button className="btn" onClick={() => create(true)}>
          <Plus />
          Создать карточку ученика
        </button>
      </div>
    </Sheet>
  )
}
function LiveStatus({ id }: { id: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [visible, set] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => set(!!entry?.isIntersecting), {
      rootMargin: '140px',
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const state = useConnectionState(id, visible)
  return (
    <span ref={ref} className={'v-link-' + state}>
      {state === 'connected'
        ? 'Подключён'
        : state === 'pending'
          ? 'Ожидание'
          : state === 'expired'
            ? 'Срок истёк'
            : state === 'none'
              ? 'Без аккаунта'
              : state === 'loading'
                ? 'Проверяем…'
                : 'Нет данных'}
    </span>
  )
}
export function Directory() {
  const live = useLive()
  const { profile, api, students, lessons, zone, now, today, open } = useWorkspace()
  const [params, change] = useSearchParams()
  const archived = params.get('view') === 'archive'
  const archive = useQuery({
    queryKey: ['workspace', 'students', profile.id, 'archive'],
    queryFn: ({ signal }) => api.students(signal, true),
  })
  const [text, search] = useState('')
  const all = archived ? (archive.data ?? []) : students
  const rows = all.filter((s) => s.name.toLowerCase().includes(text.toLowerCase().trim()))
  const cards = useCards()
  return (
    <>
      <Heading
        title="Ученики"
        action={
          <div className="v-actions">
            <InviteButton />
            <button className="btn dark" onClick={() => open('new-student')}>
              <Plus />
              Добавить ученика
            </button>
          </div>
        }
      />
      <section className="card v-directory">
        <div className="v-filters">
          <div className="view-switch">
            {[false, true].map((a) => (
              <button
                key={String(a)}
                aria-pressed={archived === a}
                onClick={() => {
                  change(a ? { view: 'archive' } : {})
                  search('')
                }}
              >
                {a ? 'Архив' : 'Активные'} <span>{a ? archive.data?.length : students.length}</span>
              </button>
            ))}
          </div>
          <label className="search">
            <Loupe />
            <input
              type="search"
              aria-label="Поиск учеников"
              placeholder="Поиск по имени"
              value={text}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        </div>
        {archived && archive.isError ? (
          <Empty
            title="Не удалось загрузить архив"
            action={
              <button className="btn" onClick={() => void archive.refetch()}>
                Повторить
              </button>
            }
          />
        ) : archived && archive.isPending ? (
          <p role="status">Загружаем архив…</p>
        ) : rows.length ? (
          <>
            <div className="v-person v-columns">
              <span>Ученик</span>
              <span>Ближайшее занятие</span>
              <span>Условия</span>
              <span>Подключение</span>
            </div>
            {rows.map((s) => {
              const next = lessons.find(
                (r) =>
                  r.student_id === s.id && r.status === 'planned' && Date.parse(r.ends_at) > now,
              )
              const card = cards.find((c) => c.id === s.id),
                state = card?.state ?? 'none'
              return (
                <button
                  className="v-person"
                  key={s.id}
                  data-ui="student-row"
                  data-entity={s.id}
                  onClick={() => open('student', { id: s.id })}
                >
                  <span>
                    <Avatar name={s.name} personId={s.id} />
                    <b>{s.name}</b>
                  </span>
                  <span>
                    {next
                      ? relativeDay(dateOf(next.starts_at, zone), today) +
                        ', ' +
                        clock(next.starts_at, zone)
                      : archived
                        ? 'В архиве'
                        : 'Нет занятий'}
                  </span>
                  <span>
                    {cost(s.price)}
                    {s.duration ? ' / ' + s.duration + ' мин' : ''}
                  </span>
                  {live ? (
                    <LiveStatus id={s.id} />
                  ) : (
                    <span className={'v-link-' + state}>
                      {state === 'connected'
                        ? 'Подключён'
                        : state === 'pending'
                          ? 'Ожидание'
                          : state === 'expired'
                            ? 'Срок истёк'
                            : 'Без аккаунта'}
                    </span>
                  )}
                  <ChevronRight size={18} />
                </button>
              )
            })}
          </>
        ) : (
          <Empty
            title={text ? 'Никого не нашли' : archived ? 'Архив пуст' : 'Пока нет учеников'}
            action={
              !text &&
              !archived && (
                <button className="btn" onClick={() => open('new-student')}>
                  Добавить ученика
                </button>
              )
            }
          />
        )}
      </section>
    </>
  )
}
