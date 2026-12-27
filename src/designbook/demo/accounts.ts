import type { Models } from '../../api/client'
import {
  account,
  code,
  fail,
  need,
  newProfile,
  samplePassword,
  uid,
  type Account,
  type Store,
} from './store'
import { invitation } from './people'

// Local fixtures only. Keep the pending registration in memory. Never save a password.
const pending = new Map<string, Account>()
const changes = new Map<string, string>()
const resets = new Set<string>()
let active = ''
export function setActor(id: string) {
  active = id
}
export function actor() {
  return active
}
const normalize = (email: string) => email.trim().toLowerCase()
async function proof(id: string, pass: string) {
  const bytes = new TextEncoder()
  const material = await crypto.subtle.importKey('raw', bytes.encode(pass), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes.encode(id), iterations: 120000 },
    material,
    256,
  )
  return btoa(String.fromCharCode(...new Uint8Array(bits)))
}
async function match(user: Account, password: string) {
  if (
    user.verifier
      ? (await proof(user.profile.id, password)) !== user.verifier
      : password !== samplePassword
  )
    fail('Проверьте почту и пароль демоаккаунта.', 'invalid_credentials', 401)
}
async function verifier(id: string, form: Models['ChangePassword'] | Models['RegistrationInput']) {
  if (form.password.length < 10 || form.password !== form.password_confirmation)
    fail('Пароли должны совпадать и содержать не менее 10 символов.')
  return proof(id, form.password)
}
const delivered = { message: 'Демокод ' + code + ' для', retry_after: 5 }
function verify(value: string) {
  if (value !== code) fail('Неверный код. Для демоверсии используйте ' + code + '.')
}
export async function accountsApi(
  db: Store,
  path: string,
  method: string,
  owner: string,
  body: unknown,
) {
  const input = body as Record<string, string>
  const email = normalize(input.email || '')
  const found = db.accounts.find((a) => a.email === email)
  function signed(user: Account, remember = true) {
    active = user.profile.id
    db.selected[user.profile.role] = active
    return { account_id: active, remember }
  }
  switch (path) {
    case '/sessions': {
      if (!found) fail('Проверьте почту и пароль демоаккаунта.', 'invalid_credentials', 401)
      await match(found, input.password!)
      return signed(found, (body as Models['SignIn']).remember)
    }
    case '/sessions/current':
      active = ''
      return null
    case '/registrations': {
      if (input.invitation_token) invitation(db, input.invitation_token)
      const profile = newProfile(input.invitation_token ? 'student' : 'tutor', '')
      const id = uid()
      pending.set(id, {
        profile,
        email,
        verifier: await verifier(profile.id, body as Models['RegistrationInput']),
      })
      return { ...delivered, registration_id: id, expires_in: 600 }
    }
    case '/registrations/resend':
      return { ...delivered, registration_id: input.registration_id, expires_in: 600 }
    case '/registrations/confirm': {
      verify(input.code!)
      const user = need(pending.get(input.registration_id!))
      pending.delete(input.registration_id!)
      if (db.accounts.some((a) => a.email === user.email))
        fail('Эта заявка закрыта. Войдите или начните заново.', 'registration_ended', 409)
      db.accounts.push(user)
      return signed(user)
    }
    case '/password-resets':
      resets.add(email)
      return delivered
    case '/password-resets/confirm': {
      verify(input.code!)
      if (!found || !resets.has(email))
        fail('Сначала запросите код для существующего демоаккаунта.')
      found.verifier = await verifier(found.profile.id, body as Models['ConfirmPasswordReset'])
      resets.delete(email)
      return { message: 'Пароль изменён. Войдите с новым паролем.' }
    }
  }
  const user = account(db, owner || active)
  if (path === '/me/profile') {
    if (method === 'PATCH') {
      const p = body as Models['UpdateProfile']
      Object.assign(user.profile, p)
      user.profile.display_name =
        user.profile.name || (user.profile.role === 'student' ? 'Ученик' : 'Репетитор')
    }
    return user.profile
  }
  if (path === '/me/password') {
    await match(user, input.current_password!)
    user.verifier = await verifier(user.profile.id, body as Models['ChangePassword'])
    return { message: 'Пароль изменён.' }
  }
  if (path === '/me/email-changes') {
    await match(user, input.current_password!)
    if (found) fail('Такая почта уже используется.')
    changes.set(owner, email)
    return delivered
  }
  if (changes.get(owner) !== email) fail('Сначала запросите код.')
  if (path === '/me/email-changes/resend') return delivered
  if (path === '/me/email-changes/confirm') {
    verify(input.code!)
    if (found) fail('Такая почта уже используется.')
    user.email = email
  }
  changes.delete(owner)
  return { message: path.endsWith('cancel') ? 'Смена почты отменена.' : 'Почта изменена.' }
}
export function clearPending() {
  pending.clear()
  changes.clear()
  resets.clear()
  active = ''
}
