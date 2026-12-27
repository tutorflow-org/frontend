import { useState } from 'react'
import { Check, X, RotateCcw } from 'lucide-react'
import { Action, Tag } from '../ui/fenloop/Controls'
import { Tabs } from '../ui/fenloop/Picker'
import RichText from '../ui/fenloop/RichText'
import { Guide, Title } from './common'
import { contrast } from './model'
import { useBook } from './state'
const points = [
  'Главное действие видно на первом экране.',
  'Экран читается при ширине 320 и 390 px, на планшете и компьютере.',
  'Проверены светлая и тёмная темы, контраст подписей и кнопок.',
  'Клавиши Tab, Shift + Tab и Esc работают, фокус возвращается к месту открытия.',
  'У полей есть подписи. Ошибка объясняет, что исправить.',
  'Пустое состояние, загрузка, ошибка и повтор работают по отдельности.',
  'Закрытие формы с изменениями требует подтверждения.',
  'Одинаковые имена учеников не приводят к выбору чужой карточки.',
  'Время, часовой пояс, пересечения и переход через полночь проверены.',
  'Ученик видит только своё расписание и разрешённые материалы.',
  'После ошибки ввода текст и выбор пользователя остаются на месте.',
  'Основной сценарий проверен с клавиатуры и на сенсорном экране.',
]
const examples = [
  ['Сохранить время', 'ОК', 'Кнопка объясняет, что именно изменится.'],
  ['Завтра, 15:30–16:15 МСК', 'Завтра днём', 'Рядом с датой видны интервал и часовой пояс.'],
  [
    'Не удалось загрузить занятия. Повторить',
    'Занятий нет',
    'Ошибка загрузки не доказывает, что список пуст.',
  ],
  ['Сохранить ответ', 'Готово', 'Ученик отличает сохранение ответа от сдачи всего теста.'],
]
function Checklist({ name }: { name: string }) {
  const key = 'fenloop.checks.v1.' + name
  const { notify } = useBook()
  const [checked, mark] = useState<number[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) ?? '[]')
      return Array.isArray(parsed) ? points.map((_, i) => i).filter((i) => parsed.includes(i)) : []
    } catch {
      return []
    }
  })
  function change(next: number[]) {
    mark(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      notify('Отметки доступны до перезагрузки')
    }
  }
  return (
    <div className="bk-flow">
      <div className="bk-between">
        <strong>
          Проверено {checked.length} из {points.length}
        </strong>
        <Action variant="plain" onClick={() => change([])}>
          <RotateCcw />
          Сбросить
        </Action>
      </div>
      <progress max={points.length} value={checked.length} />
      {points.map((s, i) => (
        <label className="bk-checkbox" key={s}>
          <input
            type="checkbox"
            checked={checked.includes(i)}
            onChange={() =>
              change(checked.includes(i) ? checked.filter((n) => n !== i) : [...checked, i])
            }
          />
          {s}
        </label>
      ))}
    </div>
  )
}
export function Quality() {
  const [tab, go] = useState<'tutor' | 'student'>('tutor')
  const [text, ink] = useState('#132357'),
    [bg, paper] = useState('#ffffff')
  const ratio = contrast(text, bg)
  const [expr, write] = useState('**Найдите корни**\n\n$x^2 - 5x + 6 = 0$')
  return (
    <>
      <Title
        title="Проверка экрана"
        sub="Чек-листы двух кабинетов хранятся отдельно в этом браузере."
      />
      <div className="bk-twin">
        <div className="bk-card bk-flow fh-qa">
          <h3>Перед передачей в разработку</h3>
          <Tabs
            items={[
              { id: 'tutor', label: 'Репетитор' },
              { id: 'student', label: 'Ученик' },
            ]}
            value={tab}
            choose={go}
            label="Чек-листы"
          >
            <Checklist key={tab} name={tab} />
          </Tabs>
        </div>
        <div className="bk-group">
          <section className="bk-card bk-flow">
            <h3>Контраст текста</h3>
            <div className="bk-well" style={{ background: bg, color: text }}>
              <b style={{ fontSize: 34 }}>Аа 23</b>Начало занятия
            </div>
            <div className="bk-between">
              <label>
                Текст{' '}
                <input
                  aria-label="Цвет текста"
                  type="color"
                  value={text}
                  onChange={(e) => ink(e.target.value)}
                />
              </label>
              <label>
                Фон{' '}
                <input
                  aria-label="Цвет фона"
                  type="color"
                  value={bg}
                  onChange={(e) => paper(e.target.value)}
                />
              </label>
            </div>
            <div className="bk-row" role="status">
              <strong>{ratio.toFixed(2)} ∶ 1</strong>
              <Tag tone={ratio >= 4.5 ? 'mint' : ratio >= 3 ? 'peach' : 'rose'}>
                {ratio >= 4.5
                  ? 'AA для обычного текста'
                  : ratio >= 3
                    ? 'AA для крупного текста'
                    : 'Низкий контраст'}
              </Tag>
            </div>
          </section>
          <div className="bk-card bk-flow">
            <h3>Формулы и Markdown</h3>
            <label className="fl-field">
              Исходный текст
              <textarea
                rows={4}
                maxLength={1000}
                value={expr}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <div className="bk-well">
              <RichText value={expr} />
            </div>
            <small>Для формулы используйте $…$, для отдельной строки — $$…$$.</small>
          </div>
        </div>
      </div>
      <div className="bk-section-head">
        <h2>Формулировки в интерфейсе</h2>
      </div>
      <div className="bk-half">
        {examples.map(([ok, bad, reason]) => (
          <div key={ok} className="bk-card bk-flow">
            <div className="bk-note-box" data-tone="mint">
              <Check size={18} />
              {ok}
            </div>
            <div className="bk-note-box" data-tone="rose">
              <X size={18} />
              {bad}
            </div>
            <p>{reason}</p>
          </div>
        ))}
      </div>
      <Guide title="Проверяйте в контексте">
        Вкладки переключаются стрелками. У каждой роли свой набор действий. Проверьте
        согласованность расписания после переноса занятия.
      </Guide>
    </>
  )
}
