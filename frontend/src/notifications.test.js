import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  deleteConfirmText, filterCounts, filterNotifications, matchesFilter, notifCategory, previewText,
  pruneSelection, selectionState, toggleSelectAll,
} from './notifications.js'

const ITEMS = [
  { id: 1, type: 'low_attendance', title: 'INF 376 — High absence rate', detail: 'INF 376: 31% absent', course: 'INF 376', read: false },
  { id: 2, type: 'low_grade', title: 'Low Grade Warning', detail: 'INF 345: 42% — review the course material', course: 'INF 345', read: true },
  { id: 3, type: 'missed_deadline', title: 'Missed deadline', detail: 'Lab 4 was due yesterday', course: 'INF 451', read: false },
  { id: 4, type: 'goal', title: 'Scholarship grade threshold not met', detail: 'Target 70% not reached', course: null, read: true },
  { id: 5, type: 'risk_alert', title: 'Academic risk needs attention', detail: 'Absence limit exceeded', course: null, read: false },
  { id: 6, type: 'support_reply', title: 'Support replied', detail: 'Your ticket was answered', course: null, read: true },
]

test('each notification type lands in exactly one inbox category', () => {
  assert.equal(notifCategory('low_attendance'), 'attendance')
  assert.equal(notifCategory('grade_posted'), 'grades')
  assert.equal(notifCategory('missed_deadline'), 'deadlines')
  assert.equal(notifCategory('goal'), 'goals')
  assert.equal(notifCategory('risk_alert'), 'risk')
  assert.equal(notifCategory('support_reply'), 'support')
})

test('counts are the real totals per filter, not the search result', () => {
  const counts = filterCounts(ITEMS)
  assert.deepEqual(counts, { all: 6, unread: 3, risk: 1, attendance: 1, grades: 1, deadlines: 1, goals: 1, support: 1 })
  // The inbox passes the full list here, so typing a search never changes the filter counts
  assert.equal(filterCounts(ITEMS).all, 6)
})

test('filter and search work together', () => {
  assert.deepEqual(filterNotifications(ITEMS, { filter: 'grades' }).map(n => n.id), [2])
  assert.deepEqual(filterNotifications(ITEMS, { filter: 'unread', query: 'lab' }).map(n => n.id), [3])
  assert.deepEqual(filterNotifications(ITEMS, { filter: 'attendance', query: 'lab' }).map(n => n.id), [])
})

test('search is case-insensitive and matches title, detail and course', () => {
  assert.deepEqual(filterNotifications(ITEMS, { query: 'inf 345' }).map(n => n.id), [2])
  assert.deepEqual(filterNotifications(ITEMS, { query: 'TARGET 70' }).map(n => n.id), [4])
  assert.equal(filterNotifications(ITEMS, { query: '   ' }).length, 6)
})

test('the unread filter follows the read flag', () => {
  assert.ok(matchesFilter({ read: false, type: 'goal' }, 'unread'))
  assert.ok(!matchesFilter({ read: true, type: 'goal' }, 'unread'))
  assert.ok(matchesFilter({ read: true, type: 'x' }, 'all'))
})

test('select all selects every visible row, and a second press clears it', () => {
  const visible = [1, 2, 3]
  assert.equal(selectionState(new Set(), visible), 'none')
  assert.equal(selectionState(new Set([1]), visible), 'some')
  assert.equal(selectionState(new Set([1, 2, 3]), visible), 'all')
  assert.deepEqual([...toggleSelectAll(new Set(), visible)].sort(), [1, 2, 3])
  assert.deepEqual([...toggleSelectAll(new Set([1, 2, 3]), visible)], [])
})

test('a selection that is filtered out or deleted is dropped, not kept invisibly', () => {
  assert.deepEqual([...pruneSelection(new Set([1, 2, 9]), [2, 3])], [2])
})

test('preview is truncated only when long, and collapses whitespace', () => {
  assert.equal(previewText('short   text'), 'short text')
  const long = previewText('a'.repeat(300), 40)
  assert.equal(long.length, 40)
  assert.ok(long.endsWith('…'))
})

test('delete confirmation wording matches the count', () => {
  assert.equal(deleteConfirmText(1), 'Delete this notification permanently?')
  assert.equal(deleteConfirmText(4), 'Delete 4 notifications permanently?')
})
