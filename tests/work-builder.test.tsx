import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { blankTemplate, type Template } from '../src/designbook/demo/exam'
import { useTemplates } from '../src/designbook/demo/useTemplates'
import { WorkBuilder } from '../src/designbook/demo/WorkBuilder'

const notify = vi.fn()
const setCollections = vi.fn()
const capture = vi.fn<(actions: ReturnType<typeof useTemplates>) => void>()
let templates: Template[]
vi.mock('../src/learning/context', () => ({ useLive: () => ({ profile: { id: 'owner' } }) }))
vi.mock('../src/designbook/state', () => ({
  useBook: () => ({ study: { collections: { owner: templates }, setCollections }, notify }),
}))

function Bank() {
  capture(useTemplates())
  return null
}
function actions() {
  renderToStaticMarkup(
    <MemoryRouter>
      <Bank />
    </MemoryRouter>,
  )
  return capture.mock.calls.at(-1)![0]
}
function editor(query = '') {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/tutor/work/compose' + query]}>
      <WorkBuilder />
    </MemoryRouter>,
  )
}

describe('Ограничения банка заданий', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    templates = Array.from({ length: 500 }, (_, i) => ({
      ...blankTemplate(String(i)),
      ready: i > 0,
    }))
  })

  it('учитывает черновики при создании, копировании и прямом переходе к сборке', () => {
    const bank = actions()
    bank.create()
    bank.create(templates[1])
    expect(setCollections).not.toHaveBeenCalled()
    expect(notify).toHaveBeenCalledTimes(2)
    expect(editor()).toContain('500 работ, включая черновики')
    expect(editor('?draft=0')).toContain('Базовые')
    expect(bank.put({ ...templates[0]!, title: 'Можно продолжить' })).toBe(true)
    expect(setCollections).toHaveBeenCalledOnce()
  })

  it('разрешает пятисотую работу с 200 заданиями и блокирует следующее задание до записи', () => {
    templates.pop()
    const bank = actions()
    const work = {
      ...blankTemplate('last'),
      title: 'Пробный вариант',
      items: Array<number>(200).fill(2),
    }
    expect(bank.put(work)).toBe(true)
    expect(bank.put({ ...work, items: [...work.items, 2] })).toBe(false)
    expect(setCollections).toHaveBeenCalledOnce()
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('до 200 заданий'))
    templates.push(work)
    const html = editor('?draft=last')
    expect(html).toContain('до 200 заданий')
    expect(html).toContain('class="ex-add" disabled=""')
  })
})
