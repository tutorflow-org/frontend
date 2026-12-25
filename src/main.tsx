import * as Dialog from '@radix-ui/react-dialog'
import { StrictMode, Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider, useNavigate } from 'react-router'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { api, Failure } from './api/client'
import { Brand } from './ui/primitives'
import { Access } from './features/accounts/Access'
import '@fontsource-variable/inter'
import './styles/tokens.css'
import './styles/ui.css'
import './styles/workspace.css'
import './styles/calendar.css'
import './styles/mobile.css'

const cache = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 15000, refetchOnWindowFocus: true } },
})
const Cabinet = lazy(() => import('./Cabinet'))
function App() {
  const navigate = useNavigate()
  const [expired, expire] = useState(false)
  const profile = useQuery({
    queryKey: ['workspace', 'profile'],
    queryFn: api.profile,
    staleTime: 60000,
  })
  useEffect(() => {
    function expiredSession() {
      if (profile.data) expire(true)
    }
    window.addEventListener('session-required', expiredSession)
    return () => window.removeEventListener('session-required', expiredSession)
  }, [profile.data])
  async function reload() {
    const previous = profile.data?.id
    const next = await profile.refetch()
    if (next.data && previous && next.data.id !== previous) {
      cache.removeQueries({ predicate: (q) => q.queryKey[1] !== 'profile' })
      await navigate('/', { replace: true })
    }
    if (next.isSuccess) expire(false)
  }
  function signOut() {
    cache.clear()
    expire(false)
    window.location.replace('/')
  }
  if (profile.isPending)
    return (
      <main className="access">
        <Brand />
      </main>
    )
  if (!profile.data) {
    if (profile.error instanceof Failure && profile.error.status === 401)
      return <Access ready={reload} />
    return (
      <main className="access">
        <div className="empty">
          Сервис пока недоступен
          <button className="btn" onClick={reload}>
            Повторить
          </button>
        </div>
      </main>
    )
  }
  return (
    <>
      <Suspense
        fallback={
          <main className="access">
            <Brand />
          </main>
        }
      >
        <Cabinet profile={profile.data} key={profile.data.id} signOut={signOut} />
      </Suspense>
      {expired && (
        <Dialog.Root open>
          <Dialog.Portal>
            <Dialog.Content
              className="renew"
              aria-describedby={undefined}
              onEscapeKeyDown={(e) => e.preventDefault()}
              onInteractOutside={(e) => e.preventDefault()}
            >
              <Dialog.Title className="sr-only">Сеанс завершён</Dialog.Title>
              <Access ready={reload} renew />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  )
}
const router = createBrowserRouter([{ path: '*', element: <App /> }])
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={cache}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
