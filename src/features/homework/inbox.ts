import { pages } from '../../api/client'
import type { Workspace } from '../../shared/workspace'

// active_only включает сданные работы. Срок и требуемое действие проверяем
// после загрузки всех активных страниц, чтобы не терять строки при фильтрации.
export function homeworkInbox({ api, profile }: Pick<Workspace, 'api' | 'profile'>) {
  const student = profile.role === 'student'
  return {
    queryKey: ['workspace', 'homework', profile.id, 'inbox'],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      pages((offset) =>
        api.homework.list(
          student,
          { limit: 100, offset, active_only: true, ...(student ? {} : { status: 'submitted' }) },
          signal,
        ),
      ),
  }
}
