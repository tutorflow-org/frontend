import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { workspaceApi } from '../src/api/client'
import { Notifications } from '../src/features/notifications/Notifications'
import { WorkspaceContext, type Workspace } from '../src/shared/workspace'

function render(role: 'tutor' | 'student') {
  const cache = new QueryClient()
  const profile = {
    id: 'me',
    role,
    name: 'Маша',
    display_name: 'Маша',
    has_photo: false,
    timezone: 'UTC',
  }
  const today = '2027-01-03'
  const workspace: Workspace = {
    profile,
    today,
    zone: 'UTC',
    now: Date.parse(today),
    students: [{ id: 'anna', name: 'Анна Орлова', price: null, duration: null }],
    api: workspaceApi(profile.id),
    lessons: [],
    open: vi.fn(),
    close: vi.fn(),
    notify: vi.fn(),
    logout: vi.fn(),
  }
  const query = { unread: true, offset: 0, limit: 26 }
  const items = ['first', 'second', 'unknown'].map((homework_id, i) => ({
    id: 'event-' + i,
    homework_id,
    read: false,
    kind: role === 'tutor' ? 'homework_submitted' : 'homework_assigned',
    created_at: today + 'T20:28:00Z',
  }))
  cache.setQueryData(['workspace', 'notifications', profile.id, query], {
    unread: items.length,
    items,
  })
  cache.setQueryData(
    ['workspace', 'homework', profile.id, 'inbox'],
    [
      { id: 'second', student_id: 'anna', title: 'Проценты' },
      { id: 'first', student_id: 'anna', title: 'Теорема Пифагора' },
    ],
  )
  cache.setQueryData(
    ['workspace', 'homework', 'other', 'inbox'],
    [{ id: 'unknown', student_id: 'anna', title: 'Чужая работа' }],
  )
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={['/' + role + '/notifications?unread=1']}>
      <QueryClientProvider client={cache}>
        <WorkspaceContext.Provider value={workspace}>
          <Notifications />
        </WorkspaceContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  cache.clear()
  return html
}

it('показывает автора и работу по ID из ленты, без сведений оставляет доступ к решению', () => {
  const html = render('tutor')
  const rows = html.split('data-ui="notice-row"').slice(1)
  expect(rows).toHaveLength(3)
  expect(rows[0]).toContain('Анна Орлова')
  expect(rows[0]).toContain('Теорема Пифагора')
  expect(rows[1]).toContain('Проценты')
  expect(rows[2]).toContain('Получено решение')
  expect(html).not.toContain('Чужая работа')
  for (const row of rows) {
    expect(row).toContain('Открыть решение')
    expect(row).toContain('Сегодня в 20:28')
  }
})

it('не раскрывает данные из списка работ репетитора в ученической ленте', () => {
  const html = render('student')
  expect(html).toContain('Новое задание')
  expect(html).not.toContain('Анна Орлова')
  expect(html).not.toContain('Открыть решение')
})
