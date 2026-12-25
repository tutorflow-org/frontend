import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Eye, EyeOff, ArrowLeft, ArrowRight } from 'lucide-react'
import { api, type Models } from '../../api/client'
import { useCommand } from '../../shared/useCommand'
import { announceSession } from './useSession'
import { Brand, Notice } from '../../ui/primitives'
import { ProfileForm } from './Profile'

type FormValues = {
  email: string
  password: string
  password_confirmation: string
  remember: boolean
  code: string
}
export function Access({ ready, renew = false }: { ready: () => void; renew?: boolean }) {
  const [step, setStep] = useState<'login' | 'signup' | 'verify' | 'welcome'>('login')
  const [show, reveal] = useState(false)
  const [registration, setRegistration] = useState<Models['RegistrationView']>()
  const [welcomeId, setWelcomeId] = useState<string>()
  const [deadlines, setDeadline] = useState<Record<string, number>>({})
  const [now, tick] = useState(() => Date.now())
  const { register, handleSubmit, resetField, getValues } = useForm<FormValues>()
  const cmd = useCommand()
  const demo =
    import.meta.env.DEV &&
    import.meta.env.VITE_PREVIEW_EMAIL &&
    import.meta.env.VITE_PREVIEW_PASSWORD
  const remaining = (action: string) =>
    Math.max(0, Math.ceil(((deadlines[action] ?? 0) - now) / 1000))
  const pause = remaining(step)
  const wait = remaining('resend')
  const counting = !!(pause || wait)
  function limit(action: string) {
    return (seconds: number, receivedAt: number) => {
      tick(receivedAt)
      setDeadline((old) => ({ ...old, [action]: receivedAt + seconds * 1000 }))
    }
  }
  useEffect(() => {
    if (!counting) return
    const id = setInterval(() => tick(Date.now()), 500)
    const update = () => tick(Date.now())
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', update)
    }
  }, [counting])
  function signedIn(session: Models['SessionView']) {
    announceSession(session.account_id)
    ready()
  }
  function receive(entry: Models['RegistrationView'], receivedAt: number) {
    setRegistration(entry)
    limit('resend')(entry.retry_after, receivedAt)
    setStep('verify')
  }
  function switchStep(next: 'signup' | 'login') {
    tick(Date.now())
    cmd.clear()
    reveal(false)
    resetField('password')
    resetField('password_confirmation')
    resetField('code')
    setStep(next)
  }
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
              <label>
                Пароль
                <span className="password">
                  <input
                    type={show ? 'text' : 'password'}
                    required
                    minLength={signup ? 10 : 1}
                    maxLength={128}
                    autoComplete={signup ? 'new-password' : 'current-password'}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    aria-label={show ? 'Скрыть пароль' : 'Показать пароль'}
                    onClick={() => reveal(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                </span>
                {signup && <small>Минимум 10 символов</small>}
              </label>
              {signup ? (
                <label>
                  Повторите пароль
                  <input
                    type={show ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    {...register('password_confirmation')}
                  />
                </label>
              ) : (
                <label className="check">
                  <input type="checkbox" {...register('remember')} />
                  Запомнить меня
                </label>
              )}
            </>
          )}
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
          {step === 'login' && !renew && demo && (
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
        {!renew && (
          <button
            disabled={cmd.pending}
            className="link"
            onClick={() => switchStep(verify ? 'signup' : signup ? 'login' : 'signup')}
          >
            {(signup || verify) && <ArrowLeft size={16} />}
            {verify ? 'Изменить почту' : signup ? 'Уже есть аккаунт' : 'Зарегистрироваться'}
          </button>
        )}
      </div>
    </main>
  )
}
