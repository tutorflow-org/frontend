import { useLocation } from 'react-router'
import { useLive } from '../learning/context'
import { Issue } from './demo/Issue'
import { read } from './demo/store'
import { portraits } from './demo/portraits'
import { StudentPicker } from '../ui/fenloop/Picker'
import { Move } from './Move'
import { Quiz, Review } from './Assessment'
import { Assign, Reader } from './Teaching'
import { StudentProfile } from './People'
import { HomeSettings } from './HomeSettings'
import { DeskPanel } from './Desk'
import { useState } from 'react'
import * as AlertDialog from '@radix-ui/react-alert-dialog'
import { Almanac as CalendarDays } from '../ui/fenloop/Marks'
import { Check, CalendarClock, Plus, TriangleAlert } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { hasOverlap, lessonName } from '../shared/calendar'
import { TimeField } from '../ui/TimeField'
import { clock, money, minutes } from '../shared/time'
import { Action, DialogPanel, Face, Field, Tag } from '../ui/fenloop/Controls'
import { LessonBadge } from '../ui/fenloop/LessonLine'
import { ConnectionStatus } from '../ui/fenloop/ConnectionStatus'
import { Jump } from './common'
import {
  dayLabel,
  exercises,
  invitationExpiry,
  zone,
  lesson,
  lessonDate,
  now,
  portrait,
  span,
  students,
  studentChoices,
  today,
  type Panel,
} from './model'
import { useBook } from './state'
import { FractionCard } from './Activities'
import { LessonList } from './Cabinets'
import RichText from '../ui/fenloop/RichText'
import { library } from './study'

type Inner<K extends Panel['kind']> = Extract<Panel, { kind: K }>
function ShowLesson({ row }: Inner<'lesson'>) {
  const { plan, setPlan, show, notify } = useBook()
  const read = 'tutor_name' in row
  const name = lessonName(row)
  const liveRecord = plan.some((item) => item.id === row.id)
  function mark() {
    setPlan((list) =>
      list.map((item) =>
        item.id === row.id ? { ...item, status: 'completed', requires_mark: false } : item,
      ),
    )
    show(null)
    notify('Занятие отмечено как проведённое')
  }
  return (
    <div className="bk-flow">
      <div className="bk-row">
        <Face portrait={portrait(row)} name={name} />
        <div>
          <small>{read ? 'Репетитор' : 'Ученик'}</small>
          <h3>{name}</h3>
        </div>
      </div>
      <div className="bk-well">
        <div className="bk-row">
          <CalendarDays size={18} />
          <strong>{dayLabel(lessonDate(row))}</strong>
        </div>
        <p>
          {span(row)} МСК, {minutes(row)} мин
        </p>
        <LessonBadge lesson={row} now={now} />
      </div>
      {hasOverlap(row) && (
        <div className="bk-note-box" data-tone="peach">
          <TriangleAlert size={18} />
          Пересечение с другим занятием
        </div>
      )}
      {read ? (
        <p>Для изменения времени свяжитесь с репетитором.</p>
      ) : (
        <>
          <div className="bk-between">
            <span>Стоимость занятия</span>
            <strong>{row.price ? money(row.price) : 'Бесплатно'}</strong>
          </div>
          {row.requires_mark && liveRecord ? (
            <Action onClick={mark}>
              <Check />
              Отметить проведение
            </Action>
          ) : row.status === 'planned' && liveRecord ? (
            <Action onClick={() => show({ kind: 'move', row })}>
              <CalendarClock />
              Перенести занятие
            </Action>
          ) : (
            <small>Карточка занятия</small>
          )}
        </>
      )}
    </div>
  )
}
function ShowPerson({ index }: Inner<'student'>) {
  const { plan, show, connectionFor } = useBook()
  const connection = connectionFor(index)
  const name = students[index]!
  return (
    <div className="bk-flow">
      <div className="bk-row">
        <Face name={name} portrait={index} />
        <h3>{name}</h3>
      </div>
      <ConnectionStatus
        state={connection}
        expires_at={connection === 'pending' ? invitationExpiry : null}
        zone={zone}
      />
      {connection !== 'connected' && (
        <Jump id={index === 3 ? 'invite' : 'tutor/invite/' + studentChoices[index]!.id}>
          Приглашение ученика
        </Jump>
      )}
      <Action onClick={() => show({ kind: 'plan', student: index })}>
        <Plus />
        Запланировать занятие
      </Action>
      {connection === 'connected' && (
        <Action variant="quiet" onClick={() => show({ kind: 'assign', student: index })}>
          Выдать тест из черновика
        </Action>
      )}
      <div>
        <h4>Занятия</h4>
        <LessonList items={plan.filter((l) => l.student_id === studentChoices[index]?.id)} dates />
      </div>
      <div className="bk-well">
        <small>Заметка видна только вам</small>
        <p>Оставить в конце урока пять минут на вопросы.</p>
      </div>
    </div>
  )
}

type FormValues = { person: string; date: string; time: string; duration: string; price: string }
function Planner({ panel }: { panel: Inner<'plan'> }) {
  const { plan, setPlan, show, notify } = useBook()
  const [confirm, ask] = useState(false)
  const [warning, warn] = useState(!!panel.conflict)
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { isDirty },
  } = useForm<FormValues>({
    defaultValues: panel.conflict
      ? { person: studentChoices[0]!.id, date: today, time: '15:30', duration: '60', price: '1500' }
      : {
          person: panel.student == null ? '' : studentChoices[panel.student]!.id,
          date: panel.date ?? '',
          time: panel.time ?? '',
          duration: '',
          price: '',
        },
  })
  const time = useWatch({ control, name: 'time' })
  const person = useWatch({ control, name: 'person' })
  const who = studentChoices.findIndex((s) => s.id === person)
  const duration = ['60', '45', '60', '90', '60', '60', '45', '60'][who]!
  const price = ['1500', '1200', '1800', '1800', '1500', '1500', '1200', '1500'][who]!
  const [missing, err] = useState(false)
  const put = (name: keyof FormValues, value: string) =>
    setValue(name, value, { shouldDirty: true })
  function simulate() {
    put('person', studentChoices[0]!.id)
    put('date', today)
    put('time', '15:30')
    put('duration', '60')
    put('price', '1500')
    warn(true)
  }
  const submit = handleSubmit((data) => {
    const contact = studentChoices.findIndex((s) => s.id === data.person)
    if (contact < 0) {
      err(true)
      return
    }
    const item = lesson(
      contact,
      data.date,
      data.time,
      Number(data.duration),
      Number(data.price),
      3000 + plan.length,
    )
    setPlan((list) =>
      [...list, item].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)),
    )
    show(null)
    notify('Занятие добавлено на ' + span(item))
  })
  return (
    <DialogPanel title="Новое занятие" onClose={() => (isDirty ? ask(true) : show(null))}>
      <form
        className="bk-flow"
        onSubmit={submit}
        onChange={(event) => {
          const key = event.target instanceof HTMLInputElement ? event.target.name : null
          if (key === 'time' || key === 'date' || key === 'duration') {
            warn(false)
          }
        }}
      >
        <StudentPicker
          initial
          required
          options={studentChoices}
          value={person}
          onChange={(v) => {
            if (person && person !== v) {
              put('duration', '')
              put('price', '')
              warn(false)
            }
            put('person', v)
            err(false)
          }}
        />
        {missing && <p role="alert">Выберите ученика из списка.</p>}
        <div className="bk-pair">
          <Field
            label="Дата"
            required
            type="date"
            min="2020-01-01"
            max="2099-12-31"
            {...register('date')}
          />
          <TimeField
            label="Начало, МСК"
            className="fl-field"
            name="time"
            initialTime={clock(new Date(now).toISOString(), zone)}
            value={time}
            onChange={(value) => {
              put('time', value)
              warn(false)
            }}
          />
        </div>
        <div className="bk-pair">
          <Field
            label="Минуты"
            type="number"
            placeholder="60"
            required
            min={1}
            max={720}
            {...register('duration')}
          />
          <Field
            label="Стоимость, ₽"
            type="number"
            required
            min={0}
            max={999999}
            placeholder="1 500"
            {...register('price')}
          />
        </div>
        {person !== '' && (
          <div className="bk-well">
            <small>Из карточки ученика</small>
            <div className="bk-row">
              <Action
                variant="outline"
                onClick={() => {
                  put('duration', duration)
                  warn(false)
                }}
              >
                {duration} мин
              </Action>
              <Action variant="outline" onClick={() => put('price', price)}>
                {money(+price)}
              </Action>
            </div>
          </div>
        )}
        <div>
          <Action variant="quiet" onClick={() => put('price', '0')}>
            Бесплатно
          </Action>
        </div>
        {warning && (
          <div role="alert" data-tone="peach" className="bk-note-box">
            <TriangleAlert size={19} />
            <span>
              <strong>Пересечение с другим занятием</strong>
              <br />
              Миша Орлов — 23 декабря, 15:30–16:15. Измените время или подтвердите совпадение.
            </span>
          </div>
        )}
        <Action type="submit">
          {warning ? 'Сохранить с пересечением' : 'Добавить в расписание'}
        </Action>
        <div className="bk-demo-note">
          <small>Учебная форма. Сервер не вызывается.</small>
          {!warning && (
            <button type="button" onClick={simulate}>
              Заполнить пример с пересечением
            </button>
          )}
        </div>
      </form>
      <AlertDialog.Root open={confirm} onOpenChange={ask}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fl-overlay bk-confirm-layer" />
          <AlertDialog.Content className="fl-panel fl-compact bk-confirm">
            <div className="fl-panel-body bk-flow">
              <AlertDialog.Title>Выйти без сохранения?</AlertDialog.Title>
              <AlertDialog.Description>Введённые данные будут потеряны.</AlertDialog.Description>
              <div className="bk-row">
                <AlertDialog.Cancel asChild>
                  <Action variant="outline">Остаться</Action>
                </AlertDialog.Cancel>
                <AlertDialog.Action asChild>
                  <Action variant="danger" onClick={() => show(null)}>
                    Выйти
                  </Action>
                </AlertDialog.Action>
              </div>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </DialogPanel>
  )
}

function WorkPanel({ item, role }: Inner<'work'>) {
  const { pathname } = useLocation()
  const live = useLive()
  const { answers, answer, notify, show } = useBook()
  const [value, setValue] = useState('')
  const info = exercises[item]
  const result = answers[item]
  const maths = item === 'fraction'
  if (role === 'tutor' && maths)
    return (
      <div className="bk-flow">
        <h3>{info.name}</h3>
        <span>Анна Смирнова, {info.due.toLowerCase()}</span>
        <FractionCard />
        <div className="bk-well">
          <strong>Автопроверка</strong>
          <p>Верный ответ — 3/4</p>
          {result ? (
            <>
              <p>Ответ Анны — {result}</p>
              <strong>{result === '3/4' ? 1 : 0} из 1</strong>
            </>
          ) : (
            <p>Анна пока не сдала работу.</p>
          )}
        </div>
        <Action variant="outline" onClick={() => show({ kind: 'read', id: 1 })}>
          Памятка о дробях
        </Action>
      </div>
    )
  if (role === 'tutor')
    return (
      <div className="bk-flow">
        <div className="bk-row">
          <Face
            portrait={
              !live && pathname.startsWith('/tutor/')
                ? portraits(read()).get(studentChoices[2]!.id)
                : 2
            }
            name="Соня Ким"
          />
          <h3>Соня Ким</h3>
        </div>
        <div className="bk-well">
          <strong>Ответ ученицы на задание</strong>
          <p>
            Человек учится замечать новое, когда даёт себе время остановиться. Даже знакомый двор
            меняется, если каждый день смотреть на него с другой стороны.
          </p>
        </div>
        <Review />
      </div>
    )
  return (
    <div className="bk-flow qa-single">
      <h3>{info.name}</h3>
      <span>
        {info.tutor}, {info.due.toLowerCase()}
      </span>
      {maths ? (
        <FractionCard />
      ) : (
        <div className="bk-well">
          <p>
            «С первого раза мост из бумаги не выдержал ни одной монеты. Таня сложила лист гармошкой,
            и на этот раз на мосту поместились все десять».
          </p>
          <strong>Какова главная мысль отрывка?</strong>
        </div>
      )}
      {result ? (
        <>
          <div className="bk-well">
            <small>Ваш ответ</small>
            <p className="bk-answer">{result}</p>
          </div>
          <div role="status">
            {maths ? (
              <Tag tone={result === '3/4' ? 'mint' : 'peach'}>
                {result === '3/4' ? 'Верно, 1 из 1' : 'Есть ошибка, 0 из 1'}
              </Tag>
            ) : (
              <Tag tone="lilac">На проверке</Tag>
            )}
          </div>
        </>
      ) : (
        <>
          {maths ? (
            <fieldset className="bk-choice">
              <legend>Выберите ответ</legend>
              {['1/4', '1/2', '3/4'].map((v) => (
                <label key={v}>
                  <input type="radio" name="fraction" value={v} onChange={() => setValue(v)} />
                  {v}
                </label>
              ))}
            </fieldset>
          ) : (
            <label className="fl-field">
              Ответ
              <textarea
                rows={4}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Сформулируйте мысль в одном предложении"
              />
            </label>
          )}
          <Action
            disabled={!value.trim()}
            onClick={() => {
              answer((a) => ({ ...a, [item]: value.trim() }))
              notify('Ответ сохранён в примере')
            }}
          >
            Сдать задание
          </Action>
        </>
      )}
    </div>
  )
}
function PaymentPanel({ paid, other }: Inner<'payment'>) {
  const { show, setPaid, notify } = useBook()
  return (
    <div className="bk-flow">
      <h3>{other ? 'Анна Смирнова' : 'Лев Белов'}</h3>
      <div className="bk-well">
        <span>Занятие {other ? '24' : '21'} декабря</span>
        <h2>{other ? '1 500 ₽' : '1 800 ₽'}</h2>
        <Tag tone={paid ? 'mint' : 'peach'}>
          {paid ? 'Оплачено ' + (other ? '22' : '23') + ' декабря' : 'Ожидает оплаты'}
        </Tag>
      </div>
      {!paid && (
        <>
          <p>Отметка за 23 декабря. Вы только фиксируете уже полученные деньги.</p>
          <Action
            onClick={() => {
              setPaid(true)
              show(null)
              notify('Оплата отмечена за 23 декабря')
            }}
          >
            Отметить оплату
          </Action>
        </>
      )}
      <small>Демонстрационная запись</small>
    </div>
  )
}
export function Details({ panel }: { panel: Exclude<Panel, { kind: 'search' }> }) {
  const { show } = useBook()
  const { pathname } = useLocation()
  const live = useLive()
  if (panel.kind === 'layout') return <HomeSettings role={panel.role} onClose={() => show(null)} />
  if (panel.kind === 'plan') return <Planner panel={panel} />
  if (panel.kind === 'move') return <Move row={panel.row} />
  if (panel.kind === 'quiz') return <Quiz {...panel} />
  if (panel.kind === 'read') return <Reader id={panel.id} />
  if (panel.kind === 'assign' && (live || pathname.startsWith('/tutor/')))
    return <Issue {...panel} />
  if (panel.kind === 'assign') return <Assign student={panel.student} />
  if (panel.kind === 'profile' || panel.kind === 'inbox')
    return <DeskPanel role={panel.role} type={panel.kind} />
  const titles = {
    lesson: 'Занятие',
    student: 'Карточка ученика',
    work:
      panel.kind === 'work' && panel.role === 'tutor'
        ? panel.item === 'fraction'
          ? 'Выданное задание'
          : 'Проверка работы'
        : 'Домашняя работа',
    payment: 'Оплата занятия',
    material: 'Памятка о дробях',
  }
  return (
    <DialogPanel title={titles[panel.kind]} onClose={() => show(null)}>
      {panel.kind === 'lesson' ? (
        <ShowLesson {...panel} />
      ) : panel.kind === 'student' ? (
        !live && pathname.startsWith('/tutor/') ? (
          <StudentProfile index={panel.index} />
        ) : (
          <ShowPerson {...panel} />
        )
      ) : panel.kind === 'work' ? (
        <WorkPanel {...panel} />
      ) : panel.kind === 'payment' ? (
        <PaymentPanel {...panel} />
      ) : (
        <div className="bk-flow">
          <span>Материал Марии Волковой</span>
          <RichText value={library[0]!.content} />
        </div>
      )}
    </DialogPanel>
  )
}
