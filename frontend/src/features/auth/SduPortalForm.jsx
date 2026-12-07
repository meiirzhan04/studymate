import React, { useState } from 'react'
import { api } from '../../services/api.js'
import { Icons } from '../../components/ui/Icons.jsx'

export function SduPortalForm({ token, onDone, onCancel, showDemo = false, onStepChange }) {
  const [step, setStepState] = useState('password')
  const [studentId, setStudentId] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [demoBusy, setDemoBusy] = useState(false)

  const setStep = next => {
    setStepState(next)
    onStepChange?.(next)
  }

  const submitPassword = async e => {
    e.preventDefault()
    setError('')
    if (!studentId.trim() || !password) {
      setError('Enter your SDU student number and password.')
      return
    }
    setBusy(true)
    try {
      const res = await api('/api/sdu/portal/login', token, {
        method: 'POST',
        body: JSON.stringify({ student_id: studentId.trim(), password }),
      })
      setPassword('')
      if (res.verification_required) {
        setPending(res.pending)
        setNotice(res.notice || 'SDU emailed you a 6-digit code.')
        setStep('code')
      } else {
        onDone(res)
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
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from the email.')
      return
    }
    setBusy(true)
    try {
      onDone(await api('/api/sdu/portal/verify', token, {
        method: 'POST',
        body: JSON.stringify({ pending, code }),
      }))
    } catch (err) {
      setError(err.message)
      if (/expired|sign in again/i.test(err.message)) {
        setStep('password')
        setCode('')
      }
    } finally {
      setBusy(false)
    }
  }

  const signInDemo = async () => {
    if (busy || demoBusy) return
    setDemoBusy(true)
    setError('')
    try {
      onDone(await api('/api/sdu/demo-connect', token, { method: 'POST' }))
    } catch (err) {
      setError(err.message)
    } finally {
      setDemoBusy(false)
    }
  }

  const anyBusy = busy || demoBusy

  return step === 'password' ? (
    <form onSubmit={submitPassword} className="login-form">
      <div className="field-group">
        <label className="field-label" htmlFor="sduStudentId">SDU student number</label>
        <div className="input-container">
          <div className="input-icon-left"><Icons.User size={16} /></div>
          <input
            id="sduStudentId"
            className="input-field"
            value={studentId}
            inputMode="numeric"
            autoComplete="username"
            onChange={e => { setStudentId(e.target.value); setError('') }}
            placeholder="e.g. 240103118"
          />
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="sduPassword">SDU portal password</label>
        <div className="input-container">
          <div className="input-icon-left"><Icons.Lock size={16} /></div>
          <input
            id="sduPassword"
            className="input-field has-right-btn"
            type={showPw ? 'text' : 'password'}
            value={password}
            autoComplete="current-password"
            onChange={e => { setPassword(e.target.value); setError('') }}
            placeholder="Your my.sdu.edu.kz password"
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
        <small className="field-hint">
          Used once to sign in to my.sdu.edu.kz. StudyMate never stores it.
        </small>
      </div>

      {error && (
        <div className="alert-box alert-danger" role="alert">
          <Icons.AlertTriangle size={16} /><span>{error}</span>
        </div>
      )}

      <button type="submit" className="btn-submit-primary" disabled={anyBusy}>
        {busy ? 'Signing in to SDU…' : 'Sign in with SDU →'}
      </button>

      {showDemo && (
        <>
          <div className="login-divider" role="separator">
            <span>or explore without an SDU login</span>
          </div>
          <button
            type="button"
            className="btn-ghost btn-block login-demo-btn"
            disabled={anyBusy}
            onClick={signInDemo}
          >
            <Icons.GraduationCap size={16} />
            <span>{demoBusy ? 'Opening demo workspace…' : 'Try Demo Student Account'}</span>
            <Icons.ArrowRight size={15} />
          </button>
          <small className="login-demo-hint">
            Pre-loaded with grades, schedule, attendance, deadlines, risk insights, goals &amp; reports.
          </small>
        </>
      )}

      {onCancel && (
        <button type="button" className="login-back" onClick={onCancel} disabled={anyBusy}>
          Cancel
        </button>
      )}
    </form>
  ) : (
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
          onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError('') }}
          placeholder="000000"
          autoFocus
        />
        <small className="field-hint">{notice}</small>
      </div>
      {error && (
        <div className="alert-box alert-danger" role="alert">
          <Icons.AlertTriangle size={16} /><span>{error}</span>
        </div>
      )}
      <button type="submit" className="btn-submit-primary" disabled={anyBusy || code.length !== 6}>
        {busy ? 'Checking code…' : 'Verify and continue →'}
      </button>
      <button
        type="button"
        className="login-back"
        onClick={() => { setStep('password'); setCode(''); setError('') }}
      >
        ← Use a different account
      </button>
    </form>
  )
}
