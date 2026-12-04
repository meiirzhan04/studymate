/* Single source of truth for Student and Teacher navigation, page metadata,
   legacy tab aliases, notification destinations, and hash deep-linking. */

import { Icons } from '../components/ui/Icons.jsx'
import { fmtDate, timeOfDay } from '../utils/format.js'

/* Legacy tab ID aliases so all existing callbacks/links keep working seamlessly. */
export const STUDENT_TAB_ALIASES = {
  dashboard: 'overview',
  transcript: 'grades',
  monitoring: 'risk',
  summary: 'reports',
  alerts: 'notifications',
  profile: 'settings',
  whatif: 'what-if',
}

export const STUDENT_NAV_GROUPS = [
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      { id: 'overview',   label: 'Overview',          shortLabel: 'Overview', icon: Icons.Home },
      { id: 'schedule',   label: 'Schedule',          shortLabel: 'Schedule', icon: Icons.Calendar },
      { id: 'grades',     label: 'Grades',            shortLabel: 'Grades',   icon: Icons.Book },
      { id: 'attendance', label: 'Attendance',        shortLabel: 'Attend.',  icon: Icons.CheckCircle },
      { id: 'tasks',      label: 'Tasks & Deadlines', shortLabel: 'Tasks',    icon: Icons.ListTodo },
    ],
  },
  {
    id: 'performance',
    label: 'Performance',
    items: [
      { id: 'risk',     label: 'Academic Risk',        shortLabel: 'Risk',     icon: Icons.Shield },
      { id: 'insights', label: 'Analytics & Insights', shortLabel: 'Insights', icon: Icons.Target },
      { id: 'goals',    label: 'Goals',                shortLabel: 'Goals',    icon: Icons.Award },
    ],
  },
  {
    id: 'tools',
    label: 'Study Tools',
    items: [
      { id: 'what-if', label: 'What-if Planner',  shortLabel: 'What-if', icon: Icons.Sliders },
      { id: 'focus',   label: 'Focus Timer',      shortLabel: 'Focus',   icon: Icons.Clock },
      { id: 'reports', label: 'Progress Reports', shortLabel: 'Reports', icon: Icons.FileText },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    items: [
      { id: 'notifications', label: 'Notifications',      shortLabel: 'Alerts',   icon: Icons.Bell },
      { id: 'settings',      label: 'Profile & Settings', shortLabel: 'Settings', icon: Icons.Settings },
      { id: 'support',       label: 'Help & Support',     shortLabel: 'Support',  icon: Icons.HelpCircle },
    ],
  },
]

/* Exactly 4 primary tabs + "More" drawer = 5 items on mobile */
export const STUDENT_MOBILE_PRIMARY = ['overview', 'schedule', 'grades', 'tasks']

export const STUDENT_VALID_IDS = new Set(STUDENT_NAV_GROUPS.flatMap(g => g.items.map(i => i.id)))

export function normalizeStudentTab(id) {
  if (!id) return 'overview'
  const mapped = STUDENT_TAB_ALIASES[id] || id
  return STUDENT_VALID_IDS.has(mapped) ? mapped : 'overview'
}

export function getStudentPageMeta(tab, { firstName = '', connected = false, classCount = 0, courseCount = 0 } = {}) {
  const id = normalizeStudentTab(tab)
  const meta = {
    overview:      [`Good ${timeOfDay()}${firstName ? `, ${firstName}` : ''}`, fmtDate()],
    schedule:      ['Schedule', connected && classCount ? `${classCount} scheduled classes per week` : 'Your daily and weekly class timetable'],
    grades:        ['Grades', connected && courseCount ? `${courseCount} ${courseCount === 1 ? 'course' : 'courses'} on your transcript` : 'Semester grades, history, and forecasts'],
    attendance:    ['Attendance', connected ? 'Course absence rates vs. the 30% SDU FX limit' : 'Track attendance across your courses'],
    tasks:         ['Tasks & Deadlines', 'Moodle deadlines and your personal study checklist'],
    risk:          ['Academic Risk', 'Grades, attendance and deadlines that need attention'],
    insights:      ['Analytics & Insights', 'Subject comparisons, study plan, and tutoring'],
    goals:         ['Goals', 'Track progress and plan targets for this term'],
    'what-if':     ['What-if Planner', 'Calculate the assessment score you need to reach your target'],
    focus:         ['Focus Timer', 'Run a distraction-free study session'],
    reports:       ['Progress Reports', 'Weekly and monthly summaries of your academic progress'],
    notifications: ['Notifications', 'Academic alerts and updates on your account'],
    settings:      ['Profile & Settings', 'Account details, SDU & Moodle connections, and preferences'],
    support:       ['Help & Support', 'Send a support request or follow up on existing conversations'],
  }
  return meta[id] || meta.overview
}

export function notifTarget(type) {
  if (type === 'low_grade' || type === 'grade_posted') return { tab: 'grades', label: 'View grades' }
  if (type === 'low_attendance') return { tab: 'attendance', label: 'View attendance' }
  if (type === 'teacher_intervention') return { tab: 'insights', label: 'Open study plan' }
  if (type === 'support_reply') return { tab: 'support', label: 'Open conversation' }
  if (type === 'missed_deadline') return { tab: 'tasks', label: 'View deadlines' }
  if (type === 'goal') return { tab: 'goals', label: 'Open goals' }
  if (type === 'risk_alert') return { tab: 'risk', label: 'Open Academic Risk' }
  return null
}

/* ─── Teacher Navigation ────────────────────────────────────── */
export const TEACHER_NAV_GROUPS = [
  {
    id: 'teaching',
    label: 'Teaching',
    items: [
      { id: 'overview',  label: 'Class Overview',     shortLabel: 'Overview',  icon: Icons.Home },
      { id: 'students',  label: 'Students',           shortLabel: 'Students',  icon: Icons.Users },
      { id: 'at-risk',   label: 'Students at Risk',   shortLabel: 'At Risk',   icon: Icons.Shield },
      { id: 'analytics', label: 'Academic Analytics', shortLabel: 'Analytics', icon: Icons.Chart },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    items: [
      { id: 'support', label: 'Help & Support', shortLabel: 'Support', icon: Icons.HelpCircle },
    ],
  },
]

export const TEACHER_MOBILE_PRIMARY = ['overview', 'students', 'at-risk', 'analytics']
export const TEACHER_VALID_IDS = new Set(TEACHER_NAV_GROUPS.flatMap(g => g.items.map(i => i.id)))

export function getTeacherPageMeta(tab, selectedStudentName = null) {
  if (tab === 'student-detail') {
    return [selectedStudentName || 'Student Profile', 'Academic overview, courses, and intervention log']
  }
  const meta = {
    overview:  ['Class Overview', 'Cohort summary and students requiring immediate attention'],
    students:  ['Students', 'Search, filter, and inspect students in your scope'],
    'at-risk': ['Students at Risk', 'Prioritized academic risk signals and AI early warnings'],
    analytics: ['Academic Analytics', 'Attendance and grade patterns across your cohort'],
    support:   ['Help & Support', 'Contact StudyMate support or view your requests'],
  }
  return meta[tab] || meta.overview
}

/* ─── Hash URL Deep-Link Helpers ────────────────────────────── */
export function readStudentHash() {
  if (typeof window === 'undefined') return 'overview'
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim()
  if (!raw || raw.startsWith('teacher')) return 'overview'
  return normalizeStudentTab(raw)
}

export function writeStudentHash(tab) {
  if (typeof window === 'undefined') return
  const next = `#/${normalizeStudentTab(tab)}`
  if (window.location.hash !== next) {
    window.history.pushState(null, '', next)
  }
}

export function readTeacherHash() {
  if (typeof window === 'undefined') return { tab: 'overview', studentId: null }
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim()
  if (raw.startsWith('teacher/students/')) {
    const sid = decodeURIComponent(raw.slice('teacher/students/'.length))
    if (sid) return { tab: 'student-detail', studentId: sid }
  }
  const sub = raw.startsWith('teacher/') ? raw.slice('teacher/'.length) : raw
  return { tab: TEACHER_VALID_IDS.has(sub) ? sub : 'overview', studentId: null }
}

export function writeTeacherHash(tab, studentId = null) {
  if (typeof window === 'undefined') return
  const next = tab === 'student-detail' && studentId
    ? `#/teacher/students/${encodeURIComponent(studentId)}`
    : `#/teacher/${TEACHER_VALID_IDS.has(tab) ? tab : 'overview'}`
  if (window.location.hash !== next) {
    window.history.pushState(null, '', next)
  }
}
