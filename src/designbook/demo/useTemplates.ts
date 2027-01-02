import { useLive } from '../../learning/context'
import { useNavigate } from 'react-router'
import { useBook } from '../state'
import { read, tutor, uid } from './store'
import { blankTemplate, starterWorks, type Template } from './exam'

export const editorPath = (id: string) => '/tutor/work/compose?draft=' + id
export const shelfPath = (id: string) => '/tutor/bank?work=' + id
export const itemLimit = 200
const templateLimit = 500
export const itemLimitNotice = `В работе может быть до ${itemLimit} заданий. Чтобы добавить другое, уберите одно из черновика.`
export const templateLimitNotice = `В банке уже ${templateLimit} работ, включая черновики. Это максимальное количество.`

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
  const full = list.length >= templateLimit
  function put(work: Template) {
    if (work.items.length > itemLimit) {
      notify(itemLimitNotice)
      return false
    }
    if (full && !list.some((item) => item.id === work.id)) {
      notify(templateLimitNotice)
      return false
    }
    study.setCollections((all) => {
      const others = (all[owner] ?? list).filter((item) => item.id !== work.id)
      if (others.length >= templateLimit) return all
      return { ...all, [owner]: [work, ...others] }
    })
    return true
  }
  function create(source?: Template) {
    const next = source
      ? { ...source, id: uid(), title: (source.title + ' (копия)').slice(0, 70), ready: false }
      : blankTemplate(uid())
    if (put(next)) void navigate(editorPath(next.id))
  }
  function finish(draft: Template) {
    if (!draft.items.length || !draft.title.trim()) return
    const work = { ...draft, ready: true, title: draft.title.trim() }
    if (!put(work)) return
    notify('Работа сохранена в банке заданий')
    void navigate(shelfPath(work.id), { replace: true })
  }
  function assign(work: Template) {
    show({ kind: 'assign', template: work.id })
  }
  return { list, drafts, ready, full, create, put, assign, finish }
}
