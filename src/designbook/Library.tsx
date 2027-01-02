import { DataState } from '../ui/fenloop/DataState'
import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, ChevronRight, Code2, Copy, Download, Plus } from 'lucide-react'
import * as Marks from '../ui/fenloop/Marks'
import tokens from '../styles/tokens.css?raw'
import { Action, EmptyState, Face, Field, Segments, Tag } from '../ui/fenloop/Controls'
import { StudentPicker, Tabs } from '../ui/fenloop/Picker'
import { QuickComments } from '../ui/fenloop/QuickComments'
import RichText from '../ui/fenloop/RichText'
import { LessonLine } from '../ui/fenloop/LessonLine'
import { Example, Guide, Title } from './common'
import { useBook } from './state'
import {
  contrast,
  lesson,
  now,
  states,
  studentPlan,
  studentChoices,
  students,
  today,
  zone,
  type ExampleState,
} from './model'
import { LessonList } from './Cabinets'
import front from './assets/fennec.webp'
import plane from './assets/fennec-flight.webp'
import reader from './assets/fennec-reader.webp'
import ask from './assets/fennec-faq.webp'
import clockArt from './assets/alarm.webp'
import orbit from './assets/orbit.webp'
import star from './assets/star.webp'
import spring from './assets/spring.webp'
import calendar from './assets/reminder.webp'
import pencil from './assets/pencil.webp'
import clip from './assets/paperclip.webp'
import flower from './assets/flower.webp'
import ruble from './assets/ruble.webp'
import growth from './assets/growth.webp'
import mark from './assets/Fenloop-mark.svg'
import logo from './assets/Fenloop.svg'
import darkLogo from './assets/Fenloop-dark.svg'
import onest from '../ui/fenloop/font-license.txt?raw'
import sofia from './assets/sofia-sans-condensed-license.txt?raw'
import katex from './assets/katex-license.txt?raw'
import caveat from './assets/caveat-license.txt?raw'

const colors = [
  ['ink', 'Заголовки'],
  ['muted', 'Подписи'],
  ['accent', 'Главная кнопка'],
  ['blue', 'Ссылка'],
  ['coral', 'Маркер времени'],
  ['honey', 'Фон графика'],
  ['bar', 'Занятия недели'],
  ['sky', 'Выбор'],
  ['canvas', 'Фон страницы'],
  ['panel', 'Карточка'],
  ['line', 'Разделитель'],
  ['edge', 'Граница поля'],
  ['green', 'Успех'],
  ['amber', 'Внимание'],
  ['red', 'Ошибка'],
  ['purple', 'Задания'],
]
const brand = [
  ['paper', 'Бумага'],
  ['coal', 'Уголь'],
  ['orange', 'Фенек'],
  ['violet', 'Сирень'],
  ['lime', 'Лайм'],
]
export function downloadTokens() {
  const url = URL.createObjectURL(
    new Blob([tokens.slice(tokens.indexOf('.fl-theme'))], { type: 'text/css;charset=utf-8' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'fenloop-tokens.css'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}
function CopyButton({
  value,
  label,
  children,
  className,
}: {
  value: string
  label: string
  children: ReactNode
  className?: string
}) {
  const { notify } = useBook()
  const [failed, manual] = useState(false)
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={'Скопировать ' + label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            notify('Скопировано — ' + label)
          } catch {
            manual(true)
          }
        }}
      >
        {children}
        <Copy size={15} />
      </button>
      {failed && (
        <textarea
          className="bk-manual"
          aria-label="Скопируйте вручную"
          readOnly
          autoFocus
          onFocus={(e) => e.target.select()}
          onBlur={() => manual(false)}
          value={value}
        />
      )}
    </>
  )
}
function Snippet({ code }: { code: string }) {
  return (
    <details className="bk-code">
      <summary>
        <Code2 size={16} />
        Код компонента
        <ChevronRight size={16} />
      </summary>
      <pre>{code}</pre>
      <CopyButton className="bk-jump" label="код" value={code}>
        Скопировать
      </CopyButton>
    </details>
  )
}
const values = (dark: boolean) => {
  const point = tokens.indexOf('.fl-theme[data-theme')
  const css = dark ? tokens : tokens.slice(0, point)
  return Object.fromEntries(
    [...css.matchAll(/--fl-([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]),
  )
}
function Palette({ swatches, dark }: { swatches: string[][]; dark: boolean }) {
  const map = values(dark)
  return (
    <div className="bk-colors">
      {swatches.map(([key, label]) => (
        <CopyButton
          key={key}
          className="bk-swatch"
          value={map[key!]!}
          label={label + ' ' + map[key!]}
        >
          <span style={{ background: 'var(--fl-' + key + ')' }}></span>
          <strong>{label}</strong>
          <code>{map[key!]!.toUpperCase()}</code>
          <small>--fl-{key}</small>
        </CopyButton>
      ))}
    </div>
  )
}
export function Foundation({ dark }: { dark: boolean }) {
  const map = values(dark)
  return (
    <>
      <Title
        title="Основы стиля"
        sub="Нажмите на образец, чтобы скопировать цвет. Переключатель темы меняет значения всей палитры кабинета."
      />
      <div className="bk-group">
        <section className="bk-card bk-flow">
          <h3>Рабочий интерфейс</h3>
          <Palette swatches={colors} dark={dark} />
          <div className="bk-ratios">
            {[
              ['ink', 'panel', 'Основной текст'],
              ['muted', 'panel', 'Подпись'],
              ['on-blue', 'blue', 'Кнопка'],
              ['strong', 'sky', 'Выбор'],
            ].map(([fg, bg, title]) => (
              <div key={fg}>
                <b style={{ color: map[fg!], background: map[bg!] }}>Аа</b>
                <span>{title}</span>
                <strong>{contrast(map[fg!]!, map[bg!]!).toFixed(2)}∶1</strong>
              </div>
            ))}
          </div>
          <small>Контраст текста с фоном — ориентир WCAG AA для обычного текста от 4,5∶1.</small>
        </section>
        <section className="bk-card bk-flow">
          <h3>Палитра лендинга</h3>
          <Palette swatches={brand} dark={dark} />
          <p>
            Оранжевый выделяет крупные слова и знак. Для мелкого текста используем контрастные пары
            из рабочей палитры.
          </p>
        </section>
        <section className="bk-card bk-type">
          <h3>Типографика</h3>
          <div>
            <small>
              Sofia Sans Condensed — 1000
              <br />
              Обложка — 72/68
            </small>
            <span className="bk-poster-type">Больше времени</span>
          </div>
          <div>
            <small>
              Onest — 750
              <br />
              Заголовок — 32/38
            </small>
            <span style={{ fontSize: 32, fontWeight: 750, letterSpacing: '-.04em' }}>
              Расписание
            </span>
          </div>
          <div>
            <small>
              Onest — 700
              <br />
              Раздел — 22/26
            </small>
            <h3>Ближайшие занятия</h3>
          </div>
          <div>
            <small>
              Onest — 500
              <br />
              Текст — 15/22
            </small>
            <span>Занятие перенесено на четверг, 24 декабря.</span>
          </div>
          <div>
            <small>
              Onest — 500
              <br />
              Подпись — 13/18
            </small>
            <small>14:00–15:00 — 60 мин — 1 500 ₽</small>
          </div>
          <div>
            <small>
              Caveat — 700
              <br />
              Пометка — 30/34
            </small>
            <span className="bk-script">Это Фин!</span>
          </div>
        </section>
        <div className="bk-half">
          <div className="bk-card bk-flow">
            <h3>Шкала отступов</h3>
            {[1, 2, 3, 4, 5, 6, 8].map((n) => (
              <div key={n} className="bk-row">
                <code>--fl-gap-{n}</code>
                <i className="bk-size" style={{ width: 'var(--fl-gap-' + n + ')' }} />
                <small>{n * 4} px</small>
              </div>
            ))}
          </div>
          <div className="bk-card bk-flow">
            <h3>Форма и движение</h3>
            <div className="bk-corners">
              {['sm', 'md', 'lg', 'pill'].map((key) => (
                <span key={key} style={{ borderRadius: 'var(--fl-radius-' + key + ')' }}>
                  {key === 'pill' ? '∞' : map['radius-' + key]}
                </span>
              ))}
            </div>
            <p>
              8 px для метки, 12 px для поля, 22 px для карточки. Круглый край оставляем статусам и
              кнопкам на обложке.
            </p>
            <p>
              160 мс для реакции на нажатие, 240 мс для появления панели. При системном ограничении
              движения переходы отключены.
            </p>
          </div>
        </div>
      </div>
    </>
  )
}

const storyStates = [
  'Сейчас',
  'Запланировано',
  'Проведено',
  'Отменено',
  'Без отметки',
  'Пересечение',
  'Через полночь',
] as const
function Playground() {
  const { show } = useBook()
  const [state, set] = useState<string>('Сейчас')
  const [long, change] = useState(false)
  const record = lesson(
    0,
    today,
    state === 'Сейчас'
      ? '14:00'
      : state === 'Через полночь'
        ? '23:30'
        : state === 'Запланировано'
          ? '18:00'
          : '10:00',
  )
  record.status =
    state === 'Проведено' ? 'completed' : state === 'Отменено' ? 'cancelled' : 'planned'
  record.requires_mark = state === 'Без отметки'
  if (long) record.student_name = 'Александра Соколова-Воскресенская'
  const overlap = {
    ...studentPlan[2]!,
    tutor_name: long ? 'Мария Смирнова-Чернышёва' : studentPlan[2]!.tutor_name,
  }
  return (
    <section className="bk-card bk-flow">
      <div className="bk-between">
        <h3>Строка занятия</h3>
        <code>LessonLine</code>
      </div>
      <div className="bk-between">
        <Segments
          label="Статус занятия"
          options={storyStates.map((s) => ({ id: s, label: s }))}
          value={state}
          choose={set}
        />
        <label className="bk-checkbox">
          <input type="checkbox" checked={long} onChange={() => change(!long)} />
          Длинное имя
        </label>
      </div>
      <div className="bk-well">
        <div className="fl-stack">
          <LessonLine
            now={now}
            zone={zone}
            lesson={state === 'Пересечение' ? overlap : record}
            portrait={state === 'Пересечение' ? undefined : 0}
            onOpen={(row) => show({ kind: 'lesson', row })}
          />
        </div>
      </div>
      <p>
        По нажатию открывается карточка. Статус «Сейчас» зависит от времени. Пересечение показано со
        стороны ученика.
      </p>
      <Snippet code={'<LessonLine lesson={row} zone={zone} now={now}\n  onOpen={openLesson} />'} />
    </section>
  )
}
function TeachingKit() {
  const { show } = useBook()
  const [student, pick] = useState('')
  const [comment, edit] = useState('')
  const [tab, choose] = useState<'write' | 'preview'>('write')
  return (
    <div className="bk-half">
      <section className="bk-card bk-flow">
        <h3>Поиск ученика</h3>
        <p>
          Введите часть фамилии. Выберите строку стрелками и нажмите Enter. Откройте карточку, чтобы
          сверить данные.
        </p>
        <StudentPicker
          options={studentChoices}
          value={student}
          onChange={pick}
          inspect={(id) =>
            show({ kind: 'student', index: studentChoices.findIndex((s) => s.id === id) })
          }
        />
        <Snippet
          code={
            '<StudentPicker options={students} value={studentId}\\n  onChange={setStudentId} inspect={openStudent} />'
          }
        />
      </section>
      <section className="bk-card bk-flow">
        <h3>Комментарий к ответу</h3>
        <Tabs
          label="Комментарий"
          value={tab}
          choose={choose}
          items={[
            { id: 'write', label: 'Редактор' },
            { id: 'preview', label: 'Просмотр' },
          ]}
        >
          {tab === 'write' ? (
            <div className="bk-flow">
              <label className="fl-field">
                Текст и формулы
                <textarea
                  rows={2}
                  placeholder="Попробуйте $x^2 = 4$"
                  value={comment}
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
              <QuickComments
                owner="showcase"
                insert={(s) => edit((old) => [old.trim(), s].filter(Boolean).join(' '))}
              />
            </div>
          ) : (
            <RichText value={comment.trim() || 'Добавьте комментарий в редакторе.'} />
          )}
        </Tabs>
        <Snippet
          code={'<QuickComments owner={tutorId} insert={append} />\\n<RichText value={comment} />'}
        />
      </section>
    </div>
  )
}
export function Kit() {
  const { show, notify } = useBook()
  const [name, update] = useState('')
  const [tried, test] = useState(false)
  const [busy, wait] = useState(false)
  return (
    <>
      <Title
        title="Компоненты"
        sub="Меняйте состояния и открывайте карточки. У каждого примера есть код для React."
      />
      <div className="bk-group">
        <Playground />
        <TeachingKit />
        <div className="bk-half">
          <div className="bk-card bk-flow">
            <h3>Кнопки и действия</h3>
            <div className="bk-row">
              <Action onClick={() => show({ kind: 'plan' })}>
                <Plus />
                Занятие
              </Action>
              <Action variant="quiet" onClick={() => notify('Сегодня, 23 декабря')}>
                Сегодня
              </Action>
              <Action variant="outline" onClick={() => show({ kind: 'student', index: 0 })}>
                Карточка
              </Action>
            </div>
            <div className="bk-row">
              <Action
                variant="outline"
                busy={busy}
                onClick={() => {
                  wait(true)
                  window.setTimeout(() => {
                    wait(false)
                    notify('Пример сохранён')
                  }, 1300)
                }}
              >
                {busy ? 'Сохраняем…' : 'Сохранить'}
              </Action>
              <Action disabled>Продолжить</Action>
            </div>
            <p>Одна главная кнопка в группе. При сохранении блокируем повторное нажатие.</p>
            <Snippet
              code={
                '<Action onClick={handlePlan}><Plus /> Занятие</Action>\n<Action variant="outline" busy={pending}>Сохранить</Action>'
              }
            />
          </div>
          <form
            className="bk-card bk-flow"
            onSubmit={(e) => {
              e.preventDefault()
              test(true)
              if (name.trim()) notify('Имя заполнено')
            }}
          >
            <h3>Поле и проверка</h3>
            <Field
              label="Имя ученика"
              placeholder="Например, Анна"
              autoComplete="off"
              value={name}
              onChange={(e) => update(e.target.value)}
              error={tried && !name.trim() ? 'Введите имя ученика' : undefined}
              hint="Так имя будет выглядеть в расписании."
            />
            <div>
              <Action type="submit" variant="quiet">
                Проверить поле
              </Action>
            </div>
            <Snippet
              code={
                '<Field label="Имя ученика" error={errors.name?.message}\n  {...register("name")} />'
              }
            />
          </form>
        </div>
        <div className="bk-half">
          <div className="bk-card bk-flow">
            <h3>Метки</h3>
            <div className="bk-row">
              <Tag tone="blue">Запланировано</Tag>
              <Tag tone="mint">
                <Check />
                Оплачено
              </Tag>
              <Tag tone="peach">Без отметки</Tag>
              <Tag tone="lilac">На проверке</Tag>
              <Tag tone="rose">Ошибка</Tag>
              <Tag>Отменено</Tag>
            </div>
            <p>Статус всегда читается в тексте. Цвет только помогает его найти.</p>
            <Snippet code={'<Tag tone="mint"><Check /> Оплачено</Tag>'} />
          </div>
          <div className="bk-card bk-flow">
            <h3>Аватары и иконки</h3>
            <div className="bk-row">
              {students.map((n, i) => (
                <Face key={n} name={n} portrait={i} />
              ))}
              <Face name="Полина Орлова" />
            </div>
            <div className="bk-row">
              {[
                Marks.Almanac,
                Marks.Pair,
                Marks.Purse,
                Marks.Timepiece,
                Marks.Sheet,
                Marks.MailPlus,
              ].map((Icon, i) => (
                <Icon size={20} key={i} />
              ))}
            </div>
            <p>
              Если фото нет, показываем инициалы. Для меню и действий используем иконки Fenloop
              размером 20–24 px.{' '}
              <a className="bk-jump" href="#graphics">
                Скачать SVG
              </a>
            </p>
            <Snippet code={'<Face name={student.name} />'} />
          </div>
        </div>
      </div>
    </>
  )
}

export function States() {
  const [failed, fail] = useState(true)
  const [state, set] = useState<ExampleState>('error')
  const { show, plan } = useBook()
  return (
    <>
      <Title
        title="Состояния"
        sub="Проверяйте доступность действий, когда список пуст или ответ задерживается."
      />
      <div className="bk-group">
        <section className="bk-card bk-flow">
          <div className="bk-between">
            <h3>Занятия</h3>
            <Segments label="Состояние списка" options={states} value={state} choose={set} />
          </div>
          <Example
            state={state}
            retry={() => set('ready')}
            empty={
              <EmptyState art={<img src={calendar} alt="" />} title="Пока нет занятий">
                <span>
                  Запланируйте первый урок. Подключать ученика к сервису для этого необязательно.
                </span>
                <Action onClick={() => show({ kind: 'plan' })}>
                  <Plus />
                  Запланировать занятие
                </Action>
              </EmptyState>
            }
          >
            <LessonList items={plan.slice(2, 5)} dates />
          </Example>
        </section>
        <div className="bk-half">
          <div className="bk-card bk-flow">
            <h3>Задания и отчёты</h3>
            <DataState kind="loading">Собираем результаты за месяц…</DataState>
            <DataState kind="dirty">Изменения в тесте ещё не сохранены</DataState>
            {failed ? (
              <DataState kind="error" retry={() => fail(false)}>
                Не удалось загрузить тесты
              </DataState>
            ) : (
              <>
                <DataState kind="empty">Вы пока не выдавали тесты</DataState>
                <Action variant="plain" onClick={() => fail(true)}>
                  Вернуть ошибку
                </Action>
              </>
            )}
          </div>
          <div className="bk-card bk-flow">
            <h3>Пересечение занятий</h3>
            <div className="bk-note-box" data-tone="peach">
              <Marks.Timepiece size={20} />У Миши уже есть занятие 23 декабря с 15:30 до 16:15.
            </div>
            <p>
              Показываем, с каким уроком совпало время. Предлагаем исправить время или явно
              подтвердить пересечение.
            </p>
            <div>
              <Action variant="outline" onClick={() => show({ kind: 'plan', conflict: true })}>
                Посмотреть в форме
              </Action>
            </div>
          </div>
          <div className="bk-card bk-flow">
            <h3>Сохранность ввода</h3>
            <p>
              Заполните поле и нажмите Esc. Выбор «Остаться» вернёт к черновику. После закрытия
              фокус вернётся к кнопке открытия.
            </p>
            <div>
              <Action onClick={() => show({ kind: 'plan' })}>Открыть форму</Action>
            </div>
          </div>
        </div>
      </div>
      <Guide title="На экране и с клавиатуры">
        На телефоне до 760 px форма занимает весь экран. Проверяем Tab, Shift + Tab, Esc, видимый
        фокус и подписи полей. Статус загрузки читается вслух. Ошибка даёт возможность повторить
        запрос.
      </Guide>
    </>
  )
}
const artList = [
  [front, 'Фин', 'Обложка'],
  [plane, 'Бумажный самолёт', 'Задание отправлено'],
  [reader, 'С книгой', 'Материалы'],
  [ask, 'Есть вопрос', 'Подсказки'],
  [clockArt, 'Будильник', 'Время занятия'],
  [calendar, 'Календарь', 'Расписание'],
  [pencil, 'Карандаш', 'Новая работа'],
  [clip, 'Скрепка', 'Вложение'],
  [growth, 'График', 'Финансы'],
  [ruble, 'Рубль', 'Оплата'],
  [spring, 'Спираль', 'Обложка'],
  [flower, 'Цветок', 'Обложка'],
  [orbit, 'Орбита', 'Первый вход'],
  [star, 'Звезда', 'Готово'],
] as const
const iconNames: Record<keyof typeof Marks, string> = {
  Nest: 'Главная',
  Almanac: 'Расписание',
  Pair: 'Ученики',
  Folio: 'Задания',
  Leaves: 'Банк заданий',
  Purse: 'Финансы',
  Pocket: 'Материалы',
  MailPlus: 'Приглашение',
  Timepiece: 'Время',
  Sheet: 'Документ',
  Loupe: 'Поиск',
  Chime: 'Уведомления',
  Night: 'Тёмная тема',
  Daylight: 'Светлая тема',
  Pile: 'Дизайн-бук',
  Scholar: 'Ученик',
  Easel: 'Репетитор',
}

function downloadIcon(parent: HTMLButtonElement, key: string) {
  const icon = parent.querySelector('svg')!.cloneNode(true) as SVGSVGElement
  icon.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  icon.setAttribute('width', '24')
  icon.setAttribute('height', '24')
  icon.removeAttribute('aria-hidden')
  const a = document.createElement('a')
  a.href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(icon.outerHTML)
  a.download = 'Fenloop-' + key + '.svg'
  a.click()
}
export function Graphics() {
  return (
    <>
      <Title
        title="Графика"
        sub="Иконки кабинетов и иллюстрации с лендинга Fenloop. Нажмите на изображение, чтобы сохранить файл."
      />
      <div className="bk-gallery">
        {[
          [logo, 'Основной', 'Fenloop'],
          [darkLogo, 'Инверсный', 'Fenloop-dark'],
          [mark, 'Знак', 'Fenloop-mark'],
        ].map(([img, label, file]) => (
          <a href={img!} key={file} download={file + '.svg'} className="bk-asset">
            <span data-logo={file}>
              <img src={img} alt={label} />
            </span>
            <strong>
              {label}
              <Download size={17} />
            </strong>
            <small>SVG</small>
          </a>
        ))}
      </div>
      <div className="bk-section-head">
        <h2>Иконки кабинетов</h2>
      </div>
      <div className="bk-icons">
        {(Object.keys(iconNames) as (keyof typeof Marks)[]).map((key) => {
          const Icon = Marks[key]
          return (
            <button
              key={key}
              aria-label={'Скачать SVG, ' + iconNames[key]}
              onClick={(e) => downloadIcon(e.currentTarget, key)}
            >
              <Icon size={28} />
              <span>{iconNames[key]}</span>
            </button>
          )
        })}
      </div>
      <Guide title="Палитра и размер">
        Основной контур наследует цвет текста через currentColor. Переменная --fl-nib задаёт цвет
        акцента у выбранного раздела. Размер сетки 24 × 24. В боковой панели иконка и подпись стоят
        в одной строке.
      </Guide>
      <Guide title="Где уместен Фин">
        В приветствии, подсказке или после успешного действия. В таблице и форме оставляем место
        данным. У ошибки всегда есть текст и способ продолжить. Декоративные изображения получают
        пустой alt.
      </Guide>
      <div className="bk-section-head">
        <h2>Фин и объекты</h2>
      </div>
      <div className="bk-gallery">
        {artList.map(([img, title, use]) => (
          <a key={title} className="bk-asset" download={'Fenloop — ' + title + '.webp'} href={img}>
            <span>
              <img src={img} alt={title} />
            </span>
            <strong>
              {title}
              <Download size={17} />
            </strong>
            <small>{use} — WebP</small>
          </a>
        ))}
      </div>
    </>
  )
}
const links = [
  [
    'Figma — Simple Design System',
    'Связь макетов, кодовых примеров и переменных.',
    'https://github.com/figma/sds',
  ],
  [
    'Component Gallery',
    'Примеры одного элемента в разных библиотеках.',
    'https://component.gallery/',
  ],
  [
    'shadcn/ui Blocks',
    'Композиция кабинета и адаптивная навигация.',
    'https://ui.shadcn.com/blocks',
  ],
  [
    'Radix Dialog',
    'Фокус, клавиатура и модальные окна.',
    'https://www.radix-ui.com/primitives/docs/components/dialog',
  ],
  [
    'React Hook Form',
    'Проверка полей и несохранённый ввод.',
    'https://react-hook-form.com/docs/useform',
  ],
  ['Lucide', 'Иконки для элементов управления.', 'https://lucide.dev/icons/'],
  ['W3C — WCAG', 'Контраст и доступность интерфейса.', 'https://www.w3.org/WAI/WCAG22/quickref/'],
  [
    'Storybook для Vite',
    'Документирование состояний React-компонентов.',
    'https://storybook.js.org/docs/get-started/frameworks/react-vite',
  ],
  [
    'Playwright',
    'Проверка на разных экранах и снимках.',
    'https://playwright.dev/docs/test-snapshots',
  ],
] as const
export function References() {
  return (
    <>
      <Title title="Ресурсы" sub="Как подключать компоненты и где проверять их поведение." />
      <div className="bk-group">
        <section className="bk-card bk-flow">
          <h3>Использование в TutorFlow</h3>
          <p>
            Код лежит в <code>frontend/src/ui/fenloop</code>. Подключите токены и добавьте класс{' '}
            <code>fl-theme</code> на корень страницы. Для порталов Radix этот класс должен быть на
            предке контейнера портала.
          </p>
          <Snippet
            code={
              'import "./styles/tokens.css"\nimport { Action, Field, Tag } from "./ui/fenloop/Controls"\nimport { LessonLine } from "./ui/fenloop/LessonLine"'
            }
          />
          <p>
            Дизайн-бук работает на тестовых данных и фиксированном времени 23 декабря 2026 года,
            14:15 МСК. Бренд Fenloop использован только в примерах. В приложении сохраняется имя из
            конфигурации.
          </p>
          <p>
            В календаре использованы типы LessonResponse и StudentLessonView. Для занятий и финансов
            ориентиры — BR-011, 014, 015, 058, 064. Домашняя работа и материалы показывают
            проектируемые сценарии BR-024 и BR-036–038. Они пока без API.
          </p>
          <div>
            <Snippet
              code={
                'import { ConnectionStatus } from "./ui/fenloop/ConnectionStatus"\n\n<ConnectionStatus state={connection.state}\n  expires_at={connection.expires_at} zone={zone} />'
              }
            />
            <Action variant="outline" onClick={downloadTokens}>
              <Download />
              Скачать токены CSS
            </Action>
          </div>
        </section>
        <div className="bk-gallery">
          {links.map(([name, desc, url]) => (
            <a
              key={name}
              href={url}
              className="bk-card bk-ref"
              target="_blank"
              rel="noopener noreferrer"
            >
              <strong>
                {name}
                <ArrowUpRight size={17} />
              </strong>
              <p>{desc}</p>
            </a>
          ))}
        </div>
        <div className="bk-card bk-flow">
          <h3>Лицензии шрифтов и формул</h3>
          {[onest, sofia, caveat, katex].map((t, i) => (
            <details className="bk-code" key={i}>
              <summary>
                {
                  [
                    'Onest — OFL 1.1',
                    'Sofia Sans Condensed — OFL 1.1',
                    'Caveat — OFL 1.1',
                    'KaTeX — MIT',
                  ][i]
                }
                <ChevronRight size={16} />
              </summary>
              <pre>{t}</pre>
            </details>
          ))}
        </div>
      </div>
    </>
  )
}
