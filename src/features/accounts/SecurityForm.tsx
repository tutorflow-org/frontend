import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import type { Models } from '../../api/client'
import { passwordReset, securityApi } from '../../api/security'
import { Notice } from '../../ui/primitives'
import { useCommand } from '../../shared/useCommand'
import { PasswordField } from './PasswordField'
import { useCooldown } from './useCooldown'

type Mode =
  | { mode: 'reset'; initialEmail?: string }
  | { mode: 'password' | 'email'; accountId: string; recover: () => void }

type Fields = Models['ChangePassword'] & Models['ConfirmPasswordReset']

type Props = Mode & {
  done: (message: string, email: string) => void
  back: () => void
  onDirty?: (dirty: boolean) => void
}

export function SecurityForm(props: Props) {
  const { mode, done, back, onDirty } = props
  const [sent, setSent] = useState<{ email: string; message: string }>()
  const {
    register,
    handleSubmit,
    resetField,
    formState: { isDirty },
  } = useForm<Fields>({
    defaultValues: { email: props.mode === 'reset' ? (props.initialEmail ?? '') : '' },
  })
  const cmd = useCommand()
  const step = sent ? 'verify' : 'start'
  const { limit, wait, pause } = useCooldown(step)
  const owner = props.mode === 'reset' ? undefined : securityApi(props.accountId)
  const blocked = cmd.pending || pause > 0
  useEffect(() => onDirty?.(!!sent || isDirty), [onDirty, sent, isDirty])

  function delivered(email: string) {
    return (receipt: Models['SecurityCodeSent'], now: number) => {
      limit('resend')(receipt.retry_after, now)
      resetField('code')
      resetField('current_password')
      setSent({ email, message: receipt.message })
    }
  }

  function submit(fields: Fields, existing: boolean) {
    if (mode === 'reset' && !sent && existing && !cmd.pending) {
      cmd.clear()
      setSent({ email: fields.email, message: 'Введите код из письма на' })
      return
    }
    if (blocked) return
    const { email, current_password, password, password_confirmation, code } = fields
    const newPassword = { password, password_confirmation }
    if (mode === 'password' && owner) {
      void cmd.run(
        () => owner.changePassword({ ...newPassword, current_password }),
        (r) => done(r.message, ''),
        limit(step),
      )
    } else if (sent) {
      const body = { email: sent.email, code }
      void cmd.run(
        () =>
          owner ? owner.confirmEmail(body) : passwordReset.confirm({ ...body, ...newPassword }),
        (r) => done(r.message, sent.email),
        limit(step),
      )
    } else {
      void cmd.run(
        () => (owner ? owner.startEmail({ email, current_password }) : passwordReset.start(email)),
        delivered(email),
        limit(step),
      )
    }
  }

  function cancel() {
    if (sent && owner) {
      void cmd.run(
        () => owner.cancelEmail(sent.email),
        (r) => done(r.message, sent.email),
      )
    } else back()
  }

  return (
    <form
      className="stack"
      data-ui={'security-' + mode}
      onSubmit={handleSubmit((fields, event) =>
        submit(
          fields,
          (event?.nativeEvent as SubmitEvent).submitter?.getAttribute('name') === 'existing',
        ),
      )}
    >
      <fieldset className="form-fields" disabled={cmd.pending}>
        {sent ? (
          <>
            <p role="status">
              {sent.message} <bdi>{sent.email}</bdi>
            </p>
            <label>
              Код из письма
              <input
                autoFocus
                required
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                {...register('code')}
              />
            </label>
          </>
        ) : (
          <>
            {mode !== 'password' && (
              <label>
                {mode === 'email' ? 'Новая почта' : 'Почта для входа'}
                <input
                  type="email"
                  autoFocus
                  autoComplete="email"
                  required
                  {...register('email')}
                />
              </label>
            )}
            {mode !== 'reset' && (
              <PasswordField field={register('current_password')} label="Текущий пароль" />
            )}
          </>
        )}
        {(mode === 'password' || (sent && mode === 'reset')) && (
          <>
            <PasswordField field={register('password')} label="Новый пароль" create />
            <PasswordField
              field={register('password_confirmation')}
              label="Повторите пароль"
              create
            />
          </>
        )}
      </fieldset>
      {(mode === 'password' || sent) && (
        <small>
          {mode === 'reset'
            ? 'После сброса придётся заново войти на всех устройствах.'
            : 'После изменения на других устройствах понадобится войти снова.'}
        </small>
      )}
      <Notice error={cmd.error} />
      <button className="btn dark" disabled={blocked}>
        {pause
          ? 'Повтор через ' + pause + ' с'
          : mode === 'password' || (sent && mode === 'reset')
            ? 'Сохранить пароль'
            : sent
              ? 'Подтвердить почту'
              : 'Получить код'}
      </button>
      {sent && (
        <button
          className="btn"
          type="button"
          disabled={cmd.pending || !!wait}
          onClick={() =>
            void cmd.run(
              () => (owner ? owner.resendEmail(sent.email) : passwordReset.start(sent.email)),
              delivered(sent.email),
              limit('resend'),
            )
          }
        >
          {wait ? 'Новый код через ' + wait + ' с' : 'Получить новый код'}
        </button>
      )}
      {mode === 'reset' && !sent && (
        <button type="submit" disabled={cmd.pending} className="link" name="existing" value="yes">
          У меня есть код
        </button>
      )}
      {props.mode !== 'reset' && !sent && (
        <button type="button" disabled={cmd.pending} className="link" onClick={props.recover}>
          Забыли пароль?
        </button>
      )}
      {sent && mode === 'reset' && (
        <button
          className="link"
          type="button"
          disabled={cmd.pending}
          onClick={() => {
            cmd.clear()
            resetField('code')
            resetField('password')
            resetField('password_confirmation')
            setSent(undefined)
          }}
        >
          Изменить почту
        </button>
      )}
      <button type="button" disabled={cmd.pending} className="link" onClick={cancel}>
        {mode === 'reset' ? 'Назад' : 'Отменить'}
      </button>
    </form>
  )
}
