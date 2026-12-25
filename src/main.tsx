import * as Dialog from '@radix-ui/react-dialog'
import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useSession } from './features/accounts/useSession'
import { Failure } from './api/client'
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
  const { profile, expired, reload, signOut, leaving } = useSession()
  if (leaving) return null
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
