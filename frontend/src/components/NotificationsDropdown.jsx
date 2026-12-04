import React, { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../services/api.js'
import { timeAgo } from '../utils/format.js'
import { notifTarget } from '../app/navigation.js'
import { Icons } from './ui/Icons.jsx'
import { EmptyState, PageLoader } from './ui/Primitives.jsx'

export function notifMeta(type) {
  switch (type) {
    case 'low_grade':            return { icon: <Icons.AlertTriangle size={16} />, tone: 'warning' }
    case 'low_attendance':       return { icon: <Icons.Calendar size={16} />, tone: 'danger' }
    case 'critical':
    case 'danger':               return { icon: <Icons.AlertTriangle size={16} />, tone: 'danger' }
    case 'success':              return { icon: <Icons.CheckCircle size={16} />, tone: 'success' }
    case 'grade_posted':         return { icon: <Icons.Award size={16} />, tone: 'success' }
    case 'teacher_intervention': return { icon: <Icons.Mail size={16} />, tone: 'accent' }
    case 'support_reply':        return { icon: <Icons.Mail size={16} />, tone: 'accent' }
    case 'missed_deadline':      return { icon: <Icons.Clock size={16} />, tone: 'danger' }
    case 'goal':                 return { icon: <Icons.Award size={16} />, tone: 'accent' }
    case 'risk_alert':           return { icon: <Icons.Shield size={16} />, tone: 'danger' }
    default:                     return { icon: <Icons.Bell size={16} />, tone: 'accent' }
  }
}

export function NotifRow({ n, onOpen, children }) {
  const { icon, tone } = notifMeta(n.type)
  return (
    <li className={`notif-row ${n.read ? '' : 'unread'}`} onClick={onOpen}>
      <span className={`notif-icon tint-${tone}`}>{icon}</span>
      <div className="notif-body">
        <div className="notif-top">
          <b>{n.title}</b>
          <time>{timeAgo(n.created_at)}</time>
        </div>
        <p>{n.detail}</p>
        {children}
      </div>
      {!n.read && <span className="unread-dot" aria-label="Unread" />}
    </li>
  )
}

export function NotificationsDropdown({ token, unread, onUnreadChange, onSelectTab }) {
  const [isOpen, setIsOpen] = useState(false)
  const [notifs, setNotifs] = useState(null)
  const [loading, setLoading] = useState(false)
  const wrapperRef = useRef(null)

  const loadNotifs = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const data = await api('/api/student/notifications', token)
      setNotifs(data.items || [])
      if (typeof data.unread_count === 'number') {
        onUnreadChange(data.unread_count)
      }
    } catch (e) {
      console.warn('Notifications fetch error:', e)
    } finally {
      setLoading(false)
    }
  }, [token, onUnreadChange])

  useEffect(() => {
    if (isOpen) loadNotifs()
  }, [isOpen, loadNotifs])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = e => { if (e.key === 'Escape') setIsOpen(false) }
    const handleClickOutside = e => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setIsOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  // The server returns the real unread count after each change, so the bell and the inbox never drift apart
  const markRead = async id => {
    try {
      const res = await api(`/api/student/notifications/${id}/read`, token, { method: 'POST' })
      setNotifs(prev => (prev || []).map(n => n.id === id ? { ...n, read: true } : n))
      if (typeof res.unread_count === 'number') onUnreadChange(res.unread_count)
    } catch (err) {
      console.warn('Mark read error:', err)
    }
  }

  const markAllRead = async () => {
    if (!notifs) return
    const ids = notifs.filter(n => !n.read).map(n => n.id)
    if (!ids.length) return
    try {
      const res = await api('/api/student/notifications/bulk', token, {
        method: 'POST', body: JSON.stringify({ ids, action: 'read' }),
      })
      setNotifs(prev => (prev || []).map(n => ({ ...n, read: true })))
      if (typeof res.unread_count === 'number') onUnreadChange(res.unread_count)
    } catch (err) {
      console.warn('Mark all read error:', err)
    }
  }

  const openAll = () => {
    setIsOpen(false)
    onSelectTab?.('notifications')
  }

  return (
    <div className="popover-wrap" ref={wrapperRef}>
      <button
        type="button"
        className="icon-btn"
        onClick={() => setIsOpen(prev => !prev)}
        aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <Icons.Bell size={18} />
        {unread > 0 && <span className="badge-count">{unread}</span>}
      </button>

      {isOpen && (
        <div className="popover notif-popover" role="dialog" aria-label="Notifications">
          <div className="popover-head">
            <b>Notifications</b>
            {unread > 0 && (
              <button type="button" className="link-btn" onClick={markAllRead}>Mark all read</button>
            )}
          </div>

          <div className="popover-body" aria-live="polite">
            {loading && !notifs ? (
              <PageLoader label="Loading…" />
            ) : !notifs || notifs.length === 0 ? (
              <EmptyState icon={<Icons.CheckCircle size={20} />} title="You're all caught up" />
            ) : (
              <ul className="notif-list">
                {notifs.slice(0, 5).map(n => (
                  <NotifRow
                    key={n.id}
                    n={n}
                    onOpen={() => {
                      if (!n.read) markRead(n.id)
                      const target = notifTarget(n.type)
                      setIsOpen(false)
                      onSelectTab?.(target ? target.tab : 'notifications')
                    }}
                  />
                ))}
              </ul>
            )}
          </div>

          <button type="button" className="popover-foot" onClick={openAll}>
            View all notifications
          </button>
        </div>
      )}
    </div>
  )
}
