import { useLocation, useNavigate, useSearchParams } from 'react-router'
import type { Workspace } from './workspace'
const panelKeys = [
  'panel',
  'id',
  'date',
  'start',
  'student',
  'lesson',
  'edit',
  'cardTab',
  'cardLessons',
  'history',
]
export function usePanels() {
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const panel = params.get('panel')
  const id = params.get('id')
  const open: Workspace['open'] = (next, opt = {}, replace = false) => {
    const copy = new URLSearchParams(location.search)
    for (const k of panelKeys) copy.delete(k)
    copy.set('panel', next)
    Object.entries(opt).forEach(([k, v]) => {
      if (v) copy.set(k, String(v))
    })
    void navigate(
      { search: copy.toString() },
      {
        state: { overlay: !replace || !!location.state?.overlay },
        replace,
        preventScrollReset: true,
      },
    )
  }
  function close() {
    if (location.state?.overlay) {
      void navigate(-1)
      return
    }
    const copy = new URLSearchParams(location.search)
    for (const k of panelKeys) copy.delete(k)
    void navigate({ search: copy.toString() }, { replace: true, preventScrollReset: true })
  }
  return { panel, id, open, close, overlay: !!location.state?.overlay, instance: location.key }
}
