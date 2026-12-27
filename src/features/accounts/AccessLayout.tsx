import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Brand } from '../../ui/primitives'

const titles = {
  signup: ['Создайте', 'кабинет'],
  login: ['Вход в', 'кабинет'],
  verify: ['Проверьте', 'почту'],
  welcome: ['Как к вам', 'обращаться?'],
  reset: ['Восстановить', 'пароль'],
  signedIn: ['Ваш', 'кабинет'],
}

export type AccessStep = keyof typeof titles

function Pass({ label }: { label: string }) {
  return (
    <div className="entry-art" aria-hidden="true">
      <svg className="entry-orbit" viewBox="0 0 800 590" fill="none">
        <path d="M90 328C165 315 217 224 173 198S115 268 179 274C307 283 554 184 660 289C786 414 489 471 596 371C677 295 706 418 877 390" />
      </svg>
      <div className="pass-swing">
        <div className="pass-strap strap-back" />
        <div className="pass-strap strap-front" />
        <div className="pass-buckle">
          <i />
        </div>
        <div className="pass-shell">
          <div className="pass-slot" />
          <div className="pass-print">
            <div className="pass-top">
              <img src="/fenloop/fenloop.svg" alt="" />
              Fenloop
              <span />
            </div>
            <div className="pass-photo">
              <img src="/fenloop/fennec-badge.webp" alt="" />
            </div>
            <span className="pass-role">{label}</span>
            <strong className="pass-name">Мой кабинет</strong>
            <div className="pass-code" />
          </div>
        </div>
        <div className="pass-clasp" />
      </div>
      <img className="entry-key" src="/fenloop/signup-key.webp" alt="" />
      <img className="entry-star" src="/fenloop/star.webp" alt="" />
    </div>
  )
}

export function AccessLayout({
  step,
  renew,
  invited,
  embedded,
  children,
}: {
  step: AccessStep
  renew?: boolean
  invited?: boolean
  embedded?: boolean
  children: ReactNode
}) {
  const [title, accent] = titles[step]
  if (renew || import.meta.env.BOOK_MODE)
    return (
      <div className="auth-card" data-ui="account-access">
        <Brand />
        <h1>{step === 'login' ? 'Войдите снова' : title + ' ' + accent}</h1>
        {children}
      </div>
    )
  const tutor = !invited && step !== 'login' && step !== 'reset'
  const Container = embedded ? 'div' : 'main'
  const Heading = embedded ? 'h2' : 'h1'
  return (
    <Container className="entry-page">
      <div className="entry-inner">
        <div className="auth-card" data-ui="account-access">
          {!embedded && (
            <a className="entry-back" href="/" aria-label="На главную Fenloop">
              <ArrowLeft size={18} />
              <Brand />
            </a>
          )}
          <Heading className="entry-title">
            {title}{' '}
            <em>
              {accent}
              <svg viewBox="0 0 295 27" aria-hidden="true" preserveAspectRatio="none">
                <path d="M5 18Q118 1 289 9M91 23Q162 14 259 17" />
              </svg>
            </em>
          </Heading>
          {embedded && step === 'signup' && <slot name="plan" />}
          {step === 'signup' && (
            <p className="entry-about">
              {invited
                ? 'Регистрация ученика по приглашению репетитора.'
                : 'Регистрация репетитора. Ученики подключаются по приглашению.'}
            </p>
          )}
          {step === 'welcome' && (
            <p className="entry-about">
              Ученики увидят ваше имя в приглашении и в своём кабинете. Этот шаг можно пропустить.
            </p>
          )}
          {children}
        </div>
        <Pass label={invited ? 'Ученик' : tutor ? 'Репетитор' : 'Fenloop'} />
      </div>
    </Container>
  )
}
