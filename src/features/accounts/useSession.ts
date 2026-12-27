import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, Failure } from '../../api/client'

const channelName = 'workspace-session'

export function announceSession(accountId: string | null) {
  if (
    typeof BroadcastChannel === 'undefined' ||
    document.documentElement.hasAttribute('data-showcase')
  )
    return
  const channel = new BroadcastChannel(channelName)
  channel.postMessage(accountId)
  channel.close()
}

export function useSession() {
  const cache = useQueryClient()
  const [expired, expire] = useState(false)
  const [leaving, leave] = useState(false)
  const profile = useQuery({
    queryKey: ['workspace', 'profile'],
    queryFn: ({ signal }) => api.profile(signal),
    // У гостя фоновая загрузка профиля при возврате из почты размонтирует форму.
    // После входа и подтверждения почты reload() явно запрашивает профиль.
    enabled: ({ state }) =>
      !!state.data || !(state.error instanceof Failure && state.error.status === 401),
    refetchOnWindowFocus: 'always',
    staleTime: 60000,
  })
  const { refetch } = profile
  const owner = profile.data?.id
  const [boundOwner, bind] = useState(owner)
  if (owner && !boundOwner) bind(owner)
  if (owner && boundOwner && owner !== boundOwner && !leaving) leave(true)
  useEffect(() => {
    if (leaving) {
      cache.clear()
      window.location.replace('/login')
      return
    }
    function expiredSession() {
      if (owner) expire(true)
    }
    function changed() {
      leave(true)
    }
    const channel =
      typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(channelName)
    if (channel)
      channel.onmessage = ({ data }) => {
        if (!owner) return
        if (data === null) expire(true)
        else if (data !== owner) leave(true)
        else
          void refetch().then((result) => {
            if (result.isSuccess) expire(false)
          })
      }
    window.addEventListener('session-required', expiredSession)
    window.addEventListener('account-changed', changed)
    return () => {
      channel?.close()
      window.removeEventListener('session-required', expiredSession)
      window.removeEventListener('account-changed', changed)
    }
  }, [cache, owner, leaving, refetch])
  async function reload() {
    const next = await refetch()
    if (!next.isSuccess) return
    if (owner && next.data.id !== owner) {
      leave(true)
      return
    }
    expire(false)
    if (owner)
      void cache.invalidateQueries({
        predicate: (q) => q.queryKey[2] === owner && q.state.status === 'error',
      })
  }
  function signOut() {
    announceSession(null)
    leave(true)
  }
  return { profile, expired, reload, signOut, leaving }
}
