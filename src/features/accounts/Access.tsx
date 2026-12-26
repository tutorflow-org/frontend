import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { api, type Models } from '../../api/client'
import { useCommand } from '../../shared/useCommand'
import { announceSession } from './useSession'
import { Notice } from '../../ui/primitives'
import { PasswordField } from './PasswordField'
import { SecurityForm } from './SecurityForm'
import { useCooldown } from './useCooldown'
import { useNavigate } from 'react-router'
import { AccessLayout, type AccessStep } from './AccessLayout'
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
  embedded = false,
  invitation,
}: {
  ready: () => void
  renew?: boolean
  registerFirst?: boolean
  embedded?: boolean
  invitation?: InvitationAccess
}) {
  const navigate = useNavigate()
  const [step, setStep] = useState<AccessStep>(
    invitation?.step ?? (registerFirst ? 'signup' : 'login'),
  )
  const [registration, setRegistration] = useState<Models['RegistrationView']>()
  const [welcomeId, setWelcomeId] = useState<string>()
  const { register, handleSubmit, resetField, getValues, setValue } = useForm<FormValues>()
  const [success, setSuccess] = useState('')
  const cmd = useCommand()
  const { limit, pause, wait, tick, codeSeconds } = useCooldown(step)
  const demo =
    import.meta.env.DEV &&
    window.location.pathname === '/preview' &&
    import.meta.env.VITE_PREVIEW_EMAIL &&
    import.meta.env.VITE_PREVIEW_PASSWORD
  function signedIn(session: Models['SessionView']) {
    announceSession(session.account_id)
    if (invitation) invitation.onLogin(session.account_id)
    else ready()
  }
  function receive(entry: Models['RegistrationView'], receivedAt: number) {
    setRegistration(entry)
    resetField('code')
    limit('code')(entry.expires_in, receivedAt)
    limit('resend')(entry.retry_after, receivedAt)
    setStep('verify')
  }
  function switchStep(next: 'signup' | 'login' | 'reset') {
    if (embedded && next === 'login') {
      window.location.assign('/login')
      return
    }
    tick(Date.now())
    cmd.clear()
    setSuccess('')
    resetField('password')
    resetField('password_confirmation')
    resetField('code')
    if (
      !renew &&
      !invitation &&
      next !== 'reset' &&
      ['/login', '/register'].includes(window.location.pathname)
    ) {
      void navigate(next === 'signup' ? '/register' : '/login', { replace: true })
    }
    setStep(next)
  }
  const layout = { step, renew, invited: !!invitation, embedded }
  if (step === 'reset')
    return (
      <AccessLayout {...layout}>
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
      </AccessLayout>
    )
  if (step === 'welcome' && welcomeId)
    return (
      <AccessLayout {...layout}>
        <ProfileForm accountId={welcomeId} welcome close={ready} />
      </AccessLayout>
    )
  const signup = step === 'signup',
    verify = step === 'verify'
  return (
    <AccessLayout {...layout}>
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
            <p>
              Письмо отправлено на <strong>{getValues('email')}</strong>. Для регистрации введите
              шестизначный код из письма. Если аккаунт уже есть, войдите с паролем.
            </p>
            <p className="code-lifetime">
              {codeSeconds > 0
                ? 'Код действует ещё ' +
                  Math.floor(codeSeconds / 60) +
                  ':' +
                  String(codeSeconds % 60).padStart(2, '0')
                : 'Срок действия кода истёк. Запросите новый код.'}
            </p>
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
          {verify
            ? 'Изменить почту'
            : signup
              ? 'Уже есть аккаунт? Войти'
              : invitation
                ? 'Зарегистрироваться'
                : 'Регистрация репетитора'}
        </button>
      )}
      {verify && !invitation && (
        <button
          type="button"
          className="link"
          disabled={cmd.pending}
          onClick={() => switchStep('login')}
        >
          Войти в свой аккаунт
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
    </AccessLayout>
  )
}
