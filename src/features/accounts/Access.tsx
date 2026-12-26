import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { api, type Models } from '../../api/client'
import { useCommand } from '../../shared/useCommand'
import { announceSession } from './useSession'
import { Brand, Notice } from '../../ui/primitives'
import { PasswordField } from './PasswordField'
import { SecurityForm } from './SecurityForm'
import { useCooldown } from './useCooldown'
import { ProfileForm } from './Profile'

type FormValues = {
  email: string
  password: string
  password_confirmation: string
  remember: boolean
  code: string
}
type InvitationAccess = {
  step: 'login' | 'signup'
  token: string | null
  onCreated: (id: string) => void
  onLogin: (id: string) => void
  back: () => void
}

export function Access({
  ready,
  renew = false,
  registerFirst = false,
  invitation,
}: {
  ready: () => void
  renew?: boolean
  registerFirst?: boolean
  invitation?: InvitationAccess
}) {
  const [step, setStep] = useState<'login' | 'signup' | 'verify' | 'welcome' | 'reset'>(
    invitation?.step ?? (registerFirst ? 'signup' : 'login'),
  )
  const [registration, setRegistration] = useState<Models['RegistrationView']>()
  const [welcomeId, setWelcomeId] = useState<string>()
  const { register, handleSubmit, resetField, getValues, setValue } = useForm<FormValues>()
  const [success, setSuccess] = useState('')
  const cmd = useCommand()
  const { limit, pause, wait, tick } = useCooldown(step)
  const demo =
    import.meta.env.DEV &&
    import.meta.env.VITE_PREVIEW_EMAIL &&
    import.meta.env.VITE_PREVIEW_PASSWORD
  function signedIn(session: Models['SessionView']) {
    announceSession(session.account_id)
    if (invitation) invitation.onLogin(session.account_id)
    else ready()
  }
  function receive(entry: Models['RegistrationView'], receivedAt: number) {
    setRegistration(entry)
    limit('resend')(entry.retry_after, receivedAt)
    setStep('verify')
  }
  function switchStep(next: 'signup' | 'login' | 'reset') {
    tick(Date.now())
    cmd.clear()
    setSuccess('')
    resetField('password')
    resetField('password_confirmation')
    resetField('code')
    setStep(next)
  }
  if (step === 'reset')
    return (
      <main className="access">
        <div className="auth-card" data-ui="account-access">
          <Brand />
          <h1>Восстановить пароль</h1>
          <SecurityForm
            mode="reset"
            initialEmail={getValues('email')}
            back={() => switchStep('login')}
            done={(message, email) => {
              switchStep('login')
              setValue('email', email)
              setSuccess(message)
            }}
          />
        </div>
      </main>
    )
  if (step === 'welcome' && welcomeId)
    return (
      <main className="access">
        <div className="auth-card">
          <Brand />
          <h1>Как к вам обращаться?</h1>
          <ProfileForm accountId={welcomeId} welcome close={ready} />
        </div>
      </main>
    )
  const signup = step === 'signup',
    verify = step === 'verify'
  return (
    <main className="access">
      <div className="auth-card" data-ui="account-access">
        <Brand />
        <h1>
          {renew
            ? 'Войдите снова'
            : verify
              ? 'Проверьте почту'
              : signup
                ? 'Создать аккаунт'
                : 'Вход в кабинет'}
        </h1>
        {renew && <p>Сеанс завершён. Войдите в свой аккаунт, чтобы вернуться к работе.</p>}
        <form
          className="stack"
          key={step}
          onSubmit={handleSubmit((form) => {
            if (pause) return
            if (verify)
              void cmd.run(
                (key) =>
                  api.confirm(
                    { registration_id: registration!.registration_id, code: form.code },
                    key,
                  ),
                (session) => {
                  announceSession(session.account_id)
                  if (invitation) {
                    invitation.onCreated(session.account_id)
                    return
                  }
                  setWelcomeId(session.account_id)
                  setStep('welcome')
                },
                limit('verify'),
              )
            else if (signup)
              void cmd.run(
                (key) =>
                  api.register(
                    {
                      email: form.email,
                      password: form.password,
                      password_confirmation: form.password_confirmation,
                      ...(invitation?.token ? { invitation_token: invitation.token } : {}),
                    },
                    key,
                  ),
                receive,
                limit('signup'),
              )
            else
              void cmd.run(
                () =>
                  api.login({
                    email: form.email,
                    password: form.password,
                    remember: form.remember,
                  }),
                signedIn,
                limit('login'),
              )
          })}
        >
          {verify ? (
            <>
              <p>Введите шестизначный код из письма на {getValues('email')}.</p>
              <label>
                Код подтверждения
                <input
                  autoFocus
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  {...register('code')}
                />
              </label>
            </>
          ) : (
            <>
              <label>
                Почта
                <input
                  type="email"
                  placeholder="name@example.com"
                  autoComplete="email"
                  required
                  {...register('email')}
                />
              </label>
              <PasswordField field={register('password')} label="Пароль" create={signup} />
              {signup ? (
                <PasswordField
                  field={register('password_confirmation')}
                  label="Повторите пароль"
                  create
                />
              ) : (
                <label className="check">
                  <input type="checkbox" {...register('remember')} />
                  Запомнить меня
                </label>
              )}
            </>
          )}
          {success && <p role="status">{success}</p>}
          <Notice error={cmd.error} />
          <button className="btn dark" disabled={cmd.pending || pause > 0}>
            {pause
              ? 'Повтор через ' + pause + ' с'
              : verify
                ? 'Подтвердить почту'
                : signup
                  ? 'Получить код'
                  : 'Войти'}
            <ArrowRight size={17} />
          </button>
          {verify && (
            <button
              type="button"
              className="btn"
              disabled={!!wait || cmd.pending}
              onClick={() =>
                void cmd.run(
                  (key) => api.resend(registration!.registration_id, key),
                  receive,
                  limit('resend'),
                )
              }
            >
              {wait ? 'Новый код через ' + wait + ' с' : 'Получить новый код'}
            </button>
          )}
          {step === 'login' && !renew && !invitation && demo && (
            <button
              className="btn"
              type="button"
              data-ui="demo"
              disabled={cmd.pending || pause > 0}
              onClick={() =>
                void cmd.run(
                  () =>
                    api.login({
                      email: import.meta.env.VITE_PREVIEW_EMAIL,
                      password: import.meta.env.VITE_PREVIEW_PASSWORD,
                      remember: true,
                    }),
                  signedIn,
                  limit('login'),
                )
              }
            >
              Открыть демо
            </button>
          )}
        </form>
        {step === 'login' && (
          <button
            type="button"
            className="link"
            disabled={cmd.pending}
            onClick={() => switchStep('reset')}
          >
            Забыли пароль?
          </button>
        )}
        {!renew && (!invitation || invitation.token) && (
          <button
            disabled={cmd.pending}
            className="link"
            onClick={() => switchStep(verify ? 'signup' : signup ? 'login' : 'signup')}
          >
            {(signup || verify) && <ArrowLeft size={16} />}
            {verify ? 'Изменить почту' : signup ? 'Уже есть аккаунт' : 'Зарегистрироваться'}
          </button>
        )}
        {invitation && (
          <button
            type="button"
            className="link"
            disabled={cmd.pending}
            onClick={verify ? () => switchStep('login') : invitation.back}
          >
            {verify ? 'Войти в свой аккаунт' : 'К приглашению'}
          </button>
        )}
      </div>
    </main>
  )
}
