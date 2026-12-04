import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
<<<<<<< ours
  RISK_TABS, agoLabel, attendanceFactors, attendanceRisk, attendanceStatus, attendanceTrend,
=======
  RISK_TABS, agoLabel, absenceCourseOptions, absenceTrend, attendanceFactors, attendanceRisk, attendanceStatus,
>>>>>>> theirs
  confirmedAbsencePct, deadlineFactors, deadlinePriority, freshnessLines, gradeFactors, gradeRisk,
  gradeStatus, latestTimestamp, nearestDeadlines, remainingLabel,
} from './academicRisk.js'

const NOW = Date.parse('2026-12-07T09:00:00Z')

/* ─── Tabs ───────────────────────────────────────────────────────── */

test('exactly three tabs, in the agreed order and names', () => {
  assert.deepEqual(RISK_TABS.map(t => t.label), ['Grade Risk', 'Attendance Risk', 'Deadline Risk'])
  assert.equal(new Set(RISK_TABS.map(t => t.id)).size, 3)
})

/* ─── Grade thresholds: 50 / 70 / 90 ────────────────────────────── */

test('grade thresholds at 50, 70 and 90 map to the agreed priorities', () => {
  assert.equal(gradeStatus(49.9, null).label, 'High priority')
  assert.equal(gradeStatus(50, null, { scholarshipRelevant: true }).label, 'Scholarship at risk')
  assert.equal(gradeStatus(69.9, null, { scholarshipRelevant: true }).label, 'Scholarship at risk')
  assert.equal(gradeStatus(70, null, { scholarshipRelevant: true }).label, 'Below increased target')
  assert.equal(gradeStatus(89.9, null, { scholarshipRelevant: true }).label, 'Below increased target')
  assert.equal(gradeStatus(90, null, { scholarshipRelevant: true }).label, 'On track')
})

test('scholarship statuses only apply when the student has a goal', () => {
  assert.equal(gradeStatus(60, null, { scholarshipRelevant: false }).label, 'Needs improvement')
  assert.equal(gradeStatus(80, null, { scholarshipRelevant: false }).label, 'Needs improvement')
  assert.equal(gradeStatus(95, null).label, 'On track')
})

test('a course below its personal target is flagged, but a pass is never called scholarship-safe', () => {
  assert.equal(gradeStatus(72, 80, { scholarshipRelevant: true }).label, 'Below target')
  assert.equal(gradeStatus(92, 85).label, 'On track')
})

/* ─── Grade selection and missing data ──────────────────────────── */

test('courses below the applicable threshold are shown lowest first', () => {
  const model = gradeRisk([
    { course: 'Databases', code: 'INF 451', score: 66, target: null },
    { course: 'Algorithms', code: 'INF 345', score: 42, target: null },
    { course: 'Statistics', code: 'MAT 201', score: 95, target: null },
  ], { scholarshipRelevant: true })
  assert.equal(model.mode, 'attention')
  assert.deepEqual(model.cards.map(c => c.code), ['INF 345', 'INF 451'])
})

test('with nothing below the threshold, at most the two lowest courses still needing improvement appear', () => {
  const model = gradeRisk([
    { course: 'A', code: 'A1', score: 91 },
    { course: 'B', code: 'B1', score: 75 },
    { course: 'C', code: 'C1', score: 82 },
    { course: 'D', code: 'D1', score: 88 },
  ], { scholarshipRelevant: false })
  assert.equal(model.mode, 'improve')
  assert.deepEqual(model.cards.map(c => c.code), ['B1', 'C1'])
})

test('a missing current grade stays missing: never shown as 0% or 75%', () => {
  const model = gradeRisk([{ course: 'Ghost', code: 'X 1', score: null }, { course: 'Real', code: 'R 1', score: 45 }])
  assert.equal(model.awaiting, 1)
  assert.ok(model.cards.every(c => c.score !== 0 && c.score !== 75))
  const onlyMissing = gradeRisk([{ course: 'Ghost', code: 'X 1', score: null }])
  assert.equal(onlyMissing.cards.length, 0)
  assert.equal(onlyMissing.awaiting, 1)
})

test('completed or previous-term courses never appear in grade risk', () => {
  const model = gradeRisk([
    { course: 'Old course', code: 'OLD 1', score: 30, completed: true },
    { course: 'Finished', code: 'FIN 1', score: 40, status: 'completed' },
    { course: 'Current', code: 'CUR 1', score: 95 },
  ])
  assert.equal(model.total, 1)
  assert.equal(model.mode, 'clear')
  assert.ok(model.cards.every(c => c.code !== 'OLD 1' && c.code !== 'FIN 1'))
})

test('nothing below the thresholds and every grade at 90 or above gives a clear result', () => {
  assert.equal(gradeRisk([{ course: 'A', code: 'A1', score: 93 }]).mode, 'clear')
})

test('grade factors cite only real counts', () => {
  const model = gradeRisk([
    { course: 'A', code: 'A1', score: 40 },
    { course: 'B', code: 'B1', score: 95, target: 90 },
    { course: 'C', code: 'C1', score: null },
  ], { scholarshipRelevant: true })
  const { attention, safe } = gradeFactors(model)
  assert.ok(attention.some(f => f.text === '1 course below the 50% passing grade'))
<<<<<<< ours
  assert.ok(attention.some(f => f.text === '1 course awaiting current grades'))
=======
  // A missing grade is not a risk: it is not listed under Needs attention and is not counted there
  assert.ok(!attention.some(f => /awaiting/.test(f.text)))
  assert.equal(model.affected, 1)
  assert.equal(model.awaiting, 1)
>>>>>>> theirs
  assert.ok(safe.some(f => f.text === '1 course at 90% or above'))
  assert.ok(safe.some(f => f.text === '1 course meeting your target grade'))
})

/* ─── Attendance: 23% and 30% ───────────────────────────────────── */

test('confirmed absence uses the course’s own contact hours, not a shared total', () => {
  assert.equal(confirmedAbsencePct(12, 40), 30)
  assert.equal(confirmedAbsencePct(12, 60), 20)
  assert.equal(confirmedAbsencePct(5, 0), null)
  assert.equal(confirmedAbsencePct(null, 40), null)
})

test('attendance status: 30% is FX, above 23% is high priority, within 23% is watch', () => {
  assert.equal(attendanceStatus(30).label, 'FX limit reached')
  assert.equal(attendanceStatus(29.9).label, 'High priority')
  assert.equal(attendanceStatus(23.1).label, 'High priority')
  assert.equal(attendanceStatus(23).label, 'Watch')
})

test('every course above 23% is shown, highest first', () => {
  const model = attendanceRisk([
    { lesson: 'INF 376', course_code: 'INF 376', hours: 40, absent: 10 },   // 25%
    { lesson: 'INF 345', course_code: 'INF 345', hours: 40, absent: 13 },   // 32.5%
    { lesson: 'MAT 201', course_code: 'MAT 201', hours: 40, absent: 2 },    // 5%
  ])
  assert.equal(model.mode, 'attention')
  assert.deepEqual(model.cards.map(c => c.code), ['INF 345', 'INF 376'])
})

test('when nothing exceeds 23%, only the two highest positive absence rates are shown as watch', () => {
  const model = attendanceRisk([
    { lesson: 'A', course_code: 'A1', hours: 40, absent: 4 },    // 10%
    { lesson: 'B', course_code: 'B1', hours: 40, absent: 8 },    // 20%
    { lesson: 'C', course_code: 'C1', hours: 40, absent: 6 },    // 15%
    { lesson: 'D', course_code: 'D1', hours: 40, absent: 0 },    // 0%, never shown
  ])
  assert.equal(model.mode, 'watch')
  assert.deepEqual(model.cards.map(c => c.code), ['B1', 'C1'])
  assert.ok(model.cards.every(c => c.status.label === 'Watch'))
})

test('no confirmed absences gives a clear result, not a warning', () => {
  const model = attendanceRisk([{ lesson: 'A', course_code: 'A1', hours: 40, absent: 0 }])
  assert.equal(model.mode, 'clear')
  assert.equal(model.cards.length, 0)
  assert.equal(attendanceFactors(model).safe[0].text, 'No confirmed FX violations')
})

test('attendance courses are independent: each uses its own hours', () => {
  const model = attendanceRisk([
    { lesson: 'Long course', course_code: 'L1', hours: 90, absent: 20 },   // 22.2%
    { lesson: 'Short course', course_code: 'S1', hours: 20, absent: 6 },   // 30%
  ])
  assert.equal(model.cards[0].code, 'S1')
  assert.equal(model.cards[0].status.label, 'FX limit reached')
})

test('unknown hours or absences are left out rather than counted as zero', () => {
  const model = attendanceRisk([{ lesson: 'Gap', course_code: 'G1', hours: null, absent: 4 }])
  assert.equal(model.total, 0)
  assert.equal(model.mode, 'clear')
})

test('unmarked hours are not counted as confirmed absence', () => {
  // `absent` is confirmed-only; pending hours are a separate field and never enter the rate
  const [card] = attendanceRisk([{ lesson: 'P', course_code: 'P1', hours: 40, absent: 4, pending: 10 }]).cards
  assert.equal(card.pct, 10)
})

test('attendance factors are factual and cite the 23% level', () => {
  const model = attendanceRisk([{ lesson: 'X', course_code: 'X1', hours: 40, absent: 10 }])   // 25%: high priority
  const { attention } = attendanceFactors(model)
  assert.ok(attention.some(f => f.text === '1 course above the 23% warning level'))
  const fxModel = attendanceRisk([{ lesson: 'Y', course_code: 'Y1', hours: 10, absent: 3 }])  // 30%: FX
  assert.ok(attendanceFactors(fxModel).attention.some(f => f.text === '1 course reached the 30% FX limit'))
})

/* ─── Attendance trend ──────────────────────────────────────────── */

// Today is Monday 2026-12-07. Completed weeks: 16–22 Nov, 23–29 Nov, 30 Nov–6 Dec.
const TODAY = new Date('2026-12-07T09:00:00Z')

function sessions(week, marks) {
  return marks.map(([offset, status]) => {
    const d = new Date(`${week}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + offset)
    return { date: d.toISOString().slice(0, 10), status }
  })
}

<<<<<<< ours
test('trend is hidden when there are not enough dated marks in every completed week', () => {
  const rows = [{ sessions: sessions('2026-11-16', [[0, 'present'], [1, 'absent']]) }]
  assert.equal(attendanceTrend(rows, TODAY), null)
})

test('trend reads increasing, improving or stable from real weekly absence rates', () => {
=======
test('absence trend is hidden when fewer than two weeks have enough real marks', () => {
  const rows = [{ sessions: sessions('2026-11-16', [[0, 'present'], [1, 'absent']]) }]
  assert.equal(absenceTrend(rows, { period: '3w', today: TODAY }), null)
})

test('weekly rate is absent / evaluated sessions, with increasing, improving and stable trends', () => {
>>>>>>> theirs
  const rows = [{
    sessions: [
      ...sessions('2026-11-16', [[0, 'present'], [1, 'present'], [2, 'present'], [3, 'present']]),   // 0%
      ...sessions('2026-11-23', [[0, 'present'], [1, 'absent'], [2, 'present'], [3, 'present']]),   // 25%
      ...sessions('2026-11-30', [[0, 'absent'], [1, 'absent'], [2, 'present'], [3, 'absent']]),     // 75%
    ],
  }]
<<<<<<< ours
  const result = attendanceTrend(rows, TODAY)
  assert.equal(result.trend, 'increasing')
  assert.deepEqual(result.weeks.map(w => w.pct), [0, 25, 75])
})

test('unmarked, upcoming and excused sessions do not count toward the trend', () => {
  const rows = [{
    sessions: [
      ...sessions('2026-11-16', [[0, 'present'], [1, 'present'], [2, 'pending'], [3, 'upcoming'], [4, 'permitted']]),
=======
  const result = absenceTrend(rows, { period: '3w', today: TODAY })
  assert.equal(result.trend, 'increasing')
  assert.deepEqual(result.weeks.map(w => w.pct), [0, 25, 75])
  assert.equal(result.change, 75)
  assert.equal(result.first.start, '2026-11-16')
  assert.equal(result.latest.start, '2026-11-30')
})

test('pending, upcoming and excused sessions follow the policy: excused counts as evaluated, not absent', () => {
  const rows = [{
    sessions: [
      ...sessions('2026-11-16', [[0, 'present'], [1, 'permitted'], [2, 'pending'], [3, 'upcoming'], [4, 'absent']]),
>>>>>>> theirs
      ...sessions('2026-11-23', [[0, 'present'], [1, 'present']]),
      ...sessions('2026-11-30', [[0, 'present'], [1, 'present']]),
    ],
  }]
<<<<<<< ours
  // Only 2 marked sessions each week; the pending/upcoming/excused ones are ignored
  const result = attendanceTrend(rows, TODAY)
  assert.ok(result)
  assert.deepEqual(result.weeks.map(w => w.marked), [2, 2, 2])
  assert.equal(result.trend, 'stable')
})

test('a week of comparable records that improves is labelled improving', () => {
  const rows = [{
    sessions: [
      ...sessions('2026-11-16', [[0, 'absent'], [1, 'absent'], [2, 'present'], [3, 'present']]),
      ...sessions('2026-11-23', [[0, 'absent'], [1, 'present'], [2, 'present'], [3, 'present']]),
      ...sessions('2026-11-30', [[0, 'present'], [1, 'present'], [2, 'present'], [3, 'present']]),
    ],
  }]
  assert.equal(attendanceTrend(rows, TODAY).trend, 'improving')
=======
  const result = absenceTrend(rows, { period: '3w', today: TODAY })
  assert.deepEqual(result.weeks.map(w => w.evaluated), [3, 2, 2])
  assert.deepEqual(result.weeks.map(w => w.absent), [1, 0, 0])
  assert.equal(result.weeks[0].pct, 33.3)
  assert.equal(result.trend, 'improving')
})

test('overall view adds hours across courses instead of averaging percentages', () => {
  const rows = [
    { course_code: 'A 1', sessions: [...sessions('2026-11-16', [[0, 'absent'], [1, 'absent'], [2, 'absent'], [3, 'absent']]),
      ...sessions('2026-11-23', [[0, 'present'], [1, 'present']]), ...sessions('2026-11-30', [[0, 'present'], [1, 'present']])] },
    { course_code: 'B 2', sessions: [...sessions('2026-11-16', [[0, 'present'], [1, 'present'], [2, 'present'], [3, 'present'], [4, 'present'], [5, 'present']]),
      ...sessions('2026-11-23', [[0, 'present'], [1, 'present']]), ...sessions('2026-11-30', [[0, 'present'], [1, 'present']])] },
  ]
  const overall = absenceTrend(rows, { period: '3w', today: TODAY })
  // Week 1: 4 absent of 10 evaluated = 40%. Averaging the course rates (100% and 0%) would give 50%.
  assert.equal(overall.weeks[0].pct, 40)
})

test('a missing week is a gap, never a zero', () => {
  const rows = [{
    sessions: [
      ...sessions('2026-11-16', [[0, 'present'], [1, 'absent']]),
      ...sessions('2026-11-30', [[0, 'present'], [1, 'present']]),
    ],
  }]
  const result = absenceTrend(rows, { period: '3w', today: TODAY })
  assert.equal(result.weeks[1].pct, null)
  assert.equal(result.weeks[1].evaluated, 0)
})

test('course selector filters to one course and lists only courses with evaluated sessions', () => {
  const rows = [
    { course_code: 'A 1', course_name: 'Algebra', sessions: [...sessions('2026-11-16', [[0, 'absent'], [1, 'absent']]), ...sessions('2026-11-23', [[0, 'present'], [1, 'present']]), ...sessions('2026-11-30', [[0, 'present'], [1, 'present']])] },
    { course_code: 'B 2', course_name: 'Biology', sessions: [] },
  ]
  assert.deepEqual(absenceCourseOptions(rows).map(o => o.id), ['A 1'])
  const one = absenceTrend(rows, { period: '3w', courseId: 'A 1', today: TODAY })
  assert.equal(one.weeks[0].pct, 100)
  assert.equal(one.trend, 'improving')
})

test('periods: 1 month uses four completed weeks; semester spans from the first mark to the last completed week', () => {
  const rows = [{
    sessions: [
      ...sessions('2026-10-26', [[0, 'present'], [1, 'present']]),
      ...sessions('2026-11-16', [[0, 'present'], [1, 'present']]),
      ...sessions('2026-11-30', [[0, 'present'], [1, 'present']]),
    ],
  }]
  assert.equal(absenceTrend(rows, { period: '1m', today: TODAY }).weeks.length, 4)
  const semester = absenceTrend(rows, { period: 'semester', today: TODAY })
  assert.equal(semester.weeks[0].start, '2026-10-26')
  assert.equal(semester.weeks.at(-1).start, '2026-11-30')
  assert.equal(semester.latestMark, '2026-12-01')
})

test('the current, unfinished week is never part of the trend', () => {
  const rows = [{
    sessions: [
      ...sessions('2026-11-16', [[0, 'present'], [1, 'present']]),
      ...sessions('2026-11-30', [[0, 'present'], [1, 'present']]),
      ...sessions('2026-12-07', [[0, 'absent'], [1, 'absent']]),
    ],
  }]
  const result = absenceTrend(rows, { period: '3w', today: TODAY })
  assert.equal(result.weeks.at(-1).start, '2026-11-30')
  assert.equal(result.weeks.some(w => w.start === '2026-12-07'), false)
>>>>>>> theirs
})

/* ─── Deadlines ─────────────────────────────────────────────────── */

const dl = (id, title, hours, extra = {}) => ({
  id, title, course: 'INF 451', due_at: new Date(NOW + hours * 3600000).toISOString(), submitted: null, ...extra,
})

test('only the nearest deadline and its same-time peers are shown, in chronological order', () => {
  const model = nearestDeadlines([dl('c', 'Later', 80), dl('a', 'Soon A', 5), dl('b', 'Soon B', 5)], NOW)
  assert.deepEqual(model.items.map(i => i.id), ['a', 'b'])
  assert.equal(model.later, 1)
})

test('submitted assignments are excluded from deadline risk', () => {
  const model = nearestDeadlines([dl('x', 'Done', 2, { submitted: true }), dl('y', 'Open', 6)], NOW)
  assert.deepEqual(model.items.map(i => i.id), ['y'])
})

test('unknown submission status is never classified as overdue or unfinished', () => {
  const [item] = nearestDeadlines([dl('u', 'Unknown', 3)], NOW).items
  assert.equal(item.state, 'unknown')
  const [notSubmitted] = nearestDeadlines([dl('n', 'Open', 3, { submitted: false })], NOW).items
  assert.equal(notSubmitted.state, 'not_submitted')
})

test('past-due assignments are not part of the upcoming list', () => {
  assert.equal(nearestDeadlines([dl('p', 'Past', -3)], NOW).items.length, 0)
})

test('remaining time and priority are concise and tied to the real time', () => {
  assert.equal(remainingLabel(new Date(NOW + 5 * 3600000).toISOString(), NOW), '5 h left')
  assert.equal(remainingLabel(new Date(NOW + 51 * 3600000).toISOString(), NOW), '2 d 3 h left')
  assert.equal(deadlinePriority(new Date(NOW + 5 * 3600000).toISOString(), NOW).label, 'High priority')
  assert.equal(deadlinePriority(new Date(NOW + 50 * 3600000).toISOString(), NOW).label, 'Due soon')
  assert.equal(deadlinePriority(new Date(NOW + 200 * 3600000).toISOString(), NOW).label, 'Upcoming')
})

test('deadline factors report factual counts', () => {
  const model = nearestDeadlines([dl('a', 'Soon', 5), dl('b', 'Soon', 5, { submitted: false })], NOW)
  const { attention, safe } = deadlineFactors(model, NOW)
  assert.ok(attention.some(f => f.text === '2 assignments due within 24 hours'))
  assert.equal(safe.length, 0)
  assert.equal(deadlineFactors(nearestDeadlines([dl('z', 'Far', 100)], NOW), NOW).safe[0].text, 'No assignments due within 24 hours')
})

/* ─── Freshness ─────────────────────────────────────────────────── */

test('freshness shows only real timestamps', () => {
  const lines = freshnessLines({ sduSyncedAt: new Date(NOW - 5 * 60000).toISOString(), attendanceUpdatedAt: null }, NOW)
  assert.deepEqual(lines, [{ label: 'Last SDU sync', value: '5 min ago' }])
  assert.deepEqual(freshnessLines({}, NOW), [])
  assert.equal(agoLabel('not a date', NOW), null)
  assert.equal(agoLabel(new Date(NOW - 3 * 86400000).toISOString(), NOW), '3 days ago')
})

test('attendance update time is the newest real row timestamp, never invented', () => {
  const newest = latestTimestamp(['2026-12-01T10:00:00Z', null, '2026-12-03T08:30:00Z', 'garbage'])
  assert.equal(newest, '2026-12-03T08:30:00Z')
  assert.equal(latestTimestamp([null, undefined]), null)
  const lines = freshnessLines({ attendanceUpdatedAt: newest }, Date.parse('2026-12-03T09:00:00Z'))
  assert.deepEqual(lines, [{ label: 'Attendance marks updated', value: '30 min ago' }])
})
<<<<<<< ours
=======

test('no grades at all: nothing is counted as a risk, all courses are awaiting', () => {
  const model = gradeRisk([{ course: 'A', code: 'A1', score: null }, { course: 'B', code: 'B1', score: null }])
  assert.equal(model.affected, 0)
  assert.equal(model.awaiting, 2)
  assert.deepEqual(gradeFactors(model).attention, [])
})
>>>>>>> theirs
