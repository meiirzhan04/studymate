import test from 'node:test'
import assert from 'node:assert/strict'
import {
  TRANSCRIPT_CSV_COLUMNS, transcriptToCsv, transcriptFilename, transcriptSummary, statusOf,
  formatScoreCell, latestSemesterKey,
} from './transcriptCsv.js'

const T = [
  { semester: 4, academic_year: '2025-2026', course_code: 'CSS 301', course_name: 'Operating Systems', ects: 6, grade_percent: 46, letter_grade: 'F', grade_point: 0, passed: false },
  { semester: 5, academic_year: '2025-2026', course_code: 'INF 381', course_name: 'Project Management', ects: 6, grade_percent: 88, letter_grade: 'B+', grade_point: 3.33, passed: true },
  { semester: 5, academic_year: '2025-2026', course_code: 'INF 352', course_name: 'Information Security', ects: 6, grade_percent: 81.5, letter_grade: 'B', grade_point: 3.0, passed: true },
  { semester: 5, academic_year: '2025-2026', course_code: 'INF 340', course_name: 'Data Analytics', ects: 5, grade_percent: 48, letter_grade: 'F', grade_point: 0, passed: false },
  { semester: 5, academic_year: '2025-2026', course_code: 'CSS 342', course_name: 'Mobile Application Development', ects: 6, grade_percent: 92, letter_grade: 'A-', grade_point: 3.67, passed: true },
  { semester: 5, academic_year: '2025-2026', course_code: 'INF 395', course_name: 'Enterprise Architecture', ects: 5, grade_percent: null, letter_grade: 'IP', grade_point: null, passed: false },
]
const lines = csv => csv.replace(/^﻿/, '').trimEnd().split('\r\n')
const DAY = new Date(2026, 11, 13)

test('exports the latest semester by default, with the important columns first', () => {
  const csv = transcriptToCsv(T, { exportedOn: DAY })
  assert.ok(csv.startsWith('﻿'))
  const l = lines(csv)
  assert.match(l[0], /^StudyMate Transcript — Semester 5 \(2025-2026\)/)
  assert.equal(l[3], TRANSCRIPT_CSV_COLUMNS.join(','))
  assert.deepEqual(TRANSCRIPT_CSV_COLUMNS.slice(0, 5), ['Subject', 'Score (%)', 'Grade', 'Status', 'Credits (ECTS)'])
  assert.ok(!csv.includes('Operating Systems'))           // semester 4 is not in the default export
  assert.equal(l[4], 'Project Management,88.0,B+,Passed,6,INF 381,3.33')
})

test('failed and in-progress courses are named clearly and never shown as zero', () => {
  const csv = transcriptToCsv(T, { exportedOn: DAY })
  assert.ok(!csv.includes('Unpassed'))
  assert.ok(csv.includes('Data Analytics,48.0,F,Failed,5,INF 340,0.00'))
  assert.ok(csv.includes('Enterprise Architecture,—,IP,In Progress,5,INF 395,—'))
  assert.equal(statusOf({ letter_grade: 'IP', passed: false }), 'In Progress')
  assert.equal(formatScoreCell({ grade_percent: null, letter_grade: 'B' }), '—')
})

test('summary counts courses, credits and the ECTS-weighted semester GPA', () => {
  const s = transcriptSummary(T.filter(c => c.semester === 5))
  assert.deepEqual(s, { total: 5, passed: 3, failed: 1, inProgress: 1, totalCredits: 28, earnedCredits: 18, gpa: 2.61 })
  const csv = transcriptToCsv(T, { exportedOn: DAY })
  for (const row of ['Total courses,5', 'Passed courses,3', 'Failed courses,1', 'Courses in progress,1',
    'Total credits (ECTS),28', 'Earned credits (ECTS),18', 'Semester GPA,2.61', 'Grade guide', 'IP,In Progress']) {
    assert.ok(csv.includes(row), row)
  }
})

test('every row has the same number of cells, so spreadsheets keep a clean grid', () => {
  const l = lines(transcriptToCsv(T, { student: { name: 'Dana Serikova', id: '260000417' }, exportedOn: DAY }))
  const cellCount = row => { let n = 1, q = false; for (const ch of row) { if (ch === '"') q = !q; else if (ch === ',' && !q) n++ } return n }
  const counts = new Set(l.map(cellCount))
  assert.equal(counts.size, 1)
  assert.ok(l[1].startsWith('Student,"Dana Serikova, ID 260000417"'))
})

test('all semesters adds a Semester column and a cumulative GPA', () => {
  const csv = transcriptToCsv(T, { semester: 'all', exportedOn: DAY })
  assert.ok(csv.includes([...TRANSCRIPT_CSV_COLUMNS, 'Semester'].join(',')))
  assert.ok(csv.includes('Operating Systems,46.0,F,Failed,6,CSS 301,0.00,4'))
  assert.ok(csv.includes('Cumulative GPA,'))
})

test('filenames name the semester', () => {
  assert.equal(latestSemesterKey(T), '5')
  assert.equal(transcriptFilename(T), 'StudyMate_Transcript_Semester_5_2025-2026.csv')
  assert.equal(transcriptFilename(T, '4'), 'StudyMate_Transcript_Semester_4_2025-2026.csv')
  assert.equal(transcriptFilename(T, 'all'), 'StudyMate_Transcript_All_Semesters.csv')
})
