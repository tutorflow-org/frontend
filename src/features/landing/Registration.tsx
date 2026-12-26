import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { api } from '../../api/client'
import { Access } from '../accounts/Access'
import { AccessLayout } from '../accounts/AccessLayout'
import tokens from '../../styles/tokens.css?inline'
import ui from '../../styles/ui.css?inline'
import entry from '../../styles/entry.css?inline'

const signup = document.getElementById('signup')!
const host = document.getElementById('signup-form')!
const cache = new QueryClient()

function Registration() {
  // Просмотр лендинга и демо не требует сессии. Проверяем её при переходе к форме.
  const { data: profile, refetch } = useQuery({
    queryKey: ['workspace', 'profile'],
    queryFn: ({ signal }) => api.profile(signal),
    enabled: false,
    retry: false,
  })
  useEffect(() => {
    const check = () => void refetch()
    if (signup.matches(':focus-within')) check()
    else signup.addEventListener('focusin', check, { once: true })
    return () => signup.removeEventListener('focusin', check)
  }, [refetch])
  if (profile)
    return (
      <AccessLayout embedded step="signedIn" invited={profile.role === 'student'}>
        <p className="entry-about">Вы уже вошли в Fenloop.</p>
        <a className="btn dark" href="/cabinet">
          Открыть кабинет
        </a>
      </AccessLayout>
    )
  return <Access embedded registerFirst ready={() => window.location.assign('/cabinet')} />
}

// Стили форм кабинета и интерактивных примеров на странице не должны пересекаться.
const root = createRoot(host.attachShadow({ mode: 'open' }))
host.classList.remove('signup-fallback')
root.render(
  <QueryClientProvider client={cache}>
    <style>{tokens.replace(':root', ':host') + ui + entry}</style>
    <MemoryRouter>
      <Registration />
    </MemoryRouter>
  </QueryClientProvider>,
)
