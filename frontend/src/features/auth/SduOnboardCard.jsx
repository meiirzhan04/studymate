import React, { useState } from 'react'
import { Icons } from '../../components/ui/Icons.jsx'
import { Brand, ThemeToggle } from '../../components/ui/Primitives.jsx'
import { AvatarMenu } from '../../components/AvatarMenu.jsx'
import { SupportModal } from '../support/SupportPage.jsx'
import { SduPortalForm } from './SduPortalForm.jsx'

export function SduOnboardCard({ onConnect }) {
  return (
    <div className="page page-narrow page-fade">
      <article className="onboard-sheet">
        <div className="onboard-campus-banner" aria-hidden="true" />
        <div className="onboard">
          <div className="onboard-icon"><Icons.GraduationCap size={24} /></div>
          <h2>Connect your SDU account</h2>
          <p>Your schedule, grades, attendance, and academic risk insights will appear here automatically.</p>
          <button type="button" className="btn-primary btn-lg" onClick={onConnect}>
            Connect SDU Platform <Icons.ArrowRight size={16} />
          </button>
          <small>Secure sign-in through the official my.sdu.edu.kz portal.</small>
        </div>
      </article>
    </div>
  )
}

/* Dedicated full-screen onboarding flow for authenticated students who have not
   yet linked my.sdu.edu.kz — no empty 14-item dashboard sidebar clutter. */
export function SduOnboardingScreen({ user, token, logout, onUpdateUser, theme, toggleTheme, onConnected }) {
  const [showForm, setShowForm] = useState(false)
  const [showSupport, setShowSupport] = useState(false)
  const firstName = (user?.name || '').split(' ')[0]

  return (
    <main className="onboard-page">
      <header className="onboard-topbar">
        <Brand subtitle="SDU Academic Workspace" />
        <div className="topbar-actions">
          <button type="button" className="btn-ghost btn-sm" onClick={() => setShowSupport(true)}>
            <Icons.HelpCircle size={15} /> Support
          </button>
          {toggleTheme && <ThemeToggle theme={theme} toggleTheme={toggleTheme} />}
          <AvatarMenu
            user={user}
            logout={logout}
            token={token}
            onUpdateUser={onUpdateUser}
            onOpenSupport={() => setShowSupport(true)}
          />
        </div>
      </header>

      <div className="onboard-center">
        <article className="onboard-sheet onboard-sheet-standalone">
          <div className="onboard-campus-banner" aria-hidden="true">
            <span className="onboard-campus-tag">SDU University · Almaty</span>
          </div>

          {showForm ? (
            <div className="onboard-form-wrap">
              <div className="onboard-form-head">
                <h2>Connect SDU Platform</h2>
                <p>Sign in with your my.sdu.edu.kz credentials to sync your academic records.</p>
              </div>
              <SduPortalForm
                token={token}
                showDemo
                onDone={onConnected}
                onCancel={() => setShowForm(false)}
              />
            </div>
          ) : (
            <div className="onboard">
              <div className="onboard-icon"><Icons.GraduationCap size={24} /></div>
              <h1>Welcome{firstName ? `, ${firstName}` : ''}</h1>
              <p>
                Connect your official SDU portal account to unlock your live timetable, transcript, attendance tracking, and early academic risk alerts.
              </p>

              <ul className="onboard-benefits">
                <li><Icons.Calendar size={15} /> Live daily & weekly schedule</li>
                <li><Icons.Book size={15} /> Semester GPA & transcript</li>
                <li><Icons.Shield size={15} /> Attendance FX & risk alerts</li>
              </ul>

              <button type="button" className="btn-primary btn-lg" onClick={() => setShowForm(true)}>
                Connect SDU Platform <Icons.ArrowRight size={16} />
              </button>

              <div className="onboard-foot">
                <small><Icons.Shield size={13} /> Secure sign-in via my.sdu.edu.kz · StudyMate never stores your password</small>
                <button type="button" className="link-btn" onClick={logout}>Sign in with a different account</button>
              </div>
            </div>
          )}
        </article>
      </div>

      {showSupport && (
        <SupportModal token={token} defaultEmail={user?.email || ''} page="onboarding" onClose={() => setShowSupport(false)} />
      )}
    </main>
  )
}
