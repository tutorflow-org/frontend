import { http, value, type Models } from './client'

export const passwordReset = {
  start: (email: string) => value(http.POST('/api/password-resets', { body: { email } })),
  confirm: (body: Models['ConfirmPasswordReset']) =>
    value(http.POST('/api/password-resets/confirm', { body })),
}

export function securityApi(accountId: string) {
  const params = { header: { 'X-Expected-Account': accountId } }
  return {
    changePassword: (body: Models['ChangePassword']) =>
      value(http.POST('/api/me/password', { body, params })),
    startEmail: (body: Models['StartEmailChange']) =>
      value(http.POST('/api/me/email-changes', { body, params })),
    resendEmail: (email: string) =>
      value(http.POST('/api/me/email-changes/resend', { body: { email }, params })),
    cancelEmail: (email: string) =>
      value(http.POST('/api/me/email-changes/cancel', { body: { email }, params })),
    confirmEmail: (body: Models['ConfirmEmailChange']) =>
      value(http.POST('/api/me/email-changes/confirm', { body, params })),
  }
}
