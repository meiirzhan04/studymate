import React, { useEffect, useState } from 'react'
import { api } from '../../services/api.js'
import { initials } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { Status } from '../../components/ui/Primitives.jsx'
import { SetPasswordModal } from '../auth/SetPasswordModal.jsx'
import { NotificationSettings } from './NotificationSettings.jsx'

const SETTINGS_NAV = [
  { id: 'profile',    label: 'Profile',            icon: Icons.User },
  { id: 'accounts',   label: 'Connected Accounts', icon: Icons.GraduationCap },
  { id: 'security',   label: 'Security',           icon: Icons.Lock },
  { id: 'appearance', label: 'Appearance',         icon: Icons.Sun },
  { id: 'notifications', label: 'Notifications',   icon: Icons.Bell },
]

export function SettingsPage({
  sduData,
  sduLoading,
  sduStatus,
  deadlines,
  onConnectSdu,
  onDisconnectSdu,
  onSyncSdu,
  onOpenMoodle,
  user,
  token,
  onUpdateUser,
  theme,
  setTheme,
}) {
  const [section, setSection] = useState('profile') // 'profile' | 'accounts' | 'security' | 'appearance' | 'notifications'
  const [showPassword, setShowPassword] = useState(false)
  const [nameInput, setNameInput] = useState(user?.name || '')
  const [savingName, setSavingName] = useState(false)
  const [nameMsg, setNameMsg] = useState('')
  const [nameErr, setNameErr] = useState('')

  useEffect(() => {
    setNameInput(user?.name || '')
  }, [user?.name])

  const p = sduData?.profile || {}
  const connected = !!sduStatus?.connected
  const demo = !!sduStatus?.demo_mode
  const moodleConnected = !!deadlines?.data?.moodle_connected
  const moodleAvailable = !!deadlines?.data?.available

  const saveDisplayName = async e => {
    e.preventDefault()
    if (!nameInput.trim()) return
    setSavingName(true); setNameMsg(''); setNameErr('')
    try {
      await api('/api/me/profile', token, {
        method: 'PUT',
        body: JSON.stringify({ name: nameInput.trim() }),
      })
      onUpdateUser?.({ ...user, name: nameInput.trim() })
      setNameMsg('Display name updated.')
    } catch (err) {
      setNameErr(err.message)
    } finally {
      setSavingName(false)
    }
  }

  const displayEmail = p.email || user?.email || (p.student_id ? `${p.student_id}@sdu.edu.kz` : '—')
  const studentId = p.student_id || user?.student_id || '—'
  const programLabel = p.program
    ? `${p.program}${p.course_year ? ` · Year ${p.course_year}` : ''}`
    : null

  return (
    <div className="page page-fade">
      <div className="settings-layout">
        {/* Left: Focused 4-Section Settings Navigation */}
        <aside className="settings-nav" aria-label="Settings sections">
          {SETTINGS_NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`settings-nav-btn ${section === id ? 'active' : ''}`}
              aria-current={section === id ? 'page' : undefined}
              onClick={() => setSection(id)}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </aside>

        {/* Right: Clean, Border-Light Account Management Workspace */}
        <div className="settings-panel">
          {section === 'profile' && (
            <>
              <section className="settings-surface">
                <div className="settings-identity">
                  <div className="avatar avatar-lg">{initials(user?.name || p.fullname)}</div>
                  <div className="settings-identity-copy">
                    <h2>{user?.name || p.fullname}</h2>
                    <div className="settings-identity-meta">
                      <span>SDU Student Account</span>
                    </div>
                  </div>
                </div>

                <div className="settings-meta-grid">
                  <div className="settings-meta-item">
                    <span>Email address</span>
                    <strong>{displayEmail}</strong>
                  </div>
                  <div className="settings-meta-item">
                    <span>Student ID</span>
                    <strong className="tabular">{studentId}</strong>
                  </div>
                  {p.faculty && (
                    <div className="settings-meta-item">
                      <span>Faculty</span>
                      <strong>{p.faculty}</strong>
                    </div>
                  )}
                  {programLabel && (
                    <div className="settings-meta-item">
                      <span>Academic program</span>
                      <strong>{programLabel}</strong>
                    </div>
                  )}
                </div>
              </section>

              <section className="settings-surface">
                <div className="settings-block-head">
                  <h3>Display name</h3>
                  <p>Shown in your StudyMate greeting and workspace header.</p>
                </div>

                <form onSubmit={saveDisplayName} className="form-stack">
                  <label className="sr-only" htmlFor="settings-display-name">Display name</label>
                  <div className="settings-inline-form">
                    <input
                      id="settings-display-name"
                      className="input"
                      value={nameInput}
                      onChange={e => { setNameInput(e.target.value); setNameMsg('') }}
                      maxLength={100}
                    />
                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={savingName || !nameInput.trim() || nameInput.trim() === (user?.name || '')}
                    >
                      {savingName ? 'Saving…' : 'Save changes'}
                    </button>
                  </div>
                  {nameMsg && <span className="tone-success" style={{ fontSize: 13 }} role="status">{nameMsg}</span>}
                  {nameErr && <div className="alert-box alert-danger">{nameErr}</div>}
                </form>
              </section>
            </>
          )}

          {section === 'accounts' && (
            <div className="settings-service-list">
              <article className="settings-service-card">
                <div className="settings-service-brand">
                  <div className="settings-service-icon">SDU</div>
                  <div className="connection-meta">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <b>SDU Platform (my.sdu.edu.kz)</b>
                      <Status tone={!connected ? 'neutral' : demo ? 'warning' : 'success'}>
                        {!connected ? 'Not connected' : demo ? 'Demo mode' : 'Connected'}
                      </Status>
                    </div>
                    <p>
                      {connected
                        ? `Syncs your schedule, transcript, and attendance. Last sync: ${sduData?.lastFetched ? new Date(sduData.lastFetched).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}.`
                        : 'Connect your SDU student portal to sync grades, timetable, and attendance.'}
                    </p>
                  </div>
                </div>
                <div className="connection-actions">
                  {connected ? (
                    <>
                      <button type="button" className="btn-ghost btn-sm" onClick={onSyncSdu} disabled={sduLoading}>
                        <Icons.Refresh size={14} className={sduLoading ? 'spinning' : ''} />
                        {sduLoading ? 'Syncing…' : 'Sync now'}
                      </button>
                      <button type="button" className="btn-danger btn-sm" onClick={onDisconnectSdu}>
                        Disconnect
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn-primary btn-sm" onClick={onConnectSdu}>
                      Connect SDU
                    </button>
                  )}
                </div>
              </article>

              <article className="settings-service-card">
                <div className="settings-service-brand">
                  <div className="settings-service-icon">LMS</div>
                  <div className="connection-meta">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <b>SDU Moodle (moodle.sdu.edu.kz)</b>
                      <Status tone={moodleAvailable ? 'success' : moodleConnected ? 'warning' : 'neutral'}>
                        {moodleAvailable ? 'Connected' : moodleConnected ? 'Reconnect required' : 'Not connected'}
                      </Status>
                    </div>
                    <p>
                      {moodleAvailable
                        ? 'Syncing upcoming and overdue course assignment deadlines automatically.'
                        : moodleConnected
                          ? (deadlines?.data?.reason || 'Your Moodle session needs to be refreshed.')
                          : 'Connect Moodle to view and export upcoming assignment deadlines in Tasks & Deadlines.'}
                    </p>
                  </div>
                </div>
                <div className="connection-actions">
                  {moodleAvailable && deadlines?.refresh && (
                    <button type="button" className="btn-ghost btn-sm" onClick={() => deadlines.refresh()}>
                      <Icons.Refresh size={14} /> Sync now
                    </button>
                  )}
                  <button type="button" className={moodleAvailable ? 'btn-ghost btn-sm' : 'btn-primary btn-sm'} onClick={onOpenMoodle} disabled={!connected}>
                    {moodleAvailable ? 'Manage Moodle' : moodleConnected ? 'Reconnect Moodle' : 'Connect Moodle'}
                  </button>
                </div>
              </article>
            </div>
          )}

          {section === 'security' && (
            <section className="settings-surface">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                <div className="settings-block-head" style={{ marginBottom: 0 }}>
                  <h3>StudyMate sign-in password</h3>
                  <p>Set or update a password to sign in directly with your Student ID or email.</p>
                </div>
                <button type="button" className="btn-ghost" onClick={() => setShowPassword(true)}>
                  <Icons.Lock size={15} /> Set or change password
                </button>
              </div>
            </section>
          )}

          {section === 'appearance' && (
            <section className="settings-surface">
              <div className="settings-block-head">
                <h3>Appearance</h3>
                <p>Select your preferred StudyMate workspace theme.</p>
              </div>

              <div className="theme-choice-grid" role="radiogroup" aria-label="Color theme">
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === 'light'}
                  className={`theme-choice-card ${theme === 'light' ? 'active' : ''}`}
                  onClick={() => setTheme('light')}
                >
                  <span className="theme-swatch theme-swatch-light" aria-hidden="true" />
                  <span className="course-main">
                    <b>Light</b>
                    <span>Sunlit campus limestone</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={theme === 'dark'}
                  className={`theme-choice-card ${theme === 'dark' ? 'active' : ''}`}
                  onClick={() => setTheme('dark')}
                >
                  <span className="theme-swatch theme-swatch-dark" aria-hidden="true" />
                  <span className="course-main">
                    <b>Dark</b>
                    <span>Evening architectural slate</span>
                  </span>
                </button>
              </div>
            </section>
          )}

          {section === 'notifications' && <NotificationSettings token={token} />}
        </div>
      </div>

      {showPassword && (
        <SetPasswordModal
          token={token}
          studentId={p.student_id || user?.student_id}
          onClose={() => setShowPassword(false)}
        />
      )}
    </div>
  )
}
