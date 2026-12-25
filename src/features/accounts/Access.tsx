import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Eye, EyeOff, ArrowLeft, ArrowRight } from 'lucide-react'
import { api, type Models } from '../../api/client'
import { useCommand } from '../../shared/workspace'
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
  const [wait, setWait] = useState(0)
  const { register, handleSubmit, resetField, getValues } = useForm<FormValues>()
  const cmd = useCommand()
  const demo =
    import.meta.env.DEV &&
    import.meta.env.VITE_PREVIEW_EMAIL &&
    import.meta.env.VITE_PREVIEW_PASSWORD
  useEffect(() => {
    if (!wait) return
    const id = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(id)
  }, [wait])
  const receive = (entry: Models['RegistrationView']) => {
    setRegistration(entry)
    setWait(entry.retry_after)
    setStep('verify')
  }
  function switchStep(next: 'signup' | 'login') {
    cmd.clear()
    reveal(false)
    resetField('password')
    resetField('password_confirmation')
    resetField('code')
    setStep(next)
  }
  if (step === 'welcome')
    return (
      <main className="access">
        <div className="auth-card">
          <Brand />
          <h1>Как к вам обращаться?</h1>
          <ProfileForm welcome close={ready} />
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
            if (verify)
              void cmd.run(
                (key) =>
                  api.confirm(
                    { registration_id: registration!.registration_id, code: form.code },
                    key,
                  ),
                () => setStep('welcome'),
                false,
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
                false,
              )
            else
              void cmd.run(
                () =>
                  api.login({
                    email: form.email,
                    password: form.password,
                    remember: form.remember,
                  }),
                ready,
                false,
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
          <button className="btn dark" disabled={cmd.pending}>
            {verify ? 'Подтвердить почту' : signup ? 'Получить код' : 'Войти'}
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
                  false,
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
              disabled={cmd.pending}
              onClick={() =>
                void cmd.run(
                  () =>
                    api.login({
                      email: import.meta.env.VITE_PREVIEW_EMAIL,
                      password: import.meta.env.VITE_PREVIEW_PASSWORD,
                      remember: true,
                    }),
                  ready,
                  false,
                )
              }
            >
              Открыть демо
            </button>
          )}
        </form>
        {!renew && (
          <button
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
