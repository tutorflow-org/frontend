import { useLive } from '../../learning/context'
import { useNavigate } from 'react-router'
import { useBook } from '../state'
import { read, tutor, uid } from './store'
import { blankTemplate, starterWorks, type Template } from './exam'

export const editorPath = (id: string) => '/tutor/work/compose?draft=' + id
export const shelfPath = (id: string) => '/tutor/bank?work=' + id

export function useTemplates() {
  const { study, notify, show } = useBook()
  const owner = useLive()?.profile.id ?? read().selected.tutor
  const navigate = useNavigate()
  const list =
    study.collections[owner] ??
    (owner === tutor
      ? [{ ...blankTemplate('first'), title: study.title, items: study.draft }, ...starterWorks]
      : [])
  const ready = list.filter((s) => s.ready)
  const drafts = list.filter((s) => !s.ready)
  function put(work: Template) {
    study.setCollections((all) => ({
      ...all,
      [owner]: [work, ...(all[owner] ?? list).filter((s) => s.id !== work.id)],
    }))
  }
  function create(source?: Template) {
    const next = source
      ? { ...source, id: uid(), title: (source.title + ' (копия)').slice(0, 70), ready: false }
      : blankTemplate(uid())
    put(next)
    void navigate(editorPath(next.id))
  }
  function finish(draft: Template) {
    if (!draft.items.length || !draft.title.trim()) return
    const work = { ...draft, ready: true, title: draft.title.trim() }
    put(work)
    notify('Работа сохранена в банке заданий')
    void navigate(shelfPath(work.id), { replace: true })
  }
  function assign(work: Template) {
    show({ kind: 'assign', template: work.id })
  }
  return { list, drafts, ready, create, put, assign, finish }
}
