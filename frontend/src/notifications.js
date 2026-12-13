/* ─── Notifications inbox helpers (pure, no React) ───────────────────── */

export const NOTIF_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'risk', label: 'Academic Risk' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'grades', label: 'Grades' },
  { id: 'deadlines', label: 'Deadlines' },
  { id: 'goals', label: 'Goals' },
  { id: 'support', label: 'Support' },
]

const CATEGORY_BY_TYPE = {
  risk_alert: 'risk',
  low_attendance: 'attendance',
  low_grade: 'grades',
  grade_posted: 'grades',
  missed_deadline: 'deadlines',
  goal: 'goals',
  support_reply: 'support',
}

/** Inbox category of a notification type; anything else is 'other' (shown under All only). */
export function notifCategory(type) {
  return CATEGORY_BY_TYPE[type] || 'other'
}

export function matchesFilter(notification, filter) {
  if (!filter || filter === 'all') return true
  if (filter === 'unread') return !notification.read
  return notifCategory(notification.type) === filter
}

export function matchesQuery(notification, query) {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return true
  return [notification.title, notification.detail, notification.course]
    .some(text => String(text || '').toLowerCase().includes(q))
}

/** Filter and search together: both must match. */
export function filterNotifications(items = [], { filter = 'all', query = '' } = {}) {
  return items.filter(n => matchesFilter(n, filter) && matchesQuery(n, query))
}

/** Actual counts per filter, taken from the full list (not from the search result). */
export function filterCounts(items = []) {
  const counts = { all: items.length, unread: 0, risk: 0, attendance: 0, grades: 0, deadlines: 0, goals: 0, support: 0 }
  for (const n of items) {
    if (!n.read) counts.unread += 1
    const category = notifCategory(n.type)
    if (category in counts) counts[category] += 1
  }
  return counts
}

/** Keep only ids that are still visible; a deleted or filtered-out row is no longer selected. */
export function pruneSelection(selected, visibleIds) {
  const visible = new Set(visibleIds)
  return new Set([...selected].filter(id => visible.has(id)))
}

/** 'none' | 'some' | 'all' for the header checkbox. */
export function selectionState(selected, visibleIds) {
  if (!visibleIds.length) return 'none'
  const count = visibleIds.filter(id => selected.has(id)).length
  if (count === 0) return 'none'
  return count === visibleIds.length ? 'all' : 'some'
}

/** Header checkbox: select every visible row, or clear the selection when all are already selected. */
export function toggleSelectAll(selected, visibleIds) {
  return selectionState(selected, visibleIds) === 'all' ? new Set() : new Set(visibleIds)
}

/** One-line preview for a collapsed row; the full text is shown when the row opens. */
export function previewText(detail = '', max = 140) {
  const text = String(detail || '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

/** "Delete 3 notifications?" wording that matches the count. */
export function deleteConfirmText(count) {
  return count === 1 ? 'Delete this notification permanently?' : `Delete ${count} notifications permanently?`
}
