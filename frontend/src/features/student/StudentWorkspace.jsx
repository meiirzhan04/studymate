import React, { useCallback, useEffect, useState } from 'react'
import { api } from '../../services/api.js'
import { useDeadlines, useSduWorkspace } from '../../hooks/useSduData.js'
import {
  STUDENT_MOBILE_PRIMARY, STUDENT_NAV_GROUPS,
  getStudentPageMeta, normalizeStudentTab, readStudentHash, writeStudentHash,
} from '../../app/navigation.js'
import { AppShell } from '../../layouts/AppShell.jsx'
import { AvatarMenu } from '../../components/AvatarMenu.jsx'
import { NotificationsDropdown } from '../../components/NotificationsDropdown.jsx'
import { Icons } from '../../components/ui/Icons.jsx'
import { Modal, Status, ThemeToggle } from '../../components/ui/Primitives.jsx'
import { AuthGateScreen } from '../../app/App.jsx'
import { SduOnboardingScreen } from '../auth/SduOnboardCard.jsx'
import { SduPortalForm } from '../auth/SduPortalForm.jsx'
import { MoodleConnectModal } from '../auth/MoodleConnectModal.jsx'
import { SupportPage } from '../support/SupportPage.jsx'
import { AcademicRiskPage } from '../monitoring/AcademicRiskPage.jsx'
import { OverviewPage } from './OverviewPage.jsx'
import { SchedulePage } from './SchedulePage.jsx'
import { GradesPage } from './GradesPage.jsx'
import { AttendancePage } from './AttendancePage.jsx'
import { TasksPage } from './TasksPage.jsx'
import { InsightsPage } from './InsightsPage.jsx'
import { GoalsPage } from './GoalsPage.jsx'
import { WhatIfPage } from './WhatIfPage.jsx'
import { FocusPage } from './FocusPage.jsx'
import { ReportsPage } from './ReportsPage.jsx'
import { NotificationsPage } from './NotificationsPage.jsx'
import { SettingsPage } from './SettingsPage.jsx'

export function StudentWorkspace({ token, user, logout, onUpdateUser, theme, toggleTheme, setTheme }) {
  const [tab, setTabState] = useState(() => readStudentHash())
  const [unread, setUnread] = useState(0)
  const [gradesSemester, setGradesSemester] = useState(null)
  const [whatIfCourse, setWhatIfCourse] = useState(null)
  const [riskSection] = useState('overview')
  const [showPortalConnect, setShowPortalConnect] = useState(false)
  const [showMoodleConnect, setShowMoodleConnect] = useState(false)
  const [toast, setToast] = useState('')

  const setTab = useCallback(rawId => {
    const next = normalizeStudentTab(rawId)
    setTabState(next)
    writeStudentHash(next)
  }, [])

  useEffect(() => {
    const onHash = () => setTabState(readStudentHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const {
    sduStatus,
    sduChecking,
    sduCheckError,
    sduLoading,
    sduData,
    syncVersion,
    syncError,
    checkSduStatus,
    loadSduLiveData,
    syncSdu,
    disconnectSdu,
    refreshUnread,
    bumpSyncVersion,
  } = useSduWorkspace(token, setUnread)

  const connected = !!sduStatus?.connected
  const deadlines = useDeadlines(token, connected)

  const showToast = (text, ms = 3500) => {
    setToast(text)
    setTimeout(() => setToast(''), ms)
  }

  const handlePortalConnected = async () => {
    setShowPortalConnect(false)
    const status = await checkSduStatus()
    if (!status?.connected) return
    await loadSduLiveData()
    try {
      const res = await api('/api/sdu/sync?auto=true', token, { method: 'POST' })
      if (res?.synced) bumpSyncVersion()
      if (res?.new_notifications) refreshUnread()
    } catch {}
    showToast('Connected to SDU')
  }

  const handleSduSync = async () => {
    try {
      const res = await syncSdu()
      showToast(
        res.new_notifications
          ? `Synced · ${res.new_notifications} new update${res.new_notifications > 1 ? 's' : ''}`
          : (res.demo_mode ? 'Demo data updated' : 'Synced with SDU')
      )
    } catch (e) {
      showToast(e.message || 'Sync failed', 4000)
    }
  }

  const handleSduDisconnect = async () => {
    if (!window.confirm('Are you sure you want to disconnect your SDU Platform account?')) return
    try {
      await disconnectSdu()
      setTab('overview')
      showToast('SDU account disconnected')
    } catch (e) {
      showToast(e.message || 'Disconnect failed', 4000)
    }
  }

  const openWhatIf = course => {
    setWhatIfCourse(course && typeof course === 'object' ? course : null)
    setTab('what-if')
  }

  const firstName = (user?.name || sduData.profile?.fullname || '').split(' ')[0]
  const [title, subtitle] = getStudentPageMeta(tab, {
    firstName,
    connected,
    classCount: sduData.schedule?.length || 0,
    courseCount: sduData.transcript?.length || 0,
  })

  const syncedAt = sduData.lastFetched
    ? new Date(sduData.lastFetched).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : null

  const sidebarFooter = collapsed => (
    connected ? (
      <div className="sync-row">
        <div className="sync-text">
          <Status tone={sduStatus?.demo_mode ? 'warning' : 'success'}>
            {sduStatus?.demo_mode ? 'Demo data' : 'SDU synced'}
          </Status>
          {syncedAt && <small>Updated {syncedAt}</small>}
        </div>
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          onClick={handleSduSync}
          disabled={sduLoading}
          title="Sync with SDU"
          aria-label="Sync with SDU"
        >
          <Icons.Refresh size={15} className={sduLoading ? 'spinning' : ''} />
        </button>
      </div>
    ) : (
      <button
        type="button"
        className={collapsed ? 'icon-btn' : 'btn-primary btn-block btn-sm'}
        onClick={() => setShowPortalConnect(true)}
        title="Connect SDU"
        aria-label="Connect SDU"
      >
        {collapsed ? <Icons.GraduationCap size={17} /> : 'Connect SDU'}
      </button>
    )
  )

  const mobileDrawerFooter = close => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 4px 0', borderTop: '1px solid var(--border)' }}>
      {connected ? (
        <>
          <Status tone={sduStatus?.demo_mode ? 'warning' : 'success'}>
            {sduStatus?.demo_mode ? 'Demo data' : 'SDU connected'}{syncedAt ? ` · ${syncedAt}` : ''}
          </Status>
          <button
            type="button"
            className="btn-ghost btn-sm"
            disabled={sduLoading}
            onClick={() => { close(); handleSduSync() }}
          >
            <Icons.Refresh size={14} className={sduLoading ? 'spinning' : ''} /> Sync
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn-primary btn-block"
          onClick={() => { close(); setShowPortalConnect(true) }}
        >
          Connect SDU
        </button>
      )}
    </div>
  )

  // 1. Loading SDU connection status — never flash dashboard or onboarding card
  if (sduChecking) {
    return <AuthGateScreen label="Loading your SDU workspace…" />
  }

  // 2. Network/server error while checking SDU status — allow retry instead of falsely disconnecting
  if (sduCheckError && !sduStatus) {
    return (
      <AuthGateScreen
        error={sduCheckError}
        onRetry={() => checkSduStatus()}
        onSignOut={logout}
      />
    )
  }

  // 3. Authenticated student without a connected SDU account — dedicated full-screen SDU onboarding
  if (!connected) {
    return (
      <SduOnboardingScreen
        user={user}
        token={token}
        logout={logout}
        onUpdateUser={onUpdateUser}
        theme={theme}
        toggleTheme={toggleTheme}
        onConnected={handlePortalConnected}
      />
    )
  }

  return (
    <>
      <AppShell
        roleLabel="SDU Student"
        navGroups={STUDENT_NAV_GROUPS}
        mobilePrimaryIds={STUDENT_MOBILE_PRIMARY}
        activeTab={tab}
        onSelectTab={setTab}
        badges={{
          notifications: unread,
          tasks: deadlines.data?.overdue?.length || 0,
        }}
        title={title}
        subtitle={subtitle}
        crumbLabel={tab === 'overview' ? 'Overview' : title}
        hidePageHeader={['overview', 'goals', 'reports', 'attendance'].includes(tab)}
        toast={toast}
        sidebarFooter={sidebarFooter}
        mobileDrawerFooter={mobileDrawerFooter}
        topbarActions={
          <>
            {toggleTheme && <ThemeToggle theme={theme} toggleTheme={toggleTheme} />}
            <NotificationsDropdown
              token={token}
              unread={unread}
              onUnreadChange={setUnread}
              onSelectTab={setTab}
            />
            <AvatarMenu
              user={user}
              logout={logout}
              token={token}
              onUpdateUser={onUpdateUser}
              onOpenProfile={() => setTab('settings')}
              onOpenSupport={() => setTab('support')}
            />
          </>
        }
      >
        {tab === 'overview' && (
          <OverviewPage
            firstName={firstName}
            sduData={sduData}
            sduLoading={sduLoading}
            sduStatus={sduStatus}
            onConnect={() => setShowPortalConnect(true)}
            setTab={setTab}
            token={token}
            syncVersion={syncVersion}
            deadlines={deadlines}
            onOpenMoodle={() => setShowMoodleConnect(true)}
            onOpenCourses={sem => { setGradesSemester(sem); setTab('grades') }}
          />
        )}
        {tab === 'schedule' && (
          <SchedulePage
            sduData={sduData}
            sduLoading={sduLoading}
            sduStatus={sduStatus}
            onConnect={() => setShowPortalConnect(true)}
            onRetry={loadSduLiveData}
          />
        )}
        {tab === 'grades' && (
          <GradesPage
            key={gradesSemester ?? 'all'}
            sduData={sduData}
            sduLoading={sduLoading}
            sduStatus={sduStatus}
            onConnect={() => setShowPortalConnect(true)}
            token={token}
            userId={user?.id}
            initialSemester={gradesSemester}
            onOpenWhatIf={openWhatIf}
          />
        )}
        {tab === 'attendance' && (
          <AttendancePage
            token={token}
            syncVersion={syncVersion}
            onSync={handleSduSync}
            syncError={syncError}
            sduData={sduData}
            sduLoading={sduLoading}
            sduStatus={sduStatus}
            onConnect={() => setShowPortalConnect(true)}
          />
        )}
        {tab === 'tasks' && (
          <TasksPage
            userId={user?.id}
            token={token}
            sduData={sduData}
            sduStatus={sduStatus}
            deadlines={deadlines}
            onOpenMoodle={() => setShowMoodleConnect(true)}
            onConnectSdu={() => setShowPortalConnect(true)}
          />
        )}
        {tab === 'risk' && (
          <AcademicRiskPage
            api={api}
            token={token}
            sduStatus={sduStatus}
            sduData={sduData}
            deadlines={deadlines}
            onConnect={() => setShowPortalConnect(true)}
            onSync={handleSduSync}
            syncing={sduLoading}
            version={syncVersion}
            initialSection={riskSection}
            onSelectTab={setTab}
          />
        )}
        {tab === 'insights' && (
          <InsightsPage
            token={token}
            sduStatus={sduStatus}
            onConnect={() => setShowPortalConnect(true)}
          />
        )}
        {tab === 'goals' && (
          <GoalsPage
            syncVersion={syncVersion}
            token={token}
            onOpenWhatIf={openWhatIf}
          />
        )}
        {tab === 'what-if' && (
          <WhatIfPage
            token={token}
            transcript={sduData.transcript || []}
            initialCourse={whatIfCourse}
          />
        )}
        {tab === 'focus' && (
          <FocusPage onOpenTasks={() => setTab('tasks')} />
        )}
        {tab === 'reports' && (
          <ReportsPage
            token={token}
            userName={user?.name || sduData.profile?.fullname || ''}
          />
        )}
        {tab === 'notifications' && (
          <NotificationsPage
            token={token}
            onUnreadChange={setUnread}
            onSelectTab={setTab}
          />
        )}
        {tab === 'settings' && (
          <SettingsPage
            sduData={sduData}
            sduLoading={sduLoading}
            sduStatus={sduStatus}
            deadlines={deadlines}
            onConnectSdu={() => setShowPortalConnect(true)}
            onDisconnectSdu={handleSduDisconnect}
            onSyncSdu={handleSduSync}
            onOpenMoodle={() => setShowMoodleConnect(true)}
            user={user}
            token={token}
            onUpdateUser={onUpdateUser}
            theme={theme}
            setTheme={setTheme}
          />
        )}
        {tab === 'support' && (
          <SupportPage
            token={token}
            defaultEmail={sduData.profile?.email || ''}
            page="student"
          />
        )}
      </AppShell>

      {showPortalConnect && (
        <Modal
          title="Connect your SDU account"
          subtitle="Sign in with your my.sdu.edu.kz account."
          onClose={() => setShowPortalConnect(false)}
        >
          <SduPortalForm token={token} onDone={handlePortalConnected} />
        </Modal>
      )}

      {showMoodleConnect && (
        <MoodleConnectModal
          token={token}
          moodleConnected={!!deadlines.data?.moodle_connected}
          reason={deadlines.data?.moodle_connected && !deadlines.data?.available ? deadlines.data?.reason : null}
          onClose={() => setShowMoodleConnect(false)}
          onDone={action => {
            setShowMoodleConnect(false)
            deadlines.refresh()
            bumpSyncVersion()
            showToast(action === 'disconnected' ? 'Moodle disconnected' : 'Moodle connected')
          }}
        />
      )}
    </>
  )
}
