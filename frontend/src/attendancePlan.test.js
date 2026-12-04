import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  allowances, attendanceBreakdown, courseStatus, currentAttendance, maxFxAbsences, maxGoalAbsences,
  overallFigures, simulate,
} from './attendancePlan.js'

test('DevOps example: 45 h, 0 absent, goal 90%, 3 upcoming → can miss 3', () => {
  const plan = allowances({ total: 45, absent: 0, upcoming: 3, goal: 90 })
  assert.equal(plan.goalMax, 4)
  assert.equal(plan.fxMax, 13)
  assert.equal(plan.canMissToKeepGoal, 3)
  assert.equal(plan.canMissWithoutFx, 3)
  assert.equal(simulate({ total: 45, absent: 0, upcoming: 3, goal: 90, skip: 3 }).attendanceAfter, 93.3)
})

test('Mobile Development example: 45 h, 3 absent, goal 90%, 3 upcoming → keep goal 1, without FX 3', () => {
  const plan = allowances({ total: 45, absent: 3, upcoming: 3, goal: 90 })
  assert.equal(plan.goalRemaining, 1)
  assert.equal(plan.canMissToKeepGoal, 1)
  assert.equal(plan.canMissWithoutFx, 3)
})

test('course totals are used per course, not a fixed 45 hours (Project Management: 41 h)', () => {
  assert.equal(maxGoalAbsences(41, 90), 4)
  assert.equal(maxFxAbsences(41), 12)
  assert.equal(allowances({ total: 41, absent: 0, upcoming: 10, goal: 90 }).canMissToKeepGoal, 4)
})

test('FX boundary: 13 absences are below FX, the 14th reaches it for 45 hours', () => {
  assert.equal(allowances({ total: 45, absent: 13, upcoming: 5, goal: null }).canMissWithoutFx, 0)
  assert.equal(courseStatus({ total: 45, absent: 13, upcoming: 5, goal: null }).label, 'At FX limit')
  assert.equal(courseStatus({ total: 45, absent: 14, upcoming: 5, goal: null }).label, 'FX limit reached')
  assert.equal(simulate({ total: 45, absent: 12, upcoming: 5, goal: null, skip: 1 }).fxStatus, 'Within FX limit')
  assert.equal(simulate({ total: 45, absent: 12, upcoming: 5, goal: null, skip: 2 }).fxStatus, 'FX limit reached')
})

test('an unreachable goal is reported, and the allowance is zero rather than negative', () => {
  const plan = allowances({ total: 45, absent: 6, upcoming: 3, goal: 90 })
  assert.equal(plan.unreachable, true)
  assert.equal(plan.canMissToKeepGoal, 0)
  assert.equal(courseStatus({ total: 45, absent: 6, upcoming: 3, goal: 90 }).label, 'Goal unreachable')
  assert.equal(simulate({ total: 45, absent: 6, upcoming: 3, goal: 90, skip: 0 }).goalStatus, 'Goal unreachable')
})

test('remaining timetable limits both allowances', () => {
  const plan = allowances({ total: 45, absent: 0, upcoming: 2, goal: 80 })
  assert.equal(plan.canMissToKeepGoal, 2)
  assert.equal(plan.canMissWithoutFx, 2)
  assert.equal(simulate({ total: 45, absent: 0, upcoming: 2, goal: 80, skip: 9 }).skip, 2)
})

test('no goal set: keep-goal allowance is unknown, FX allowance still computed', () => {
  const plan = allowances({ total: 45, absent: 2, upcoming: 3, goal: null })
  assert.equal(plan.canMissToKeepGoal, null)
  assert.equal(plan.canMissWithoutFx, 3)
  assert.equal(simulate({ total: 45, absent: 2, upcoming: 3, goal: null, skip: 1 }).goalStatus, null)
})

test('missing data is unknown, never zero', () => {
  assert.equal(allowances({ total: null, absent: 1, upcoming: 2, goal: 90 }).known, false)
  assert.equal(allowances({ total: 45, absent: null, upcoming: 2, goal: 90 }).canMissWithoutFx, null)
  assert.equal(courseStatus({ total: null, absent: 1, upcoming: 2, goal: 90 }).label, 'Data unavailable')
  assert.equal(simulate({ total: 45, absent: 0, upcoming: null, goal: 90, skip: 4 }).skip, 0)
})

test('current attendance uses SDU percent when reported, otherwise confirmed hours', () => {
  assert.equal(currentAttendance({ total: 45, absent: 3, absencePercent: 6.7 }), 93.3)
  assert.equal(currentAttendance({ total: 45, absent: 3, absencePercent: null }), 93.3)
  assert.equal(currentAttendance({ total: null, absent: null, absencePercent: null }), null)
})

test('breakdown categories do not overlap and unreported hours are shown separately', () => {
  const b = attendanceBreakdown({ total: 45, present: 26, absent: 2, permitted: 1, pending: 3, upcoming: 10 })
  assert.deepEqual(b.parts.map(p => p.value), [26, 2, 1, 3, 10])
  assert.equal(b.notReported, 3)
})

test('overall figures sum hours across courses rather than averaging percentages', () => {
  const figures = overallFigures([
    { total: 45, absent: 0 },
    { total: 90, absent: 9 },
  ])
  // (135 − 9) / 135 = 93.3%, while the mean of 100% and 90% would be 95%
  assert.equal(figures.attendance, 93.3)
  assert.equal(figures.absent, 9)
})

test('simulation never changes the official figures it reads', () => {
  const input = { total: 45, absent: 3, upcoming: 3, goal: 90 }
  simulate({ ...input, skip: 3 })
  assert.deepEqual(input, { total: 45, absent: 3, upcoming: 3, goal: 90 })
})
