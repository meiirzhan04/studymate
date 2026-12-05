/* ─── GPA & credits, matching the official SDU transcript ─────────────
 * SDU transcripts list both local credits and ECTS. The published GPA/SPA
 * numbers are ECTS-weighted, and every "ECTS" label in the app means ECTS,
 * so ECTS wins and local credits are only a fallback when ECTS is missing.
 */

// `??` keeps a real 0 ECTS (e.g. Community engagement) instead of falling back
export const ectsOf = c => Number(c?.ects ?? c?.credits ?? 0) || 0

// The SDU scale, as in backend/app/academics.py: used when a row has an official letter but no grade point
const LETTER_POINTS = { A: 4.0, 'A-': 3.67, 'B+': 3.33, B: 3.0, 'B-': 2.67, 'C+': 2.33, C: 2.0, 'C-': 1.67, 'D+': 1.33, D: 1.0, F: 0 }

// Grade point of a transcript row, or null when it has none (pass/fail and in-progress rows have none)
export function gradePointOf(course) {
  const raw = course?.grade_point
  if (raw !== null && raw !== undefined && raw !== '' && Number.isFinite(Number(raw))) return Number(raw)
  return LETTER_POINTS[String(course?.letter_grade ?? '').trim().toUpperCase()] ?? null
}

export function calcGPA(transcript) {
  if (!transcript || !transcript.length) return null
  const graded = transcript.filter(c => gradePointOf(c) !== null && ectsOf(c) > 0)
  if (!graded.length) return null
  const totalEcts = graded.reduce((sum, c) => sum + ectsOf(c), 0)
  const totalPoints = graded.reduce((sum, c) => sum + gradePointOf(c) * ectsOf(c), 0)
  return totalEcts > 0 ? totalPoints / totalEcts : null
}

export function calcCompletedCredits(transcript) {
  if (!transcript || !transcript.length) return 0
  return transcript.filter(c => c.passed === true).reduce((sum, c) => sum + ectsOf(c), 0)
}
