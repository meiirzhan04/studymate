/* Attendance calculations for the Attendance page. Pure functions, covered by attendancePlan.test.js.
 * Inputs are real synced SDU values: total contact hours, confirmed absent hours, upcoming scheduled hours,
 * and the attendance goal saved in Goals. Unmarked (past, not yet submitted) hours are never counted as absences. */
import { ABSENCE_LIMIT } from './utils/academics.js'

const hoursOf = value => {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return null
  const n = Number(value)
  return n >= 0 ? n : null
}
const round1 = value => Math.round(value * 10) / 10

/** Largest number of absences that keeps attendance at or above the goal (integer academic hours). */
export function maxGoalAbsences(total, goal) {
  return Math.floor((total * (100 - goal)) / 100)
}

/** Largest number of absences that stays below the FX limit: ceil(total × 30%) − 1. */
export function maxFxAbsences(total, limit = ABSENCE_LIMIT) {
  return Math.ceil((total * limit) / 100) - 1
}

/** Attendance rate from SDU when reported, otherwise from confirmed absent hours. Null when neither is known. */
export function currentAttendance({ total, absent, absencePercent }) {
  const reported = hoursOf(absencePercent)
  if (reported != null && reported <= 100) return round1(100 - reported)
  const t = hoursOf(total)
  const a = hoursOf(absent)
  if (!t || a == null) return null
  return round1(((t - a) / t) * 100)
}

/** Allowances for one course. Any value that depends on missing data is null, never zero. */
export function allowances({ total, absent, upcoming, goal }) {
  const t = hoursOf(total)
  const a = hoursOf(absent)
  const up = hoursOf(upcoming)
  if (!t || a == null) {
    return { known: false, fxMax: null, fxRemaining: null, goalMax: null, goalRemaining: null,
      unreachable: false, canMissWithoutFx: null, canMissToKeepGoal: null }
  }
  const fxMax = maxFxAbsences(t)
  const fxRemaining = fxMax - a
  const goalValue = goal == null || !Number.isFinite(Number(goal)) ? null : Number(goal)
  const goalMax = goalValue == null ? null : maxGoalAbsences(t, goalValue)
  const goalRemaining = goalMax == null ? null : goalMax - a
  const unreachable = goalRemaining != null && goalRemaining < 0
  const canMissWithoutFx = up == null ? null : Math.max(0, Math.min(fxRemaining, up))
  let canMissToKeepGoal = null
  if (up != null && goalRemaining != null) {
    canMissToKeepGoal = unreachable ? 0 : Math.max(0, Math.min(goalRemaining, fxRemaining, up))
  }
  return { known: true, fxMax, fxRemaining, goalMax, goalRemaining, unreachable, canMissWithoutFx, canMissToKeepGoal }
}

/** What-if for skipping some of the upcoming hours. Only confirmed absences plus the simulated skips are counted. */
export function simulate({ total, absent, upcoming, goal, skip }) {
  const t = hoursOf(total)
  const a = hoursOf(absent)
  const up = hoursOf(upcoming)
  const k = Math.max(0, Math.min(Number(skip) || 0, up ?? 0))
  if (!t || a == null) return null
  const absencesAfter = a + k
  const fxMax = maxFxAbsences(t)
  const plan = allowances({ total: t, absent: a, upcoming: up, goal })
  const after = round1(((t - absencesAfter) / t) * 100)
  let goalStatus = null
  if (goal != null) {
    if (plan.unreachable) goalStatus = 'Goal unreachable'
    else goalStatus = after >= Number(goal) ? 'Goal maintained' : 'Below your goal'
  }
  return {
    skip: k,
    attendanceAfter: after,
    absencesAfter,
    fxStatus: absencesAfter > fxMax ? 'FX limit reached' : 'Within FX limit',
    goalStatus,
  }
}

/** One status line per course, from real values only. */
export function courseStatus({ total, absent, upcoming, goal, plan = allowances({ total, absent, upcoming, goal }) }) {
  if (!plan.known) return { label: 'Data unavailable', tone: 'neutral', priority: 5 }
  if (absent > plan.fxMax) return { label: 'FX limit reached', tone: 'danger', priority: 0 }
  if (plan.unreachable) return { label: 'Goal unreachable', tone: 'danger', priority: 1 }
  if (hoursOf(upcoming) == null) return { label: 'Schedule unavailable', tone: 'neutral', priority: 4 }
  if (hoursOf(upcoming) === 0) return { label: 'No sessions left', tone: 'neutral', priority: 4 }
  if (goal != null && plan.canMissToKeepGoal === 0) return { label: 'No room to miss', tone: 'warning', priority: 2 }
  if (plan.canMissWithoutFx === 0) return { label: 'At FX limit', tone: 'warning', priority: 2 }
  return { label: goal != null ? 'Goal maintained' : 'Within FX limit', tone: 'success', priority: 3 }
}

/** Session counts that never overlap: present, confirmed absent, excused, past unmarked, upcoming. */
export function attendanceBreakdown({ total, present, absent, permitted, pending, upcoming }) {
  const parts = [
    { key: 'present', label: 'Present', value: hoursOf(present) },
    { key: 'absent', label: 'Absent', value: hoursOf(absent) },
    { key: 'excused', label: 'Excused', value: hoursOf(permitted) },
    { key: 'unmarked', label: 'Unmarked', value: hoursOf(pending) },
    { key: 'upcoming', label: 'Upcoming', value: hoursOf(upcoming) },
  ].map(p => ({ ...p, value: p.value ?? 0 }))
  const sum = parts.reduce((s, p) => s + p.value, 0)
  const t = hoursOf(total)
  const notReported = t != null && t > sum ? t - sum : 0
  return { parts, notReported, total: t }
}

/** Overall figures across courses, using hours (never an average of percentages). */
export function overallFigures(courses) {
  const known = courses.filter(c => hoursOf(c.total) && hoursOf(c.absent) != null)
  const total = known.reduce((s, c) => s + c.total, 0)
  const absent = known.reduce((s, c) => s + c.absent, 0)
  return {
    attendance: total ? round1(((total - absent) / total) * 100) : null,
    absent: known.length ? absent : null,
    courses: known.length,
  }
}
