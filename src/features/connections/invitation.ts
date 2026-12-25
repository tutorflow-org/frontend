export function invitationToken(hash: string) {
  if (!hash.startsWith('#')) return null
  const token = hash.slice(1)
  return /^[A-Za-z0-9._~-]{1,512}$/.test(token) ? token : null
}

export function invitationAddress(origin: string, token: string) {
  const url = new URL('/invite', origin)
  url.hash = token
  return url.href
}

export function expiredInvitation(expiresAt: string | null, now: number) {
  return !!expiresAt && Date.parse(expiresAt) <= now
}
