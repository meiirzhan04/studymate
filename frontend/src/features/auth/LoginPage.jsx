import React, { useState } from 'react'
import { Icons } from '../../components/ui/Icons.jsx'
import { Brand, ThemeToggle } from '../../components/ui/Primitives.jsx'
import { SupportModal } from '../support/SupportPage.jsx'
import { SduPortalForm } from './SduPortalForm.jsx'

export function LoginPage({ onLogin, theme, toggleTheme }) {
  const [portalStep, setPortalStep] = useState('password')
  const [showSupport, setShowSupport] = useState(false)

  return (
    <main className="login-page">
      {/* Mobile SDU Campus Panoramic Header */}
      <div className="login-mobile-campus">
        <Brand subtitle="SDU University" />
        {toggleTheme && <ThemeToggle theme={theme} toggleTheme={toggleTheme} />}
      </div>

      <section className="login-copy">
        <Brand subtitle="SDU Academic Workspace" />

        <div className="login-hero">
          <span className="login-campus-badge">SDU University · Almaty</span>
          <h1>Your studies,<br />clear at a glance.</h1>
          <p>Grades, schedule, attendance, deadlines, and early academic risk insights from SDU — in one calm workspace.</p>
          <ul className="login-points">
            <li><Icons.CheckCircle size={17} /> Know your next class and upcoming deadlines</li>
            <li><Icons.CheckCircle size={17} /> Spot attendance and grade risks early</li>
            <li><Icons.CheckCircle size={17} /> Plan target grades with the What-if Planner</li>
          </ul>
        </div>

        <small className="login-foot">
          <Icons.Shield size={15} /> Secure sign-in through the official my.sdu.edu.kz portal
        </small>
      </section>

      <div className="login-right">
        <div className="login-card">
          <div className="login-header-row">
            <div className="login-header-text">
              <h2>{portalStep === 'code' ? 'Check your email' : 'Connect with SDU Portal'}</h2>
              <p>
                {portalStep === 'code'
                  ? 'Enter the 6-digit code SDU just sent you.'
                  : 'Sign in with your my.sdu.edu.kz student account.'}
              </p>
            </div>
            {toggleTheme && <ThemeToggle theme={theme} toggleTheme={toggleTheme} />}
          </div>

          <SduPortalForm
            onDone={onLogin}
            showDemo
            onStepChange={setPortalStep}
          />

          <button type="button" className="login-help" onClick={() => setShowSupport(true)}>
            Trouble signing in? Contact support
          </button>
        </div>
      </div>

      {showSupport && <SupportModal token={null} page="login" onClose={() => setShowSupport(false)} />}
    </main>
  )
}
