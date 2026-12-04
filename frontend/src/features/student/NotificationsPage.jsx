import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../../services/api.js'
import { notifTarget } from '../../app/navigation.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { EmptyState, PageLoader } from '../../components/ui/Primitives.jsx'
import { notifMeta } from '../../components/NotificationsDropdown.jsx'
import { timeAgo } from '../../utils/format.js'
import {
  NOTIF_FILTERS, deleteConfirmText, filterCounts, filterNotifications, previewText, pruneSelection,
  selectionState, toggleSelectAll,
} from '../../notifications.js'

<<<<<<< ours
const PREF_ROWS = [
  { key: 'attendance', label: 'Attendance warnings', hint: 'Courses whose confirmed absence rate needs attention.' },
  { key: 'grades', label: 'Grade warnings', hint: 'Low grades and grade updates from SDU.' },
  { key: 'deadlines', label: 'Deadline reminders', hint: 'Assignments that were due and are not submitted.' },
  { key: 'goals', label: 'Academic goal notifications', hint: 'Goals that are behind pace or no longer reachable.' },
]

const EMAIL_ROW = { key: 'email', label: 'Email delivery', hint: 'Academic warnings (attendance, grades, goals, deadlines) by email. Turning this off stops all warning emails, including manual ones.' }

/* ─── Preferences: categories, e-mail delivery, optional advisor copy ── */

function NotificationPreferences({ token, onNotice }) {
  const [prefs, setPrefs] = useState(null)
  const [advisor, setAdvisor] = useState({ email: '', saved: '', consent: false })
  const [advisorMsg, setAdvisorMsg] = useState({ text: '', ok: true })
  const [sendState, setSendState] = useState({ busy: false, text: '', ok: false })

  useEffect(() => {
    api('/api/student/notification-preferences', token).then(setPrefs).catch(() => setPrefs({}))
    api('/api/monitoring/curator', token).then(c => {
      setAdvisor({ email: c.email || '', saved: c.email || '', consent: !!c.consent })
    }).catch(() => {})
  }, [token])

  const toggle = async key => {
    if (!prefs) return
    const next = !prefs[key]
    setPrefs({ ...prefs, [key]: next })
    try {
      const saved = await api('/api/student/notification-preferences', token, {
        method: 'PUT', body: JSON.stringify({ [key]: next }),
      })
      setPrefs(saved)
    } catch (e) {
      setPrefs({ ...prefs, [key]: !next })
      onNotice({ ok: false, text: `Could not save ${key} preference: ${e.message}` })
    }
  }

  const saveAdvisor = async e => {
    e.preventDefault()
    setAdvisorMsg({ text: '', ok: true })
    try {
      if (!advisor.email.trim()) {
        await api('/api/monitoring/curator', token, { method: 'DELETE' })
        setAdvisor({ email: '', saved: '', consent: false })
        setAdvisorMsg({ text: 'Advisor copy removed.', ok: true })
        return
      }
      await api('/api/monitoring/curator', token, {
        method: 'PUT', body: JSON.stringify({ email: advisor.email.trim(), consent: true }),
      })
      setAdvisor({ email: advisor.email.trim(), saved: advisor.email.trim(), consent: true })
      setAdvisorMsg({ text: 'Advisor will be copied on warning emails.', ok: true })
    } catch (err) {
      setAdvisorMsg({ text: err.message, ok: false })
    }
  }

  const removeAdvisor = async () => {
    try {
      await api('/api/monitoring/curator', token, { method: 'DELETE' })
      setAdvisor({ email: '', saved: '', consent: false })
      setAdvisorMsg({ text: 'Advisor copy removed.', ok: true })
    } catch (err) {
      setAdvisorMsg({ text: err.message, ok: false })
    }
  }

  const sendNow = async () => {
    setSendState({ busy: true, text: '', ok: false })
    try {
      const r = await api('/api/monitoring/notify', token, { method: 'POST' })
      if (r.sent) {
        setSendState({ busy: false, ok: true, text: `Risk summary sent to ${r.to.join(', ')}.` })
      } else {
        setSendState({ busy: false, ok: false, text: `Not sent: ${r.reason || 'delivery failed'}` })
      }
    } catch (e) {
      setSendState({ busy: false, ok: false, text: `Not sent: ${e.message}` })
    }
  }

  // With an address: needs the consent box. Without one: only Save-as-removal, and only when something is saved.
  const hasAddress = advisor.email.trim() !== ''
  const canSaveAdvisor = hasAddress ? advisor.consent : !!advisor.saved

  return (
    <section className="inbox-prefs" aria-labelledby="inbox-prefs-title">
      <h2 id="inbox-prefs-title">Notification preferences</h2>
      <p className="muted inbox-prefs-lede">Choose which academic updates reach your inbox and whether StudyMate emails you.</p>

      <ul className="inbox-pref-list">
        {PREF_ROWS.concat(EMAIL_ROW).map(row => (
          <li key={row.key}>
            <div>
              <b>{row.label}</b>
              <small className="muted">{row.hint}</small>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!!prefs?.[row.key]}
              aria-label={row.label}
              className={`inbox-switch ${prefs?.[row.key] ? 'on' : ''}`}
              disabled={!prefs}
              onClick={() => toggle(row.key)}
            >
              <span />
            </button>
          </li>
        ))}
      </ul>

      <div className="inbox-advisor">
        <h3>Advisor or curator copy <span className="muted">(optional)</span></h3>
        <p className="muted">Only sent when you tick the consent box. Saving an address alone does not share your alerts.</p>
        <form onSubmit={saveAdvisor} className="inbox-advisor-form">
          <label htmlFor="advisor-email">Advisor email</label>
          <input
            id="advisor-email"
            className="input"
            type="email"
            placeholder="advisor@sdu.edu.kz"
            value={advisor.email}
            onChange={e => setAdvisor({ ...advisor, email: e.target.value })}
          />
          <label className="inbox-consent">
            <input
              type="checkbox"
              checked={advisor.consent}
              onChange={e => setAdvisor({ ...advisor, consent: e.target.checked })}
            />
            I agree that StudyMate may copy this advisor on my academic warning emails.
          </label>
          <div className="inbox-advisor-actions">
            <button type="submit" className="btn-primary btn-sm" disabled={!canSaveAdvisor}>
              Save advisor
            </button>
            {advisor.saved && (
              <button type="button" className="btn-ghost btn-sm" onClick={removeAdvisor}>Remove</button>
            )}
          </div>
          {advisorMsg.text && (
            <small className={advisorMsg.ok ? 'tone-success' : 'tone-danger'} role="status">{advisorMsg.text}</small>
          )}
        </form>
      </div>

      <div className="inbox-send">
        <button type="button" className="btn-ghost btn-sm" onClick={sendNow} disabled={sendState.busy}>
          <Icons.Mail size={14} /> {sendState.busy ? 'Sending…' : 'Send my warnings now'}
        </button>
        {sendState.text && (
          <small className={sendState.ok ? 'tone-success' : 'tone-danger'} role="status">{sendState.text}</small>
        )}
      </div>
    </section>
  )
}

=======
>>>>>>> theirs
/* ─── Inbox ──────────────────────────────────────────────────────── */

function InboxRow({ n, open, selected, onToggleOpen, onToggleSelect, onSelectTab }) {
  const { icon, tone } = notifMeta(n.type)
  const target = notifTarget(n.type)
  return (
    <li className={`inbox-row ${n.read ? '' : 'unread'} ${open ? 'open' : ''}`}>
      <div
        className="inbox-row-main"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={onToggleOpen}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggleOpen() } }}
      >
        <input
          type="checkbox"
          className="inbox-select"
          aria-label={`Select ${n.title}`}
          checked={selected}
          onClick={e => e.stopPropagation()}
          onChange={onToggleSelect}
        />
        <span className={`notif-icon tint-${tone}`}>{icon}</span>
        <span className="inbox-title">{n.title}</span>
        <span className="inbox-preview">{previewText(n.detail)}</span>
        <time className="inbox-time" dateTime={n.created_at} title={n.created_at ? new Date(n.created_at).toLocaleString('en-GB', { timeZone: 'Asia/Almaty' }) : ''}>
          {timeAgo(n.created_at)}
        </time>
        <span className={`unread-dot-inline ${n.read ? '' : 'on'}`} aria-label={n.read ? 'Read' : 'Unread'} />
      </div>
      {open && (
        <div className="inbox-detail">
          <p>{n.detail}</p>
<<<<<<< ours
          {(target || n.course) && (
            <div className="inbox-detail-actions">
              {target && (
                <button type="button" className="link-btn" onClick={() => onSelectTab?.(target.tab)}>
                  {target.label}
                </button>
              )}
              {n.course && (
                <a className="link-btn" href={`mailto:advisor@sdu.edu.kz?subject=Regarding ${encodeURIComponent(n.course)}`}>
                  Contact advisor
                </a>
              )}
=======
          {target && (
            <div className="inbox-detail-actions">
              <button type="button" className="link-btn" onClick={() => onSelectTab?.(target.tab)}>
                {target.label}
              </button>
>>>>>>> theirs
            </div>
          )}
        </div>
      )}
    </li>
  )
}

export function NotificationsPage({ token, onUnreadChange, onSelectTab }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState(() => new Set())
  const [openId, setOpenId] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    api('/api/student/notifications', token)
      .then(d => {
        setItems(d.items || [])
        onUnreadChange?.(d.unread_count ?? 0)
      })
      .catch(e => setError(e.message))
  }, [token, onUnreadChange])

  useEffect(() => { load() }, [load])

  const visible = useMemo(() => filterNotifications(items || [], { filter, query }), [items, filter, query])
  const visibleIds = useMemo(() => visible.map(n => n.id), [visible])
  const counts = useMemo(() => filterCounts(items || []), [items])
  const selectedVisible = useMemo(() => pruneSelection(selected, visibleIds), [selected, visibleIds])
  const headerState = selectionState(selectedVisible, visibleIds)

  const applyUnread = count => { if (typeof count === 'number') onUnreadChange?.(count) }

  const runBulk = async action => {
    const ids = [...selectedVisible]
    if (!ids.length) return
    setBusy(true)
    setNotice(null)
    try {
      const res = await api('/api/student/notifications/bulk', token, {
        method: 'POST', body: JSON.stringify({ ids, action }),
      })
      if (action === 'delete') {
        setItems(prev => (prev || []).filter(n => !ids.includes(n.id)))
        setNotice({ ok: true, text: `Deleted ${res.changed} ${res.changed === 1 ? 'notification' : 'notifications'}.` })
      } else {
        const read = action === 'read'
        setItems(prev => (prev || []).map(n => (ids.includes(n.id) ? { ...n, read } : n)))
        setNotice({ ok: true, text: read ? `Marked ${res.changed} as read.` : `Marked ${res.changed} as unread.` })
      }
      applyUnread(res.unread_count)
      setSelected(new Set())
      setConfirmDelete(false)
    } catch (e) {
      setNotice({ ok: false, text: `Could not update notifications: ${e.message}` })
      load()
    } finally {
      setBusy(false)
    }
  }

  const openRow = async n => {
    setOpenId(prev => (prev === n.id ? null : n.id))
    if (!n.read) {
      try {
        const res = await api(`/api/student/notifications/${n.id}/read`, token, { method: 'POST' })
        setItems(prev => (prev || []).map(x => (x.id === n.id ? { ...x, read: true } : x)))
        applyUnread(res.unread_count)
      } catch (e) {
        setNotice({ ok: false, text: `Could not mark as read: ${e.message}` })
      }
    }
  }

  if (error) return <div className="page page-narrow"><div className="alert-box alert-danger">{error}</div></div>
  if (!items) return <PageLoader label="Loading notifications…" />

  const toggleSelect = id => setSelected(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  const selectedCount = selectedVisible.size

  return (
    <div className="page inbox-page page-fade">
      <div className="inbox-toolbar">
        <label className="inbox-search">
          <Icons.Search size={15} />
          <input
            type="search"
            placeholder="Search notifications"
            aria-label="Search notifications"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </label>
        <div className="inbox-filters" role="group" aria-label="Filter notifications">
          {NOTIF_FILTERS.map(f => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              className={`inbox-chip ${filter === f.id ? 'active' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label} <span className="inbox-chip-count tabular">{counts[f.id] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="inbox-bulk">
        <label className="inbox-select-all">
          <input
            type="checkbox"
            aria-label="Select all visible notifications"
            checked={headerState === 'all'}
            ref={el => { if (el) el.indeterminate = headerState === 'some' }}
            disabled={!visibleIds.length}
            onChange={() => setSelected(toggleSelectAll(selectedVisible, visibleIds))}
          />
          <span>{selectedCount ? `${selectedCount} selected` : 'Select all'}</span>
        </label>
        <div className="inbox-bulk-actions">
          <button type="button" className="btn-ghost btn-sm" disabled={!selectedCount || busy} onClick={() => runBulk('read')}>Mark as read</button>
          <button type="button" className="btn-ghost btn-sm" disabled={!selectedCount || busy} onClick={() => runBulk('unread')}>Mark as unread</button>
          <button type="button" className="btn-ghost btn-sm inbox-danger" disabled={!selectedCount || busy} onClick={() => setConfirmDelete(true)}>Delete selected</button>
        </div>
        {confirmDelete && (
          <div className="inbox-confirm" role="alertdialog" aria-label="Confirm deletion">
            <span>{deleteConfirmText(selectedCount)}</span>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>Cancel</button>
            <button type="button" className="btn-primary btn-sm inbox-danger-solid" onClick={() => runBulk('delete')} disabled={busy}>Delete</button>
          </div>
        )}
      </div>

      {notice && (
        <div className={`alert-box ${notice.ok ? 'alert-success' : 'alert-danger'} inbox-notice`} role="status">
          {notice.text}
        </div>
      )}

      <div className="inbox-sheet">
        {visible.length === 0 ? (
          <EmptyState
            icon={<Icons.CheckCircle size={20} />}
            title={items.length === 0 ? "You're all caught up" : 'No matching notifications'}
            text={items.length === 0 ? 'No academic notifications on your account.' : 'Try another filter or search term.'}
          />
        ) : (
          <ul className="inbox-list">
            {visible.map(n => (
              <InboxRow
                key={n.id}
                n={n}
                open={openId === n.id}
                selected={selectedVisible.has(n.id)}
                onToggleOpen={() => openRow(n)}
                onToggleSelect={() => toggleSelect(n.id)}
                onSelectTab={onSelectTab}
              />
            ))}
          </ul>
        )}
      </div>

<<<<<<< ours
      <NotificationPreferences token={token} onNotice={setNotice} />
=======
>>>>>>> theirs
    </div>
  )
}
