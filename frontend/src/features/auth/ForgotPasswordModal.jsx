import React, { useEffect, useState } from 'react'
import { api } from '../../services/api.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { Modal } from '../../components/ui/Primitives.jsx'

export function ForgotPasswordModal({ initialEmail = '', onClose, onPasswordReset }) {
  const [step, setStep] = useState(1)
  const [email, setEmail] = useState(initialEmail)
  const [code, setCode] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [showNewPw, setShowNewPw] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const [resendIn, setResendIn] = useState(0)

  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn(v => v - 1), 1000)
    return () => clearTimeout(t)
  }, [resendIn])

  const handleSendCode = async e => {
    e?.preventDefault()
    if (!email.trim()) return setErr('Please enter your registered email or Student ID')
    if (busy || resendIn > 0) return
    setBusy(true); setErr(''); setMsg('')
    try {
      const res = await api('/api/auth/send-reset-code', null, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      })
      if (res.target_email) setSentTo(res.target_email)
      setResendIn(res.resend_in || 60)
      setMsg(
        res.already_sent
          ? `A code was already sent to ${res.target_email}. Use the latest email.`
          : res.sent_via_email === false
            ? `We could not confirm delivery to ${res.target_email}. Wait a minute and resend, or contact support.`
            : `We sent a 6-digit code to ${res.target_email}.`
      )
      setStep(2)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  const handleCheckCode = async e => {
    e?.preventDefault()
    if (code.trim().length !== 6) return setErr('Enter the 6-digit code from the email')
    setBusy(true); setErr('')
    try {
      await api('/api/auth/check-reset-code', null, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), code: code.trim() }),
      })
      setMsg('')
      setStep(3)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  const handleSetNewPassword = async e => {
    e?.preventDefault()
    if (newPw.length < 6) return setErr('Password must be at least 6 characters long')
    if (newPw !== confirmPw) return setErr('Passwords do not match')
    setBusy(true); setErr('')
    try {
      await api('/api/auth/verify-reset-code', null, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), code: code.trim(), new_password: newPw }),
      })
      onPasswordReset?.(email.trim(), newPw)
      setStep(4)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  const titles = ['', 'Reset password', 'Enter verification code', 'Choose a new password', 'Password updated']

  return (
    <Modal
      title={titles[step]}
      subtitle={step < 4 ? `Step ${step} of 3` : 'You can sign in now'}
      onClose={onClose}
      busy={busy}
    >
      {step < 4 && (
        <div className="steps" aria-hidden="true">
          {[1, 2, 3].map(n => <span key={n} className={`step ${step >= n ? 'on' : ''}`} />)}
        </div>
      )}

      {step === 1 && (
        <form onSubmit={handleSendCode}>
          <div className="modal-body">
            <p>Enter the email or Student ID on your account. We will send you a 6-digit code.</p>
            <label>
              Email or Student ID
              <input
                type="text"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="e.g. 240103118 or you@gmail.com"
                autoComplete="email"
                autoFocus
              />
            </label>
            {err && <div className="alert-box alert-danger">{err}</div>}
          </div>
          <div className="modal-foot">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={!email.trim() || busy}>
              {busy ? 'Sending…' : <><Icons.Send size={15} /> Send code</>}
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={handleCheckCode}>
          <div className="modal-body">
            {msg && <div className="alert-box alert-success"><Icons.CheckCircle size={16} /><span>{msg}</span></div>}
            <p>Check <b>{sentTo || 'your inbox'}</b> (and spam folder), then enter the code.</p>
            <label>
              6-digit code
              <input
                className="otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={e => { setCode(e.target.value.replace(/\D/g, '')); setErr('') }}
                placeholder="••••••"
                autoFocus
              />
            </label>
            {err && <div className="alert-box alert-danger">{err}</div>}
            <button type="button" className="link-btn" onClick={handleSendCode} disabled={resendIn > 0 || busy}>
              {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
            </button>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn-ghost" onClick={() => { setStep(1); setErr('') }}>Back</button>
            <button type="submit" className="btn-primary" disabled={code.length !== 6 || busy}>
              {busy ? 'Checking…' : 'Continue'}
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={handleSetNewPassword}>
          <div className="modal-body">
            <label>
              New password
              <div style={{ position: 'relative' }}>
                <input
                  type={showNewPw ? 'text' : 'password'}
                  value={newPw}
                  onChange={e => setNewPw(e.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete="new-password"
                  style={{ paddingRight: 42 }}
                  autoFocus
                />
                <button
                  type="button"
                  className="input-btn-right"
                  onClick={() => setShowNewPw(v => !v)}
                  aria-label={showNewPw ? 'Hide password' : 'Show password'}
                >
                  {showNewPw ? <Icons.EyeOff size={16} /> : <Icons.Eye size={16} />}
                </button>
              </div>
            </label>
            <label>
              Repeat new password
              <input
                type={showNewPw ? 'text' : 'password'}
                value={confirmPw}
                onChange={e => setConfirmPw(e.target.value)}
                placeholder="Repeat the password"
                autoComplete="new-password"
              />
            </label>
            {err && <div className="alert-box alert-danger">{err}</div>}
          </div>
          <div className="modal-foot">
            <button type="submit" className="btn-primary" disabled={newPw.length < 6 || !confirmPw || busy}>
              {busy ? 'Saving…' : <><Icons.Lock size={15} /> Save password</>}
            </button>
          </div>
        </form>
      )}

      {step === 4 && (
        <>
          <div className="modal-body">
            <div className="alert-box alert-success"><Icons.CheckCircle size={16} /> Your password has been updated.</div>
            <p>Sign in with <b>{email}</b> and your new password.</p>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn-primary" onClick={onClose}>Back to sign in</button>
          </div>
        </>
      )}
    </Modal>
  )
}
