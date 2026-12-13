import React, { useEffect, useState } from 'react'
import { api } from '../../services/api.js'

// The five student switches. The server stores them; a switch that is off creates no matching warning.
export const NOTIFICATION_SWITCHES = [
  { key: 'attendance', label: 'Attendance warnings', hint: 'Courses whose confirmed absence rate needs attention.' },
  { key: 'grades', label: 'Grade warnings', hint: 'Current grades below 50%.' },
  { key: 'deadlines', label: 'Deadline reminders', hint: 'Unsubmitted deadlines due within 48 hours.' },
  { key: 'goals', label: 'Academic goal notifications', hint: 'Current grades below your course targets.' },
  { key: 'email', label: 'Email alerts (high risk & warnings)', hint: 'Send email alerts for high academic risk and enabled warnings to your student email. Off stops all warning emails.' },
]

const PREFS_PATH = '/api/student/notification-preferences'

export function NotificationSettings({ token }) {
  const [prefs, setPrefs] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [busyKey, setBusyKey] = useState('')
  const [status, setStatus] = useState({ key: '', ok: true, text: '' })

  useEffect(() => {
    let active = true
    api(PREFS_PATH, token)
      .then(saved => { if (active) setPrefs(saved) })
      .catch(e => { if (active) setLoadError(e.message || 'Could not load notification settings.') })
    return () => { active = false }
  }, [token])

  // Wait for the server before showing the new state, so "Saved" always means it was stored
  const toggle = async key => {
    if (!prefs || busyKey) return
    setBusyKey(key)
    setStatus({ key: '', ok: true, text: '' })
    try {
      const saved = await api(PREFS_PATH, token, {
        method: 'PUT', body: JSON.stringify({ [key]: !prefs[key] }),
      })
      setPrefs(saved)
      setStatus({ key, ok: true, text: 'Saved.' })
    } catch (e) {
      setStatus({ key, ok: false, text: `Not saved: ${e.message}` })
    } finally {
      setBusyKey('')
    }
  }

  return (
    <section className="settings-surface settings-notifications">
      <div className="settings-block-head">
        <h3>Notifications</h3>
        <p>Choose which academic warnings reach your inbox and your email.</p>
      </div>

      {loadError && <div className="alert-box alert-danger">{loadError}</div>}
      {!prefs && !loadError && <p className="muted" role="status">Loading…</p>}

      {prefs && (
        <ul className="inbox-pref-list">
          {NOTIFICATION_SWITCHES.map(row => (
            <li key={row.key}>
              <div>
                <b>{row.label}</b>
                <small className="muted">{row.hint}</small>
                {status.key === row.key && status.text && (
                  <small className={status.ok ? 'tone-success' : 'tone-danger'} role="status">{status.text}</small>
                )}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!!prefs[row.key]}
                aria-label={row.label}
                className={`inbox-switch ${prefs[row.key] ? 'on' : ''}`}
                disabled={busyKey !== ''}
                onClick={() => toggle(row.key)}
              >
                <span />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
