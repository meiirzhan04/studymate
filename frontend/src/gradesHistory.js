/* GPA history and graduation progress, computed from the synced SDU transcript only.
 * Pure functions, so the rules are covered by node --test (gradesHistory.test.js). */

import { calcGPA, ectsOf, gradePointOf } from './gpa.js'
import { DEGREE_CREDITS, isInProgress } from './utils/academics.js'

export const isGpaBearing = c => gradePointOf(c) !== null && ectsOf(c) > 0

export function gpaOf(courses) {
  const graded = (courses || []).filter(isGpaBearing)
  const credits = graded.reduce((sum, c) => sum + ectsOf(c), 0)
  if (!credits) return null
  return graded.reduce((sum, c) => sum + gradePointOf(c) * ectsOf(c), 0) / credits
}

const round2 = value => (value == null ? null : Math.round(value * 100) / 100)

/** One point per semester number from the first to the last, in order. A semester without GPA-bearing
 *  grades keeps its position with gpa null, so the chart shows a gap instead of skipping it. */
export function semesterSeries(transcript = []) {
  const bySemester = new Map()
  for (const c of transcript) {
    const n = Number(c?.semester)
    if (!Number.isInteger(n) || n < 1) continue
    if (!bySemester.has(n)) bySemester.set(n, [])
    bySemester.get(n).push(c)
  }
  if (!bySemester.size) return []
  const first = Math.min(...bySemester.keys())
  const last = Math.max(...bySemester.keys())
  const series = []
  for (let n = first; n <= last; n += 1) {
    const courses = bySemester.get(n) || []
    const gpa = gpaOf(courses)
    const inProgress = courses.some(isInProgress)
    series.push({
      semester: n,
      name: `Semester ${n}`,
      gpa: round2(gpa),
      // 'graded' has a GPA point; otherwise the chart labels the semester instead of leaving a silent gap
      status: gpa != null ? 'graded' : inProgress ? 'in_progress' : courses.length ? 'no_gpa' : 'no_courses',
      gpaCredits: courses.filter(isGpaBearing).reduce((sum, c) => sum + ectsOf(c), 0),
      courses: courses.length,
      inProgress,
      academicYear: courses.find(c => c.academic_year)?.academic_year ?? null,
    })
  }
  return series
}

/** Academic years from the SDU term headers. Without a header the year is derived from the semester number
 *  (two semesters per year). A year that still has courses in progress is provisional. */
export function yearSeries(transcript = []) {
  const groups = new Map()
  for (const c of transcript) {
    const sem = Number(c?.semester)
    if (!Number.isInteger(sem) || sem < 1) continue
    const key = c.academic_year || `Year ${Math.ceil(sem / 2)}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(c)
  }
  return [...groups.entries()]
    .map(([key, courses]) => ({
      key,
      name: key.startsWith('Year ') ? key : `${key}`,
      gpa: round2(gpaOf(courses)),
      provisional: courses.some(isInProgress),
      courses: courses.length,
    }))
    .filter(y => y.gpa != null)
}

/** Graduation progress. Each course code counts once: a passed record wins over a failed or repeated one.
 *  In-progress courses are projected, never counted as completed. */
export function graduationProgress(transcript = [], required = DEGREE_CREDITS) {
  const byCode = new Map()
  for (const c of transcript) {
    const code = String(c?.course_code || '').trim().toUpperCase().replace(/\s+/g, '')
    const key = code || `row-${byCode.size}`
    const prev = byCode.get(key)
    if (!prev || (c.passed === true && prev.passed !== true)) byCode.set(key, c)
  }
  const rows = [...byCode.values()]
  const completed = rows.filter(c => c.passed === true).reduce((sum, c) => sum + ectsOf(c), 0)
  const inProgress = rows.filter(c => c.passed !== true && isInProgress(c)).reduce((sum, c) => sum + ectsOf(c), 0)
  const projected = completed + inProgress
  const pct = value => Math.min(100, Math.round((value / required) * 1000) / 10)
  return {
    required,
    completed,
    inProgress,
    remaining: Math.max(0, required - completed),
    progressPct: pct(completed),
    projectedCompleted: projected,
    projectedPct: pct(projected),
    projectedRemaining: Math.max(0, required - projected),
    hasRecords: rows.length > 0,
  }
}

export { calcGPA, gradePointOf }
