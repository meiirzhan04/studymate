import React, { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api.js'
import { useTheme } from '../hooks/useTheme.js'
import { Brand, LogoLoader } from '../components/ui/Primitives.jsx'
import { LoginPage } from '../features/auth/LoginPage.jsx'
import { SduCallback } from '../features/auth/SduCallback.jsx'
import { StudentWorkspace } from '../features/student/StudentWorkspace.jsx'

function readStoredSession() {
  try {
    const raw = JSON.parse(localStorage.getItem('session'))
    if (raw && typeof raw.access_token === 'string' && raw.access_token.trim() && raw.user?.role === 'student') {
      return raw
    }
    if (raw) localStorage.removeItem('session')
    return null
  } catch {
    try { localStorage.removeItem('session') } catch {}
    return null
  }
}

export function AuthGateScreen({ label, error, onRetry, onSignOut }) {
  if (!error) {
    // Same spinning logo as the splash in index.html, so a reload flows straight into it
    return (
      <main className="auth-gate-screen">
        <LogoLoader size={72} label={label || 'Verifying session…'} className="logo-loader-screen" />
      </main>
    )
  }
  return (
    <main className="auth-gate-screen" role="status" aria-live="polite">
      <div className="auth-gate-card">
        <Brand subtitle="SDU Academic Workspace" />
        {error ? (
          <>
            <h2>Unable to reach StudyMate</h2>
            <p className="muted">{error}</p>
            <div className="auth-gate-actions">
              <button type="button" className="btn-primary" onClick={onRetry}>Try again</button>
              <button type="button" className="btn-ghost" onClick={onSignOut}>Sign out</button>
            </div>
          </>
        ) : (
          <div className="auth-gate-loader">
            <div className="spinner spinner-lg" />
            <span>{label || 'Verifying session…'}</span>
          </div>
        )}
      </div>
    </main>
  )
}

export function App() {
  const [session, setSession] = useState(readStoredSession)
  // 'unauthenticated' | 'checking' | 'authenticated' | 'offline'
  const [authState, setAuthState] = useState(() => (readStoredSession() ? 'checking' : 'unauthenticated'))
  const [authError, setAuthError] = useState('')
  const [verifyTick, setVerifyTick] = useState(0)
  const [theme, toggleTheme, setTheme] = useTheme()

  const clearSession = useCallback((resetHash = true) => {
    try { localStorage.removeItem('session') } catch {}
    if (resetHash && typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname)
    }
    setSession(null)
    setAuthError('')
    setAuthState('unauthenticated')
  }, [])

  const login = useCallback(s => {
    if (!s?.access_token || s?.user?.role !== 'student') return
    try { localStorage.setItem('session', JSON.stringify(s)) } catch {}
    setSession(s)
    setAuthError('')
    setAuthState('authenticated')
  }, [])

  const logout = useCallback(() => {
    clearSession(true)
  }, [clearSession])

  const updateUser = useCallback(updatedUser => {
    setSession(prev => {
      if (!prev) return prev
      const next = { ...prev, user: updatedUser }
      try { localStorage.setItem('session', JSON.stringify(next)) } catch {}
      return next
    })
  }, [])

  // Validate restored session token against /api/me before mounting any protected dashboard
  useEffect(() => {
    if (authState !== 'checking' || !session?.access_token) return
    let cancelled = false
    api('/api/me', session.access_token)
      .then(freshUser => {
        if (cancelled) return
        if (freshUser?.role !== 'student') {
          clearSession(false)
          return
        }
        setSession(prev => {
          if (!prev) return prev
          const next = { ...prev, user: { ...prev.user, ...freshUser } }
          try { localStorage.setItem('session', JSON.stringify(next)) } catch {}
          return next
        })
        setAuthError('')
        setAuthState('authenticated')
      })
      .catch(err => {
        if (cancelled) return
        if (err.status === 401 || err.status === 403 || /expired|sign in/i.test(err.message || '')) {
          clearSession(false)
        } else {
          setAuthError(err.message || 'Could not verify your session.')
          setAuthState('offline')
        }
      })
    return () => { cancelled = true }
  }, [authState, session?.access_token, verifyTick, clearSession])

  useEffect(() => {
    const onAuthExpired = () => clearSession(false)
    window.addEventListener('auth:expired', onAuthExpired)
    return () => window.removeEventListener('auth:expired', onAuthExpired)
  }, [clearSession])

  const isCallback = typeof window !== 'undefined' && window.location.pathname.startsWith('/auth/sdu/callback')
  if (isCallback) return <SduCallback onLogin={login} />

  if (authState === 'checking' || authState === 'offline') {
    return (
      <AuthGateScreen
        label="Verifying your session…"
        error={authState === 'offline' ? authError : ''}
        onRetry={() => { setAuthError(''); setAuthState('checking'); setVerifyTick(t => t + 1) }}
        onSignOut={logout}
      />
    )
  }

  if (authState !== 'authenticated' || !session) {
    return <LoginPage onLogin={login} theme={theme} toggleTheme={toggleTheme} />
  }

  return (
    <StudentWorkspace
      token={session.access_token}
      user={session.user}
      logout={logout}
      onUpdateUser={updateUser}
      theme={theme}
      toggleTheme={toggleTheme}
      setTheme={setTheme}
    />
  )
}
