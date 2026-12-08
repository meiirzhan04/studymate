import React, { useState } from 'react'
import { api } from '../../services/api.js'
import { getPasswordStrength } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { Brand, ThemeToggle } from '../../components/ui/Primitives.jsx'
import { SupportModal } from '../support/SupportPage.jsx'
import { ForgotPasswordModal } from './ForgotPasswordModal.jsx'
import { SduPortalForm } from './SduPortalForm.jsx'

export function LoginPage({ onLogin, theme, toggleTheme }) {
  const [authMode, setAuthMode] = useState('login')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [fieldErr, setFieldErr] = useState({})
  const [busy, setBusy] = useState(false)
  const [demoBusy, setDemoBusy] = useState(false)

  // Registration state (student accounts only)
  const [regName, setRegName] = useState('')
  const [regId, setRegId] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPw, setRegPw] = useState('')
  const pwStrength = getPasswordStrength(regPw)

  // Modals & 2FA state
  const [showForgot, setShowForgot] = useState(false)
  const [showPortalConnect, setShowPortalConnect] = useState(false)
  const [portalStep, setPortalStep] = useState(null)
  const [code, setCode] = useState('')
  const [showSupport, setShowSupport] = useState(false)

  const trimmedId = identifier.trim()
  const isStudentNumber = /^\d{6,12}$/.test(trimmedId)
  const anyBusy = busy || demoBusy

  const signInDemo = async () => {
    if (anyBusy) return
    setDemoBusy(true)
    setError('')
    try {
      onLogin(await api('/api/sdu/demo-connect', null, { method: 'POST' }))
    } catch (err) {
      setError(err.message)
    } finally {
      setDemoBusy(false)
    }
  }

  const submit = async e => {
    e.preventDefault()
    setError('')
    const fe = {}
    if (!trimmedId) fe.identifier = 'Enter your student number or email'
    if (!password) fe.password = 'Please enter your password'
    setFieldErr(fe)
    if (Object.keys(fe).length) return
    setBusy(true)
    try {
      if (isStudentNumber || trimmedId.toLowerCase() === 'demo' || trimmedId.toLowerCase() === 'demo2026') {
        const res = await api('/api/sdu/portal/login', null, {
          method: 'POST',
          body: JSON.stringify({ student_id: trimmedId, password }),
        })
        if (res.verification_required) {
          setPassword(''); setCode(''); setPortalStep({ pending: res.pending, notice: res.notice })
        } else {
          onLogin(res)
        }
      } else {
        onLogin(await api('/api/auth/login', null, {
          method: 'POST',
          body: JSON.stringify({ identifier: trimmedId, password }),
        }))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const submitCode = async e => {
    e.preventDefault()
    setError('')
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code from the email.')
    setBusy(true)
    try {
      onLogin(await api('/api/sdu/portal/verify', null, {
        method: 'POST',
        body: JSON.stringify({ pending: portalStep.pending, code }),
      }))
    } catch (err) {
      setError(err.message)
      if (/expired|sign in again/i.test(err.message)) setPortalStep(null)
    } finally {
      setBusy(false)
    }
  }

  const handleRegister = async e => {
    e.preventDefault()
    setError('')
    const fe = {}
    if (!regName.trim()) fe.regName = 'Please enter your full name'
    if (!regId.trim()) fe.regId = 'Please enter your Student ID'
    if (!regPw) fe.regPw = 'Please enter a password'
    else if (regPw.length < 6) fe.regPw = 'Password must be at least 6 characters'
    setFieldErr(fe)
    if (Object.keys(fe).length) return
    setBusy(true)
    try {
      const authData = await api('/api/auth/register', null, {
        method: 'POST',
        body: JSON.stringify({
          name: regName.trim(),
          identifier: regId.trim(),
          password: regPw,
          role: 'student',
          email: regEmail.trim() || undefined,
        }),
      })
      onLogin(authData)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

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
              <h2>
                {portalStep
                  ? 'Check your email'
                  : showPortalConnect
                    ? 'Connect with SDU Portal'
                    : authMode === 'login'
                      ? 'Welcome back'
                      : 'Create your account'}
              </h2>
              <p>
                {portalStep
                  ? 'Enter the 6-digit code SDU just sent you.'
                  : showPortalConnect
                    ? 'Sign in with your my.sdu.edu.kz student account.'
                    : authMode === 'login'
                      ? 'Sign in to open your StudyMate workspace.'
                      : 'Create a student account in under a minute.'}
              </p>
            </div>
            {toggleTheme && <ThemeToggle theme={theme} toggleTheme={toggleTheme} />}
          </div>

          {portalStep ? (
            <form onSubmit={submitCode} className="login-form">
              <div className="field-group">
                <label className="field-label" htmlFor="sduCode">Verification code</label>
                <input
                  id="sduCode"
                  className="input-field code-input"
                  value={code}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  autoFocus
                  onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError('') }}
                />
                <small className="field-hint">{portalStep.notice}</small>
              </div>
              {error && <div className="alert-box alert-danger"><Icons.AlertTriangle size={16} /><span>{error}</span></div>}
              <button className="btn-submit-primary" disabled={anyBusy || code.length !== 6}>
                {busy ? 'Checking code…' : 'Verify and sign in →'}
              </button>
              <button type="button" className="login-back" onClick={() => { setPortalStep(null); setError('') }}>
                ← Use a different account
              </button>
            </form>
          ) : showPortalConnect ? (
            <SduPortalForm onDone={onLogin} showDemo onCancel={() => setShowPortalConnect(false)} />
          ) : (
            <>
              <button type="button" className="sdu-primary-hero-btn" disabled={anyBusy} onClick={() => setShowPortalConnect(true)}>
                <span className="sdu-mark">SDU</span>
                <span>Connect with SDU Portal</span>
                <Icons.ArrowRight size={16} />
              </button>

              <button
                type="button"
                className="btn-ghost btn-block login-demo-btn"
                style={{ marginBottom: 14 }}
                disabled={anyBusy}
                onClick={signInDemo}
              >
                <Icons.GraduationCap size={16} />
                <span>{demoBusy ? 'Opening demo workspace…' : 'Try Demo Student Account'}</span>
                <Icons.ArrowRight size={15} />
              </button>

              <div className="segmented-control">
                <button
                  type="button"
                  className={`segmented-btn ${authMode === 'login' ? 'active' : ''}`}
                  onClick={() => { setAuthMode('login'); setError(''); setFieldErr({}) }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${authMode === 'register' ? 'active' : ''}`}
                  onClick={() => { setAuthMode('register'); setError(''); setFieldErr({}) }}
                >
                  Create Account
                </button>
              </div>

              {authMode === 'login' ? (
                <form onSubmit={submit} className="login-form">
                  <div className="field-group">
                    <label className="field-label" htmlFor="identifier">Student ID or email</label>
                    <div className="input-container">
                      <div className="input-icon-left"><Icons.User size={16} /></div>
                      <input
                        id="identifier"
                        className={`input-field ${fieldErr.identifier ? 'input-invalid' : ''}`}
                        value={identifier}
                        onChange={e => { setIdentifier(e.target.value); setFieldErr(f => ({ ...f, identifier: '' })) }}
                        placeholder="e.g. 240103118 or student@sdu.edu.kz"
                        autoComplete="username"
                      />
                    </div>
                    {fieldErr.identifier && <div className="field-error">{fieldErr.identifier}</div>}
                  </div>

                  <div className="field-group">
                    <div className="field-label">
                      <label htmlFor="password">Password</label>
                      <button type="button" className="field-label-link" onClick={() => setShowForgot(true)}>
                        Forgot password?
                      </button>
                    </div>
                    <div className="input-container">
                      <div className="input-icon-left"><Icons.Lock size={16} /></div>
                      <input
                        id="password"
                        className={`input-field has-right-btn ${fieldErr.password ? 'input-invalid' : ''}`}
                        type={showPw ? 'text' : 'password'}
                        value={password}
                        onChange={e => { setPassword(e.target.value); setFieldErr(f => ({ ...f, password: '' })) }}
                        placeholder={isStudentNumber ? 'Your my.sdu password' : 'Enter password'}
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        className="input-btn-right"
                        onClick={() => setShowPw(v => !v)}
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                      >
                        {showPw ? <Icons.EyeOff size={16} /> : <Icons.Eye size={16} />}
                      </button>
                    </div>
                    {fieldErr.password
                      ? <div className="field-error">{fieldErr.password}</div>
                      : <small className="field-hint">Sign in with my.sdu.edu.kz or your StudyMate password. StudyMate never stores portal passwords.</small>}
                  </div>

                  {error && (
                    <div className="alert-box alert-danger" role="alert">
                      <Icons.AlertTriangle size={16} /><span>{error}</span>
                    </div>
                  )}

                  <button type="submit" className="btn-submit-primary" disabled={anyBusy}>
                    {busy ? (isStudentNumber ? 'Signing in to SDU…' : 'Signing in…') : 'Sign in →'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="login-form">
                  <div className="login-form-row">
                    <div className="field-group">
                      <label className="field-label" htmlFor="regName">Full name</label>
                      <div className="input-container">
                        <div className="input-icon-left"><Icons.User size={16} /></div>
                        <input
                          id="regName"
                          className={`input-field ${fieldErr.regName ? 'input-invalid' : ''}`}
                          value={regName}
                          onChange={e => { setRegName(e.target.value); setFieldErr(f => ({ ...f, regName: '' })) }}
                          placeholder="e.g. Aigerim Nurlan"
                          autoComplete="name"
                        />
                      </div>
                      {fieldErr.regName && <div className="field-error">{fieldErr.regName}</div>}
                    </div>

                    <div className="field-group">
                      <label className="field-label" htmlFor="regId">Student ID</label>
                      <div className="input-container">
                        <div className="input-icon-left"><Icons.Award size={16} /></div>
                        <input
                          id="regId"
                          className={`input-field ${fieldErr.regId ? 'input-invalid' : ''}`}
                          value={regId}
                          onChange={e => { setRegId(e.target.value); setFieldErr(f => ({ ...f, regId: '' })) }}
                          placeholder="e.g. 240103118"
                          autoComplete="username"
                        />
                      </div>
                      {fieldErr.regId && <div className="field-error">{fieldErr.regId}</div>}
                    </div>
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="regEmail">Email (for password recovery)</label>
                    <div className="input-container">
                      <div className="input-icon-left"><Icons.Mail size={16} /></div>
                      <input
                        id="regEmail"
                        className="input-field"
                        type="email"
                        value={regEmail}
                        onChange={e => setRegEmail(e.target.value)}
                        placeholder="e.g. user@sdu.edu.kz"
                        autoComplete="email"
                      />
                    </div>
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="regPw">Password</label>
                    <div className="input-container">
                      <div className="input-icon-left"><Icons.Lock size={16} /></div>
                      <input
                        id="regPw"
                        className={`input-field has-right-btn ${fieldErr.regPw ? 'input-invalid' : ''}`}
                        type={showPw ? 'text' : 'password'}
                        value={regPw}
                        onChange={e => { setRegPw(e.target.value); setFieldErr(f => ({ ...f, regPw: '' })) }}
                        placeholder="At least 6 characters"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="input-btn-right"
                        onClick={() => setShowPw(v => !v)}
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                      >
                        {showPw ? <Icons.EyeOff size={16} /> : <Icons.Eye size={16} />}
                      </button>
                    </div>
                    {fieldErr.regPw && <div className="field-error">{fieldErr.regPw}</div>}
                    {regPw && (
                      <div>
                        <div className="pw-strength-bar">
                          {[1, 2, 3, 4].map(step => (
                            <div key={step} className={`pw-strength-step ${pwStrength.score >= step ? pwStrength.cls : ''}`} />
                          ))}
                        </div>
                        <div className="pw-strength-hint">
                          <span>Strength: <b>{pwStrength.label}</b></span>
                          <span>Min. 6 chars</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {error && (
                    <div className="alert-box alert-danger" role="alert">
                      <Icons.AlertTriangle size={16} /><span>{error}</span>
                    </div>
                  )}

                  <button type="submit" className="btn-submit-primary" disabled={anyBusy}>
                    {busy ? 'Creating account…' : 'Create Account →'}
                  </button>
                </form>
              )}
            </>
          )}

          <button type="button" className="login-help" onClick={() => setShowSupport(true)}>
            Trouble signing in? Contact support
          </button>
        </div>
      </div>

      {showSupport && <SupportModal token={null} page="login" onClose={() => setShowSupport(false)} />}
      {showForgot && (
        <ForgotPasswordModal
          initialEmail={identifier}
          onClose={() => setShowForgot(false)}
          onPasswordReset={(em, pw) => { setIdentifier(em); setPassword(pw) }}
        />
      )}
    </main>
  )
}
