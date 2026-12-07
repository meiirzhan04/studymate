import React, { useEffect, useRef, useState } from 'react'
import { api } from '../services/api.js'
import { initials } from '../utils/format.js'
import { Icons } from './ui/Icons.jsx'

export function AvatarMenu({ user, logout, token, onUpdateUser, onOpenProfile, onOpenSupport }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [nameVal, setNameVal] = useState(user?.name || '')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const handleOutside = e => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false)
        setEditing(false)
      }
    }
    const handleEsc = e => {
      if (e.key === 'Escape') {
        setOpen(false)
        setEditing(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  const saveName = async e => {
    e?.preventDefault()
    if (!nameVal.trim() || !token) return
    setSaving(true)
    setErr('')
    try {
      await api('/api/me/profile', token, {
        method: 'PUT',
        body: JSON.stringify({ name: nameVal.trim() }),
      })
      onUpdateUser?.({ ...user, name: nameVal.trim() })
      setMsg('Saved')
      setTimeout(() => {
        setEditing(false)
        setMsg('')
        setOpen(false)
      }, 650)
    } catch (error) {
      setErr(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="popover-wrap" ref={ref}>
      <button
        type="button"
        className="avatar"
        onClick={() => setOpen(v => !v)}
        aria-label="User menu"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        {initials(user?.name)}
      </button>

      {open && (
        <div className="popover menu" role="menu">
          <div className="menu-head">
            <b>{user?.name ?? 'User'}</b>
            <span>
              {user?.student_id
                ? `ID ${user.student_id}`
                : (user?.email ?? user?.id ?? '')}
            </span>
          </div>

          {editing ? (
            <form onSubmit={saveName} className="menu-form">
              <label htmlFor="display-name">Display name</label>
              <input
                id="display-name"
                className="input"
                type="text"
                value={nameVal}
                onChange={e => setNameVal(e.target.value)}
                autoFocus
              />
              {err && <small className="tone-danger">{err}</small>}
              <div className="menu-form-actions">
                <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
                <button type="submit" className="btn-primary btn-sm" disabled={saving || !nameVal.trim()}>
                  {saving ? 'Saving…' : (msg || 'Save')}
                </button>
              </div>
            </form>
          ) : (
            <>
              {onOpenProfile && (
                <button type="button" className="menu-item" role="menuitem" onClick={() => { setOpen(false); onOpenProfile() }}>
                  <Icons.Settings size={15} /> Profile & Settings
                </button>
              )}
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                onClick={() => { setEditing(true); setNameVal(user?.name || ''); setErr('') }}
              >
                <Icons.Edit size={15} /> Edit display name
              </button>
              {onOpenSupport && (
                <button type="button" className="menu-item" role="menuitem" onClick={() => { setOpen(false); onOpenSupport() }}>
                  <Icons.HelpCircle size={15} /> Help & Support
                </button>
              )}
            </>
          )}

          <div className="menu-sep" />
          <button type="button" className="menu-item danger" role="menuitem" onClick={() => { setOpen(false); logout() }}>
            <Icons.SignOut size={15} /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}
