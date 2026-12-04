import React, { useEffect, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { api } from '../../services/api.js'
import { allowances, attendanceBreakdown, courseStatus, currentAttendance, overallFigures, simulate } from '../../attendancePlan.js'
import { ABSENCE_LIMIT, attendanceTitle } from '../../utils/academics.js'
import { courseTitle, fmtDay, fmtNum } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { AcademicPageHeader, EmptyState, KpiBand, KpiCell, PageLoader, ProgressBar, Status } from '../../components/ui/Primitives.jsx'
import { SduOnboardCard } from '../auth/SduOnboardCard.jsx'

const SLICE = { present: '#18764f', absent: '#bd293f', excused: '#cbd5e1', unmarked: '#a5adb7', upcoming: '#87a9d3' }
const SESSION_STATUS = {
  present: ['Present', 'success'],
  absent: ['Absent', 'danger'],
  permitted: ['Excused', 'neutral'],
  pending: ['Unmarked', 'warning'],
  upcoming: ['Upcoming', 'neutral'],
}
const SESSION_TONE = { present: 'att-ok', absent: 'att-bad', permitted: '', pending: 'att-warn', upcoming: 'att-info' }
const FILTERS = [['all', 'All'], ['present', 'Present'], ['absent', 'Absent'], ['pending', 'Unmarked'], ['upcoming', 'Upcoming'], ['permitted', 'Excused']]

const num = value => value == null || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0 ? null : Number(value)
const hours = value => value == null ? '—' : `${fmtNum(value)} h`
const pct = value => value == null ? '—' : `${fmtNum(value)}%`
const dotted = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('.') : fmtDay(iso)

function buildCourse(row, goal) {
  const code = row.course_code || null
  const total = num(row.hours)
  const absent = num(row.absent)
  const present = num(row.present)
  const permitted = num(row.permitted)
  const pending = num(row.pending)
  const upcoming = num(row.remaining)
  const sessions = Array.isArray(row.sessions) ? row.sessions.filter(s => s?.date && SESSION_STATUS[s.status]) : []
  const plan = allowances({ total, absent, upcoming, goal })
  const attendance = currentAttendance({ total, absent, absencePercent: row.absence_percent })
  const reported = num(row.absence_percent) != null && attendance != null
  return {
    key: [code || row.lesson, row.year, row.term].join('/'),
    name: courseTitle(attendanceTitle(row), code),
    code, total, absent, present, permitted, pending, upcoming, goal, plan, attendance,
    attendanceSource: attendance == null ? null : reported ? 'SDU' : 'From confirmed hours',
    status: courseStatus({ total, absent, upcoming, goal, plan }),
    breakdown: attendanceBreakdown({ total, present, absent, permitted, pending, upcoming }),
    sessions,
  }
}

function Donut({ breakdown, centre, caption }) {
  const data = breakdown.parts.filter(p => p.value > 0)
  const ring = data.length ? data : [{ key: 'none', label: 'No hours', value: 1 }]
  return (
    <div className="att-donut">
      <div className="att-donut-chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={ring} dataKey="value" nameKey="label" innerRadius="66%" outerRadius="94%" stroke="none" isAnimationActive={false}>
              {ring.map(p => <Cell key={p.key} fill={data.length ? SLICE[p.key] : 'var(--border)'} />)}
            </Pie>
            {data.length > 0 && <Tooltip formatter={value => hours(value)} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="att-donut-centre"><b>{centre}</b><small>{caption}</small></div>
      </div>
      <ul className="att-legend">
        {breakdown.parts.map(p => (
          <li key={p.key}><i style={{ background: SLICE[p.key] }} aria-hidden="true" /><span>{p.label}</span><b>{hours(p.value)}</b></li>
        ))}
        {breakdown.notReported > 0 && (
          <li><i className="att-swatch-none" aria-hidden="true" /><span>Not reported by SDU</span><b>{hours(breakdown.notReported)}</b></li>
        )}
      </ul>
    </div>
  )
}

function Simulator({ course }) {
  const [skip, setSkip] = useState(0)
  const max = course.upcoming ?? 0
  const value = Math.min(skip, max)
  const sim = simulate({ total: course.total, absent: course.absent, upcoming: course.upcoming, goal: course.goal, skip: value })
  if (!sim || max <= 0) return null
  const ok = course.goal == null || sim.attendanceAfter >= course.goal
  const tone = ok ? 'att-ok' : 'att-warn'
  return (
    <section className="att-sim" aria-label="Attendance simulator">
      <h3>Attendance simulator</h3>
      <div className="att-sim-head"><span>Hours to skip</span><b>{value} h</b></div>
      <input aria-label="Hours to skip" className="att-range" type="range" min={0} max={max} step={1} value={value}
        onChange={e => setSkip(Number(e.target.value))} />
      <dl>
        <div><dt>Current attendance*</dt><dd>{pct(course.attendance)}</dd></div>
        <div><dt>Attendance after skipping</dt><dd className={tone}>{pct(sim.attendanceAfter)}</dd></div>
        <div><dt>Your goal</dt><dd>{course.goal == null ? 'Not set' : `${course.goal}%`}</dd></div>
        <div><dt>FX status</dt><dd>{sim.fxStatus}</dd></div>
        <div><dt>Goal status</dt><dd className={tone}>{sim.goalStatus ?? 'No goal set'}</dd></div>
      </dl>
      <ProgressBar pct={sim.attendanceAfter} tone={ok ? 'success' : 'warning'} />
      <p className="muted">Assuming no additional past absences are recorded. This does not change official records or GPA.</p>
    </section>
  )
}

function History({ sessions }) {
  const [filter, setFilter] = useState('all')
  if (!sessions.length) return <p className="muted">Dated attendance history is unavailable from SDU.</p>
  const hasExcused = sessions.some(s => s.status === 'permitted')
  const shown = sessions
    .filter(s => filter === 'all' || s.status === filter)
    .sort((a, b) => b.date.localeCompare(a.date))
  return (
    <section className="att-panel att-history" aria-label="Attendance history">
      <div className="att-history-head">
        <h3>Attendance history</h3>
        <select aria-label="Filter attendance" value={filter} onChange={e => setFilter(e.target.value)}>
          {FILTERS.filter(([id]) => id !== 'permitted' || hasExcused).map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
      </div>
      {shown.length ? (
        <div className="att-history-table">
          <table>
            <thead><tr><th>Date</th><th>Status</th></tr></thead>
            <tbody>
              {shown.map((s, i) => {
                const [label] = SESSION_STATUS[s.status]
                return (
                  <tr key={`${s.date}-${s.status}-${i}`}>
                    <td>{dotted(s.date)}</td>
                    <td className={SESSION_TONE[s.status]}>{label}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="muted">No sessions match this filter.</p>}
      <p className="footnote">SDU does not provide class time, classroom or instructor for these records.</p>
    </section>
  )
}

<<<<<<< ours
function AttendanceCourse({ course, loading }) {
  const { name, code, status, attendance, absent, pending } = course
=======
function CourseDetail({ course }) {
  const { plan, breakdown, sessions, total, absent, present, pending, upcoming, goal, attendance } = course
  const pendingNote = pending > 0 && plan.known
    ? plan.fxMax - (absent + pending) < 0
      ? `If all ${hours(pending)} unmarked become absences, this course would reach the FX limit.`
      : `If all ${hours(pending)} unmarked become absences, ${hours(plan.fxMax - (absent + pending))} of FX allowance would remain.`
    : null
  return (
    <div className="att-detail">
      <div className="att-metrics">
        <div><small>Total contact hours</small><b>{hours(total)}</b></div>
        <div><small>Present</small><b className="att-ok">{hours(present)}</b></div>
        <div><small>Past unmarked</small><b className={pending > 0 ? 'att-warn' : ''}>{hours(pending)}</b></div>
        <div><small>Upcoming</small><b>{hours(upcoming)}</b></div>
      </div>
      <div className="att-two">
        <section className="att-panel">
          <h3>Absence allowance</h3>
          <dl className="att-rows">
            <div><dt>Can miss without FX</dt><dd>{plan.canMissWithoutFx == null ? '—' : hours(plan.canMissWithoutFx)}</dd></div>
            <div><dt>Can miss to keep {goal == null ? 'goal' : `${goal}% goal`}</dt><dd className="att-accent">{goal == null ? 'Set a goal in Goals' : plan.canMissToKeepGoal == null ? '—' : hours(plan.canMissToKeepGoal)}</dd></div>
            <div><dt>Remaining scheduled hours</dt><dd>{hours(upcoming)}</dd></div>
          </dl>
          {plan.unreachable && (
            <p className="att-bad">Goal unreachable: confirmed absences exceed the {hours(plan.goalMax)} this goal allows.</p>
          )}
          {pendingNote && <p className="att-warn">{pendingNote} <span className="muted">(conditional estimate)</span></p>}
          {plan.known === false && <p className="muted">Total contact hours or confirmed absences are not in the synced SDU data.</p>}
          <Simulator course={course} />
        </section>
        <section className="att-panel">
          <h3>Course distribution</h3>
          <Donut breakdown={breakdown} centre={hours(total)} caption="total" />
        </section>
      </div>
      <History sessions={sessions} />
    </div>
  )
}

function AttendanceCourse({ course }) {
  const { status, attendance, attendanceSource, absent, goal, upcoming, plan } = course
>>>>>>> theirs
  return (
    <li>
      <details className="att-course" name="attendance-courses">
        <summary className="att-row">
          <span className="att-course-name"><b>{course.name}</b>{course.code && <small>{course.code}</small>}</span>
          <span className="att-cell">
            <span className="att-label">Current attendance*</span>
            <b>{pct(attendance)}</b>
            {attendance != null && <ProgressBar pct={attendance} tone={status.tone === 'neutral' ? 'accent' : status.tone} />}
            {attendanceSource && <small>{attendanceSource}</small>}
          </span>
          <span className="att-cell"><span className="att-label">Absent</span><b>{hours(absent)}</b></span>
          <span className="att-cell"><span className="att-label">Goal</span><b>{goal == null ? '—' : `${goal}%`}</b></span>
          <span className="att-cell"><span className="att-label">Upcoming</span><b>{hours(upcoming)}</b></span>
          <span className="att-cell">
            <span className="att-label">Can miss · goal*</span>
            <b>{goal == null ? '—' : plan.canMissToKeepGoal == null ? '—' : hours(plan.canMissToKeepGoal)}</b>
          </span>
          <span className="att-cell"><span className="att-label">Status</span><Status tone={status.tone}>{status.label}</Status></span>
          <Icons.ChevronDown size={16} className="academic-chevron att-chevron" />
        </summary>
<<<<<<< ours
        <div className="attendance-detail">
          <div className="attendance-detail-facts">
            <dl>
              <div><dt>Term contact hours</dt><dd>{hours(course.hours)}</dd></div>
              <div><dt>Present</dt><dd>{hours(course.present)}</dd></div>
              <div><dt>Excused</dt><dd>{hours(course.permitted)}</dd></div>
              <div><dt>Upcoming contact hours</dt><dd>{hours(course.remaining)}</dd></div>
            </dl>
            {course.limit != null && <p>Up to {hours(course.limit)} of confirmed absence keeps this course below the FX threshold.</p>}
            {course.conflicted && <p className="tone-warning">SDU and Academic Risk have different journal totals. Sync again to refresh the allowance.</p>}
            {course.remainingHours == null && !course.conflicted && <p className="muted">The allowance needs confirmed absences and the course’s total contact hours from a synced journal.</p>}
            {pending > 0 && (
              <p className="tone-warning">
                If all {hours(pending)} unmarked become absences, {course.pendingFx ? 'this course would reach the FX limit.'
                  : course.conditionalHours == null ? 'the remaining allowance is unavailable.'
                    : `${hours(course.conditionalHours)} of allowance would remain.`}
              </p>
            )}
            {course.policyHours > 0 && course.remaining != null && course.remaining < course.policyHours && (
              <p className="muted">The policy leaves {hours(course.policyHours)} of margin. The allowance above is capped by the remaining timetable.</p>
            )}
            {course.remaining == null && course.policyHours != null && (
              <p className="muted">SDU did not provide the upcoming hours for this course.</p>
            )}
            {course.remaining > 0 && course.remainingHours != null && !course.classes && (
              <p className="muted">Class counts require a verified timetable with consistent lesson lengths.</p>
            )}
          </div>
          <div className="attendance-detail-history">
            <CourseHistory sessions={course.sessions} />
          </div>
        </div>
=======
        <CourseDetail course={course} />
>>>>>>> theirs
      </details>
    </li>
  )
}

export function AttendancePage({ token, syncVersion, sduData, sduLoading, sduStatus, syncError, onConnect, onSync }) {
<<<<<<< ours
  const [journal, setJournal] = useState(null)
  const [journalError, setJournalError] = useState(false)
  const [checking, setChecking] = useState(true)
=======
  const [goal, setGoal] = useState(null)
  const [goalError, setGoalError] = useState(false)
>>>>>>> theirs
  const connected = sduStatus?.connected
  const rows = sduData?.attendance || []

  useEffect(() => {
    if (!token) return
    let active = true
    setGoalError(false)
    api('/api/student/goals', token)
      .then(data => {
        if (!active) return
        const value = Number(data?.goal?.target_attendance)
        setGoal(data?.goal?.target_attendance != null && Number.isFinite(value) ? value : null)
      })
      .catch(() => { if (active) setGoalError(true) })
    return () => { active = false }
  }, [token, syncVersion])

  if (!connected && !rows.length) return <SduOnboardCard onConnect={onConnect} />

  const issue = sduData?.attendanceIssue
  const courses = rows.map(row => buildCourse(row, goal)).sort((a, b) => a.status.priority - b.status.priority
    || (a.upcoming ?? Infinity) - (b.upcoming ?? Infinity) || a.name.localeCompare(b.name))
  const loading = sduLoading || (connected && sduData?.attendance == null && !issue)
  const figures = overallFigures(courses)
  const issueText = issue?.message || syncError || ''
  const usingSaved = courses.length > 0 && (issue || syncError)
  const date = issue?.since || sduData?.attendanceFetchedAt

  return (
    <div className="page academic-page page-fade">
      <AcademicPageHeader title="Attendance"
        subtitle={date ? `SDU records · updated ${fmtDay(date)}` : 'SDU course attendance and absence limits'}>
        {onSync && (
          <button type="button" className="btn-primary btn-sm" onClick={onSync} disabled={sduLoading}>
            <Icons.Refresh size={15} className={sduLoading ? 'spinning' : ''} /> {sduLoading ? 'Syncing…' : 'Sync SDU'}
          </button>
        )}
      </AcademicPageHeader>

      {issueText && (
        <div role="status" className="academic-notice tone-warning">
          <Icons.AlertTriangle size={17} />
          <span>{usingSaved ? 'Some records may be out of date. ' : ''}{issueText}</span>
        </div>
      )}

      {loading && !courses.length && !issueText ? <PageLoader label="Loading attendance…" /> : (
        <>
          <KpiBand compact label="Attendance summary">
            <KpiCell lead label="Current attendance" value={pct(figures.attendance)}
              foot={figures.courses ? `Across ${figures.courses} ${figures.courses === 1 ? 'course' : 'courses'}` : 'No attendance rates available'} />
            <KpiCell label="Attendance goal" value={goal == null ? '—' : `${goal}%`}
              foot={goalError ? 'Goal is temporarily unavailable' : goal == null ? 'Not set. Set it in Goals.' : 'From your Goals'} />
            <KpiCell label="Confirmed absent hours" value={hours(figures.absent)}
              foot="Excludes unmarked and upcoming hours" />
          </KpiBand>

          <section className="section-open">
            <header className="section-head attendance-section-head">
              <div>
                <h2>Course attendance</h2>
                <p>{goal != null ? `Personal target from Goals · ${goal}%` : 'Personal target from Goals · not set'} · FX limit {ABSENCE_LIMIT}%</p>
              </div>
            </header>
            <div className="sheet att-table">
              {courses.length ? (
                <>
                  <div className="att-row att-head" aria-hidden="true">
                    <span>Course</span><span>Current attendance*</span><span>Absent</span><span>Goal</span>
                    <span>Upcoming</span><span>Can miss · goal*</span><span>Status</span><span />
                  </div>
<<<<<<< ours
                  <ul className="academic-ledger-list">
                    {courses.map(course => (
                      <AttendanceCourse key={course.key} course={course} loading={loading} />
                    ))}
=======
                  <ul className="att-list">
                    {courses.map(course => <AttendanceCourse key={course.key} course={course} />)}
>>>>>>> theirs
                  </ul>
                </>
              ) : (
                <EmptyState icon={<Icons.Calendar size={20} />}
                  title={issueText ? 'Attendance could not be loaded' : 'No attendance records yet'}
                  text={issueText ? 'Sync with SDU to try again.' : 'Course records will appear after SDU publishes them.'} />
              )}
            </div>
            {courses.length > 0 && (
              <p className="footnote attendance-footnote">
                * Current attendance uses the SDU-reported absence percentage when available, otherwise confirmed absent hours. Allowances assume past unmarked hours do not become absences. Unmarked hours are never counted as absences. Changing the goal in Goals updates this page.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
