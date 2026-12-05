import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gradePointOf, gpaOf, graduationProgress, semesterSeries, yearSeries } from './gradesHistory.js'

const c = (semester, code, ects, letter, point, extra = {}) => ({
  semester, course_code: code, course_name: code, ects, letter_grade: letter, grade_point: point,
  passed: letter !== 'IP' && letter !== 'F', academic_year: extra.year ?? null, ...extra,
})

test('semester 3 is kept in order, even when it has no GPA-bearing grades (a gap, not a skip)', () => {
  const t = [c(1, 'A1', 6, 'A', 4), c(2, 'B1', 6, 'B', 3), c(4, 'C1', 6, 'B+', 3.33), c(5, 'D1', 5, 'A-', 3.67), c(3, 'E1', 6, 'IP', null)]
  const series = semesterSeries(t)
  assert.deepEqual(series.map(s => s.semester), [1, 2, 3, 4, 5])
  assert.equal(series[2].gpa, null)                 // Semester 3: only an in-progress course, no value invented
  assert.equal(series[2].inProgress, true)
  assert.equal(series[3].gpa, 3.33)
})

test('a semester with a letter but no grade point still gets its GPA from the SDU letter', () => {
  const t = [c(3, 'F1', 6, 'B+', null), c(3, 'F2', 6, 'A', null)]
  assert.equal(gradePointOf(t[0]), 3.33)
  assert.equal(semesterSeries(t)[0].gpa, 3.67)     // (3.33*6 + 4*6) / 12
})

test('semester GPA uses ECTS weights, not a plain average', () => {
  assert.equal(gpaOf([c(1, 'X', 6, 'A', 4), c(1, 'Y', 2, 'C', 2)]), (4 * 6 + 2 * 2) / 8)
})

test('missing semester numbers stay as gaps; no semester is invented below the first one', () => {
  assert.deepEqual(semesterSeries([c(2, 'A', 6, 'A', 4), c(4, 'B', 6, 'A', 4)]).map(s => [s.semester, s.gpa]), [[2, 4], [3, null], [4, 4]])
  assert.deepEqual(semesterSeries([]), [])
})

test('years come from SDU academic-year headers; an unfinished year is provisional', () => {
  const t = [
    c(1, 'A', 6, 'A', 4, { year: '2023-2024' }), c(2, 'B', 6, 'C', 2, { year: '2023-2024' }),
    c(3, 'D', 6, 'A', 4, { year: '2024-2025' }), c(3, 'E', 6, 'IP', null, { year: '2024-2025' }),
  ]
  const years = yearSeries(t)
  assert.equal(years[0].key, '2023-2024')
  assert.equal(years[0].gpa, 3)                    // weighted: (24 + 12) / 12 = 3, not (4+2)/2
  assert.equal(years[0].provisional, false)
  assert.equal(years[1].gpa, 4)
  assert.equal(years[1].provisional, true)
})

test('years without headers fall back to two semesters per year', () => {
  const years = yearSeries([c(1, 'A', 6, 'A', 4), c(2, 'B', 6, 'A', 4), c(3, 'C', 6, 'B', 3)])
  assert.deepEqual(years.map(y => y.key), ['Year 1', 'Year 2'])
})

test('graduation progress: completed, in progress and remaining, with repeated courses counted once', () => {
  const t = [
    c(1, 'CSS 105', 6, 'A', 4), c(1, 'CSS 105', 6, 'F', 0),       // retake: the passed record counts once
    c(2, 'MAT 101', 5, 'B', 3), c(3, 'INF 231', 6, 'IP', null),
  ]
  const g = graduationProgress(t, 240)
  assert.equal(g.completed, 11)
  assert.equal(g.inProgress, 6)
  assert.equal(g.remaining, 229)
  assert.equal(g.projectedCompleted, 17)
  assert.equal(g.projectedRemaining, 223)
  assert.equal(g.progressPct, 4.6)
  assert.equal(g.hasRecords, true)
})

test('graduation progress with no transcript is empty, not zero-filled', () => {
  const g = graduationProgress([])
  assert.equal(g.hasRecords, false)
  assert.equal(g.completed, 0)
})

test('each semester says why it has no GPA point: in progress, no GPA grades, or no courses', () => {
  const t = [
    c(1, 'A', 6, 'A', 4),
    { semester: 2, course_code: 'P', course_name: 'Pass only', ects: 6, letter_grade: 'P', grade_point: null, passed: true },
    c(3, 'IP', 6, 'IP', null),
    c(5, 'B', 6, 'B', 3),
  ]
  const series = semesterSeries(t)
  assert.deepEqual(series.map(s => s.status), ['graded', 'no_gpa', 'in_progress', 'no_courses', 'graded'])
  assert.deepEqual(series.map(s => s.semester), [1, 2, 3, 4, 5])
  assert.equal(series[1].gpa, null)
})
