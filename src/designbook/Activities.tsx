import { Tabs } from '../ui/fenloop/Picker'
import { library, fractionPrompt as question } from './study'
import { AssignedRows, AssignedRow } from './Teaching'
import { useState } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, Paperclip, ReceiptText } from 'lucide-react'
import { Folio as FileCheck2, Sheet as FileText } from '../ui/fenloop/Marks'
import { day, pretty, cap } from '../shared/time'
import { Action, EmptyState, Face, Tag } from '../ui/fenloop/Controls'
import { HomeworkRows } from './Cabinets'
import { Guide, RoleSwitch, Title } from './common'
import { today } from './model'
import { useBook } from './state'
import plane from './assets/fennec-flight.webp'
import growth from './assets/growth.webp'
import ruble from './assets/ruble.webp'
import RichText from '../ui/fenloop/RichText'

export function FractionCard() {
  return (
    <div className="bk-question">
      <div>
        <Tag tone="blue">ОГЭ по математике, № 6</Tag>
        <RichText value={question} />
      </div>
    </div>
  )
}
type WorkFilter = 'all' | 'pending' | 'sent' | 'done'
export function TeacherRows({
  selected = 'all',
  student,
}: {
  selected?: WorkFilter
  student?: number
}) {
  const { study, reviewed, show, answers } = useBook()
  const fraction = !!answers.fraction
  const pick = (status: WorkFilter) => selected === 'all' || selected === status
  const mine = (id: number) => student == null || student === id
  return (
    <>
      {mine(2) && pick(reviewed ? 'done' : 'pending') && (
        <button
          className="bk-task fh-assignment"
          onClick={() => show({ kind: 'work', role: 'tutor', item: 'reading' })}
        >
          <span className="bk-icon" data-tone="lilac">
            <FileCheck2 />
          </span>
          <span>
            <strong>Сочинение</strong>
            {student == null && <small>Соня Ким</small>}
          </span>
          <span className="fh-deadline">
            <b>{reviewed ? study.feedback?.points + ' из 3' : 'Проверить работу'}</b>
          </span>
          <ChevronRight size={20} />
        </button>
      )}
      {mine(0) && pick(fraction ? 'done' : 'sent') && (
        <button
          className="bk-task fh-assignment"
          onClick={() => show({ kind: 'work', role: 'tutor', item: 'fraction' })}
        >
          <span className="bk-icon" data-tone="lilac">
            <FileText />
          </span>
          <span>
            <strong>Обыкновенные дроби</strong>
            {student == null && <small>Анна Смирнова</small>}
          </span>
          <span className="fh-deadline">
            {fraction ? (
              <b>{answers.fraction === '3/4' ? '1' : '0'} из 1</b>
            ) : (
              <>
                <small>Сегодня до 18:00</small>
                <b>Выдано</b>
              </>
            )}
          </span>
          <ChevronRight size={20} />
        </button>
      )}
      {study.sheets
        .filter((test) => test.people.some(mine) && pick(test.done ? 'done' : 'sent'))
        .map((test) => (
          <AssignedRow teacher personal={student != null} key={test.id} test={test} />
        ))}
    </>
  )
}
function TeacherWork({ pendingOnly }: { pendingOnly: boolean }) {
  const { study, reviewed, answers } = useBook()
  const [selected, select] = useState<WorkFilter>(pendingOnly ? 'pending' : 'all')
  const fraction = !!answers.fraction
  const results =
    study.sheets.filter((test) => test.done).length + Number(fraction) + Number(reviewed)
  const pending = Number(!reviewed)
  const count = study.sheets.length + 2
  const tabs = [
    { id: 'all', label: 'Все работы', count },
    { id: 'pending', label: 'На проверке', count: pending },
    { id: 'sent', label: 'Выдано', count: count - results - pending },
    { id: 'done', label: 'Проверено', count: results },
  ] as const
  return (
    <section className="bk-card fd-reviews">
      <Tabs label="Работы учеников" items={tabs} value={selected} choose={select}>
        <TeacherRows selected={selected} />
        {tabs.find((t) => t.id === selected)?.count === 0 && (
          <EmptyState
            title={
              selected === 'pending'
                ? 'Нет работ на проверке'
                : selected === 'sent'
                  ? 'Все работы сданы'
                  : 'Проверенных работ пока нет'
            }
            art={<CheckCircle2 />}
          />
        )}
      </Tabs>
    </section>
  )
}
export function Homework({
  inside = false,
  pendingOnly = false,
}: {
  inside?: boolean
  pendingOnly?: boolean
}) {
  const { role, show, reviewed, answers, study } = useBook()
  const [tab, select] = useState<'open' | 'all'>('open')
  const teacher = role === 'tutor'
  if (teacher && inside) return <TeacherWork pendingOnly={pendingOnly} />
  return (
    <>
      {!inside && (
        <Title title="Домашняя работа" draft sub="Задание, ответ, результат и обратная связь.">
          <div className="bk-row">
            <RoleSwitch />
            <a className="bk-jump" href={teacher ? '#/tutor/work' : '#/student/work'}>
              Открыть в кабинете
            </a>
          </div>
        </Title>
      )}
      <div className="bk-twin">
        <section className="bk-card bk-flow">
          {teacher ? (
            <>
              <div className="bk-between">
                <h3>Обыкновенные дроби</h3>
                <Tag tone="mint">Выдано</Tag>
              </div>
              <div className="bk-row">
                <Face portrait={0} name="Анна Смирнова" />
                <strong>Анна Смирнова</strong>
                <small>Сегодня до 18:00</small>
              </div>
              <FractionCard />
              <div className="bk-row">
                <Tag tone="mint">
                  <CheckCircle2 />
                  Ответ 3/4
                </Tag>
                <span>Автопроверка</span>
              </div>
              <button className="bk-file" onClick={() => show({ kind: 'material' })}>
                <Paperclip />
                Памятка о дробях
                <ChevronRight />
              </button>
              <p>
                {answers.fraction
                  ? 'Получен ответ ученика. Результат — ' +
                    (answers.fraction === '3/4' ? '1' : '0') +
                    ' из 1.'
                  : 'Ожидаем ответ ученика. В режиме «Ученик» можно решить это задание.'}
              </p>
            </>
          ) : (
            <>
              {!inside && <h3>Задания</h3>}
              <Tabs
                label="Фильтр работ"
                value={tab}
                choose={select}
                items={[
                  {
                    id: 'open',
                    label: 'Нужно сделать',
                    count: 2 - Object.keys(answers).length + study.active.length,
                  },
                  { id: 'all', label: 'Все', count: 2 + study.personal.length },
                ]}
              >
                <HomeworkRows all={tab === 'all'} />
              </Tabs>
            </>
          )}
        </section>
        <div className="bk-group">
          <section className="bk-card">
            {teacher && (
              <div className="bk-flow fh-edit">
                <h3>Мои тесты</h3>
                <a
                  className="fh-launch"
                  href={/^#\/?tutor\/work/.test(location.hash) ? '#tutor/bank' : '#bank'}
                >
                  Собрать тест <ChevronRight size={17} />
                </a>
                <AssignedRows />
              </div>
            )}
            <h3>{teacher ? 'Ручная проверка' : 'Материалы'}</h3>
            {teacher ? (
              <button
                className="bk-task"
                onClick={() => show({ kind: 'work', role: 'tutor', item: 'reading' })}
              >
                <span className="bk-icon" data-tone="lilac">
                  <FileCheck2 />
                </span>
                <span>
                  <strong>Сочинение Сони Ким</strong>
                  <small>
                    {reviewed ? 'Оценка — ' + study.feedback?.points + ' из 3' : 'Ждёт проверки'}
                  </small>
                </span>
                <ChevronRight size={17} />
              </button>
            ) : inside ? (
              <>
                {library.slice(0, 2).map((m) => (
                  <button
                    key={m.id}
                    className="bk-task"
                    onClick={() => {
                      study.read((old) => (old.includes(m.id) ? old : [...old, m.id]))
                      show({ kind: 'read', id: m.id })
                    }}
                  >
                    <span className="bk-icon" data-tone="lilac">
                      <FileText />
                    </span>
                    <span>
                      <strong>{m.title}</strong>
                      <small>{m.author}</small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))}
                <a className="bk-jump" href="#student/materials">
                  Все материалы <ChevronRight size={17} />
                </a>
              </>
            ) : (
              <button className="bk-task" onClick={() => show({ kind: 'material' })}>
                <span className="bk-icon" data-tone="lilac">
                  <FileText />
                </span>
                <span>
                  <strong>Памятка о дробях</strong>
                  <small>Мария Волкова</small>
                </span>
                <ChevronRight size={17} />
              </button>
            )}
          </section>
          {!teacher && !inside && (
            <a
              className="fh-launch"
              href={location.hash === '#student/work' ? '#student/materials' : '#materials'}
            >
              Все материалы <ChevronRight size={17} />
            </a>
          )}
          {!inside && (
            <div className="bk-poster">
              <img src={plane} alt="Фин на бумажном самолёте" />
            </div>
          )}
        </div>
      </div>
      {!inside && (
        <Guide title="Сценарий следующего этапа — BR-024, BR-037">
          Это локальные примеры двух разных работ. После сдачи ученик найдёт ответ во вкладке «Все».
          Для подключения к серверу нужны выдачи, попытки, переданные материалы и результаты
          проверки.
        </Guide>
      )}
    </>
  )
}

// Each snapshot stands in for a server response. No balance or payment is calculated here.
export function Finance({
  inside = false,
  showDue = false,
}: {
  inside?: boolean
  showDue?: boolean
}) {
  const { show, paid } = useBook()
  const [tab, select] = useState<'paid' | 'due'>(showDue ? 'due' : 'paid')
  const [offset, month] = useState(0)
  const current = day(today).add({ months: offset }).toString()
  const total = offset === 0 ? (paid ? '3 300 ₽' : '1 500 ₽') : '0 ₽'
  const amount = paid ? '0 ₽' : '1 800 ₽'
  const row = (received: boolean) => (
    <button
      type="button"
      className="bk-task"
      onClick={() => show({ kind: 'payment', paid: received })}
    >
      <Face name="Лев Белов" portrait={3} />
      <span>
        <strong>Лев Белов</strong>
        <small>{received ? 'Оплата 23 декабря за 21 декабря' : 'Занятие 21 декабря'}</small>
      </span>
      <b className="bk-amount">1 800 ₽</b>
      <ChevronRight size={17} />
    </button>
  )
  return (
    <>
      {!inside && (
        <Title title="Финансы" sub="Отметки репетитора о полученных деньгах.">
          <a className="bk-jump" href="#/tutor/finance">
            График и прогноз в кабинете
          </a>
        </Title>
      )}
      <div className="bk-twin">
        <section className="bk-card bk-flow">
          <div role="group" aria-label="Статус оплаты" className="bk-money">
            <button aria-pressed={tab === 'paid'} onClick={() => select('paid')}>
              Оплачено<strong>{total}</strong>
            </button>
            <button aria-pressed={tab === 'due'} onClick={() => select('due')}>
              Ожидает оплаты<strong>{amount}</strong>
            </button>
          </div>
          {tab === 'paid' ? (
            <>
              <div className="bk-between">
                <Action
                  variant="outline"
                  aria-label="Предыдущий месяц"
                  className="fl-square"
                  onClick={() => month(offset - 1)}
                >
                  <ChevronLeft />
                </Action>
                <h4>
                  {cap(pretty(current, { month: 'long', year: 'numeric' })).replace(' г.', '')}
                </h4>
                <Action
                  variant="outline"
                  className="fl-square"
                  aria-label="Следующий месяц"
                  disabled={!offset}
                  onClick={() => month(offset + 1)}
                >
                  <ChevronRight />
                </Action>
              </div>
              {offset === 0 ? (
                <div>
                  {paid && row(true)}
                  <button
                    type="button"
                    className="bk-task"
                    onClick={() => show({ kind: 'payment', paid: true, other: true })}
                  >
                    <Face name="Анна Смирнова" portrait={0} />
                    <span>
                      <strong>Анна Смирнова</strong>
                      <small>Оплата 22 декабря за 24 декабря</small>
                    </span>
                    <b className="bk-amount">1 500 ₽</b>
                    <ChevronRight size={17} />
                  </button>
                </div>
              ) : (
                <EmptyState title="В этом месяце нет оплат" art={<ReceiptText />}>
                  <Action variant="quiet" onClick={() => month(0)}>
                    Текущий месяц
                  </Action>
                </EmptyState>
              )}
            </>
          ) : (
            <>
              <h4>За всё время</h4>
              {paid ? (
                <EmptyState title="Нет занятий в ожидании оплаты" art={<CheckCircle2 />} />
              ) : (
                row(false)
              )}
            </>
          )}
        </section>
        {!inside && (
          <div className="bk-poster bk-graph">
            <img src={growth} alt="" />
            <img src={ruble} alt="" />
          </div>
        )}
      </div>
      {!inside && (
        <Guide title="Отметка об оплате — BR-064">
          Откройте «Ожидает оплаты» и выберите занятие. Отметка переносит запись в месяц получения
          денег. Перевода средств нет. Суммы в этом примере взяты из двух готовых состояний отчёта.
        </Guide>
      )}
    </>
  )
}
