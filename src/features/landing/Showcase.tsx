import { useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter, RouterProvider, useLocation, useNavigate } from 'react-router'
import { Demo } from '../../designbook/demo/Demo'
import { installBank } from '../../learning/model'
import { previewBank } from './previewBank'
import { installDemo } from '../../designbook/demo/transport'
import { Session, useBook } from '../../designbook/state'
import { Details } from '../../designbook/Details'
import '../../styles/tokens.css'
import '../../designbook/book.css'
import '../../designbook/mobile.css'
import '../../designbook/studio.css'
import '../../designbook/desk.css'
import '../../designbook/home.css'

const notify = (type: string, path?: string) =>
  parent.postMessage({ type: 'fenloop:' + type, path }, window.origin)
const allowed = (path: unknown): path is string =>
  typeof path === 'string' &&
  /^\/(tutor|student)\/(home|schedule|work|bank|people|finance|materials)(\?|$)/.test(path)
function Preview() {
  const { pathname, search } = useLocation()
  const { panel, show, toast, setRole } = useBook()
  const navigate = useNavigate()
  const [dark, toggle] = useState(false)
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  useLayoutEffect(() => {
    const role = pathname.split('/')[1]
    if (role === 'join') {
      show(null)
      return
    }
    if (role !== 'tutor' && role !== 'student') {
      notify('exit')
      void navigate('/tutor/home', { replace: true })
      return
    }
    setRole(role)
    show(null)
    window.scrollTo(0, 0)
  }, [pathname, setRole, show, navigate])
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.origin || event.source !== parent) return
      if (event.data?.type === 'fenloop:navigate' && allowed(event.data.path)) {
        show(null)
        void navigate(event.data.path)
      }
    }
    function onKey(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.querySelector('[role=dialog], [role=alertdialog], [role=menu], [role=listbox]')
      )
        notify('escape')
    }
    window.addEventListener('message', onMessage)
    window.addEventListener('keydown', onKey)
    notify('ready')
    return () => {
      window.removeEventListener('message', onMessage)
      window.removeEventListener('keydown', onKey)
    }
  }, [navigate, show])
  useEffect(() => {
    notify('page', pathname + search)
  }, [pathname, search])
  return (
    <>
      <Demo dark={dark} toggle={() => toggle(!dark)} />
      {panel && panel.kind !== 'search' && <Details panel={panel} />}
      <div className="bk-toast" role="status">
        {toast}
      </div>
    </>
  )
}
function Unavailable() {
  useEffect(() => notify('unavailable'), [])
  return (
    <p role="alert">
      Демо временно недоступно.{' '}
      <a href="/" target="_top">
        На главную
      </a>
    </p>
  )
}
if (parent === window) {
  location.replace('/#fennec-demo')
} else {
  installBank(previewBank)
  installDemo()
  const address = window.frameElement?.getAttribute('data-start')
  const router = createMemoryRouter(
    [{ path: '*', element: <Preview />, errorElement: <Unavailable /> }],
    { initialEntries: [allowed(address) ? address : '/tutor/home'] },
  )
  createRoot(document.getElementById('book-root')!).render(
    <Session>
      <RouterProvider router={router} />
    </Session>,
  )
}
