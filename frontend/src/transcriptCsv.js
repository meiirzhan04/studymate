/* ─── Student-friendly transcript CSV ───────────────────────────────────
 * One semester by default (or every semester), most important columns first, an academic
 * summary and a short grade guide. Plain RFC 4180 CSV with a UTF-8 BOM, so Excel, Apple
 * Numbers and Google Sheets open it with the right characters.
 */
import { calcGPA, ectsOf, gradePointOf } from './gpa.js'
import { isFailed, isInProgress } from './utils/academics.js'
import { csvCell } from './study.js'

const UTF8_BOM = '﻿'
const EMPTY = '—'          // shown for a missing value, never 0

export const TRANSCRIPT_CSV_COLUMNS = ['Subject', 'Score (%)', 'Grade', 'Status', 'Credits (ECTS)', 'Course Code', 'Grade Point']

// Official SDU scale (backend/app/academics.py). En dashes keep spreadsheets from reading ranges as dates.
export const GRADE_GUIDE = [
  ['A', '95–100', '4.00'], ['A-', '90–94', '3.67'], ['B+', '85–89', '3.33'], ['B', '80–84', '3.00'],
  ['B-', '75–79', '2.67'], ['C+', '70–74', '2.33'], ['C', '65–69', '2.00'], ['C-', '60–64', '1.67'],
  ['D+', '55–59', '1.33'], ['D', '50–54', '1.00'], ['F', '0–49', '0.00 (Failed)'],
  ['IP', 'In Progress', 'Final grade not posted yet; not counted in GPA'],
]

const toNumber = v => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)

/** Score with one decimal ("88.0"), or the empty mark when there is no score yet. */
export function formatScoreCell(course) {
  if (isInProgress(course)) return EMPTY
  const n = toNumber(course.grade_percent ?? course.grade)
  return n === null ? EMPTY : n.toFixed(1)
}

export function formatGradePoint(course) {
  if (isInProgress(course)) return EMPTY
  const gp = gradePointOf(course)
  return gp === null ? EMPTY : gp.toFixed(2)
}

export function formatCredits(value) {
  const n = Number(value) || 0
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

/** Passed / Failed / In Progress — "Unpassed" is never used. */
export function statusOf(course) {
  if (isInProgress(course)) return 'In Progress'
  if (course.passed === true) return 'Passed'
  if (isFailed(course)) return 'Failed'
  return EMPTY
}

export function gradeLetter(course) {
  if (isInProgress(course)) return 'IP'
  const letter = String(course.letter_grade ?? '').trim()
  return letter || EMPTY
}

/** The semester shown by default: the latest one in the transcript. */
export function latestSemesterKey(transcript = []) {
  const sems = transcript.map(c => Number(c.semester)).filter(n => Number.isFinite(n) && n > 0)
  return sems.length ? String(Math.max(...sems)) : 'all'
}

function academicYearOf(courses) {
  const years = [...new Set(courses.map(c => c.academic_year).filter(Boolean))]
  return years.length === 1 ? years[0] : null
}

export function transcriptSummary(courses) {
  const passed = courses.filter(c => statusOf(c) === 'Passed')
  const gpa = calcGPA(courses)
  return {
    total: courses.length,
    passed: passed.length,
    failed: courses.filter(c => statusOf(c) === 'Failed').length,
    inProgress: courses.filter(isInProgress).length,
    totalCredits: courses.reduce((s, c) => s + ectsOf(c), 0),
    earnedCredits: passed.reduce((s, c) => s + ectsOf(c), 0),
    gpa: gpa === null ? null : Math.round(gpa * 100) / 100,
  }
}

/** "StudyMate_Transcript_Semester_5_2025-2026.csv" or "StudyMate_Transcript_All_Semesters.csv". */
export function transcriptFilename(transcript, semester = latestSemesterKey(transcript)) {
  if (semester === 'all') return 'StudyMate_Transcript_All_Semesters.csv'
  const year = academicYearOf(transcript.filter(c => String(c.semester) === String(semester)))
  return `StudyMate_Transcript_Semester_${semester}${year ? `_${year}` : ''}.csv`
}

/**
 * CSV text for one semester (default: the latest) or 'all'.
 * Layout: title lines · course table · summary · grade guide, separated by blank rows.
 */
export function transcriptToCsv(transcript = [], { semester = latestSemesterKey(transcript), student = null, exportedOn = new Date() } = {}) {
  const all = semester === 'all'
  const courses = all ? transcript : transcript.filter(c => String(c.semester) === String(semester))
  const year = academicYearOf(courses)
  const width = TRANSCRIPT_CSV_COLUMNS.length + (all ? 1 : 0)
  const pad = row => [...row, ...Array(Math.max(0, width - row.length)).fill('')]
  const date = `${exportedOn.getFullYear()}-${String(exportedOn.getMonth() + 1).padStart(2, '0')}-${String(exportedOn.getDate()).padStart(2, '0')}`

  const rows = []
  rows.push([all ? 'StudyMate Transcript — All Semesters' : `StudyMate Transcript — Semester ${semester}${year ? ` (${year})` : ''}`])
  if (student?.name || student?.id) rows.push(['Student', [student.name, student.id && `ID ${student.id}`].filter(Boolean).join(', ')])
  rows.push(['Exported on', date])
  rows.push([])

  rows.push(all ? [...TRANSCRIPT_CSV_COLUMNS, 'Semester'] : TRANSCRIPT_CSV_COLUMNS)
  const ordered = all ? [...courses].sort((a, b) => (Number(a.semester) || 99) - (Number(b.semester) || 99)) : courses
  for (const c of ordered) {
    const row = [
      c.course_name || c.course_title || c.course_code || EMPTY,
      formatScoreCell(c),
      gradeLetter(c),
      statusOf(c),
      formatCredits(ectsOf(c)),
      c.course_code || EMPTY,
      formatGradePoint(c),
    ]
    rows.push(all ? [...row, c.semester ?? EMPTY] : row)
  }
  rows.push([])

  const s = transcriptSummary(courses)
  rows.push(['Academic summary'])
  rows.push(['Total courses', String(s.total)])
  rows.push(['Passed courses', String(s.passed)])
  rows.push(['Failed courses', String(s.failed)])
  rows.push(['Courses in progress', String(s.inProgress)])
  rows.push(['Total credits (ECTS)', formatCredits(s.totalCredits)])
  rows.push(['Earned credits (ECTS)', formatCredits(s.earnedCredits)])
  rows.push([all ? 'Cumulative GPA' : 'Semester GPA', s.gpa === null ? EMPTY : s.gpa.toFixed(2)])
  if (s.inProgress > 0) rows.push(['', 'GPA counts graded courses only; courses in progress are not included yet.'])
  rows.push([])

  rows.push(['Grade guide'])
  rows.push(['Grade', 'Score (%)', 'Grade Point'])
  for (const g of GRADE_GUIDE) rows.push(g)
  rows.push(['', 'GPA = credit-weighted average of grade points (ECTS), on a 4.00 scale.'])

  return UTF8_BOM + rows.map(r => pad(r).map(csvCell).join(',')).join('\r\n') + '\r\n'
}
