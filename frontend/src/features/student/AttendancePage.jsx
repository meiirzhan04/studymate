import React, { useEffect, useState } from 'react'
import { buildAttendanceCourses } from '../../attendance.js'
import { api } from '../../services/api.js'
import { ABSENCE_LIMIT, calcOverallAttendance } from '../../utils/academics.js'
import { fmtDay, fmtNum } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { AcademicPageHeader, EmptyState, KpiBand, KpiCell, PageLoader, ProgressBar, Status } from '../../components/ui/Primitives.jsx'
import { SduOnboardCard } from '../auth/SduOnboardCard.jsx'

const sessionStatus = {
  present: ['Present', 'success'],
  absent: ['Absent', 'danger'],
  permitted: ['Excused', 'neutral'],
  pending: ['Unmarked', 'warning'],
}
const hours = value => value == null ? '—' : `${fmtNum(value)} h`

function CourseHistory({ sessions }) {
  if (!sessions.length) return <p className="muted">Dated attendance history is unavailable from SDU.</p>
  const summary = new Map()
  for (const { date, status } of sessions) {
    const counts = summary.get(date) || {}
    counts[status] = (counts[status] || 0) + 1
    summary.set(date, counts)
  }
  return (
    <details className="attendance-history">
      <summary>Attendance history <Icons.ChevronDown size={14} className="academic-chevron" /></summary>
      <ul className="report-activity-list">
        {[...summary].map(([date, counts]) => (
          <li key={date}>
            <b>{fmtDay(date)}</b>
            <span className="attendance-history-marks">
              {Object.entries(sessionStatus).filter(([status]) => counts[status]).map(([status, [label, tone]]) => (
                <Status key={status} tone={tone}>{label} {hours(counts[status])}</Status>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </details>
  )
}

function Allowance({ course, loading }) {
  if (course.remaining === 0) return <><b>0 h</b><small>No scheduled hours left</small></>
  if (course.remainingHours == null) return <span className="muted">{loading ? 'Checking…' : 'Unavailable'}</span>
  return (
    <>
      <b>{hours(course.remainingHours)}</b>
      {course.classes && <small>{course.classes.classes} {course.classes.classes === 1 ? 'class' : 'classes'} at {hours(course.classes.hoursPerClass)} each</small>}
    </>
  )
}

function AttendanceCourse({ course, loading }) {
  const { name, code, status, attendance, absent, pending } = course
  return (
    <li>
      <details className="attendance-course" name="attendance-courses">
        <summary className="attendance-ledger academic-ledger-row">
          <span className="academic-course"><b>{name}</b>{code && <small>{code}</small>}</span>
          <span className="attendance-rate">
            <span className="academic-mobile-label">Attendance</span>
            <b>{attendance == null ? '—' : `${fmtNum(attendance)}%`}</b>
            {attendance != null && <ProgressBar pct={attendance} tone={status.tone === 'neutral' ? 'accent' : status.tone} />}
          </span>
          <span className="attendance-absences">
            <span className="academic-mobile-label">Confirmed absent</span><b>{hours(absent)}</b>
          </span>
          <span className="attendance-pending">
            <span className="academic-mobile-label">Unmarked</span><b className={pending > 0 ? 'tone-warning' : ''}>{hours(pending)}</b>
          </span>
          <span className="attendance-allowance">
            <span className="academic-mobile-label">Allowance</span><Allowance course={course} loading={loading} />
          </span>
          <span className="attendance-standing"><Status tone={status.tone}>{status.label}</Status></span>
          <Icons.ChevronDown size={16} className="academic-chevron attendance-chevron" />
        </summary>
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
      </details>
    </li>
  )
}

export function AttendancePage({ token, syncVersion, sduData, sduLoading, sduStatus, syncError, onConnect, onSync }) {
  const [journal, setJournal] = useState(null)
  const [journalError, setJournalError] = useState(false)
  const [checking, setChecking] = useState(true)
  const connected = sduStatus?.connected
  const rows = sduData?.attendance || []

  useEffect(() => {
    if (!connected || !token) return
    let active = true
    setChecking(true)
    setJournalError(false)
    api('/api/monitoring/overview', token)
      .then(data => { if (active) setJournal(data) })
      .catch(() => { if (active) setJournalError(true) })
      .finally(() => { if (active) setChecking(false) })
    return () => { active = false }
  }, [connected, token, syncVersion])

  if (!connected && !rows.length) return <SduOnboardCard onConnect={onConnect} />
  const issue = sduData?.attendanceIssue
  const courses = buildAttendanceCourses(rows, sduData?.schedule || [], journal, {
    staleSchedule: !!sduData?.scheduleIssue || !!issue || !!syncError || journalError,
  })
  const loading = sduLoading || checking || (connected && sduData?.attendance == null && !issue)
  const overallRows = courses.filter(c => c.absence != null).map(c => ({ absence: c.absence }))
  const attention = courses.filter(c => c.status.priority < 4)
  const atLimit = attention.filter(c => c.status.priority === 0)
  const pendingCourses = courses.filter(c => c.pending != null)
  const unmarked = pendingCourses.reduce((total, c) => total + c.pending, 0)
  const issueText = issue?.message || syncError || (journalError ? 'Academic Risk is temporarily unavailable.' : '')
  const usingSaved = courses.length > 0 && (issue || journalError || syncError)
  const date = issue?.since || sduData?.attendanceFetchedAt || journal?.last_synced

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
            <KpiCell lead label="Overall attendance" value={overallRows.length ? `${fmtNum(calcOverallAttendance(overallRows))}%` : '—'}
              foot={overallRows.length ? `From ${overallRows.length} course ${overallRows.length === 1 ? 'record' : 'records'}` : 'No attendance rates available'} />
            <KpiCell label="Courses needing attention" value={courses.length ? attention.length : '—'}
              foot={attention.length ? (atLimit.length ? `${atLimit.length} at or above the FX limit` : 'Close to the limit or awaiting marks')
                : courses.length ? (courses.some(c => c.status.priority === 4) ? 'Some limits are unavailable' : 'No courses flagged') : 'No course records'} />
            <KpiCell label="Unmarked attendance" value={pendingCourses.length ? hours(unmarked) : '—'}
              foot={pendingCourses.length === courses.length && courses.length ? 'Awaiting instructor marks'
                : pendingCourses.length ? `SDU provided unmarked hours for ${pendingCourses.length} of ${courses.length} courses`
                  : 'Unmarked hours unavailable'} />
          </KpiBand>

          <section className="section-open">
            <header className="section-head attendance-section-head">
              <div>
                <h2>Remaining absence allowance</h2>
                <p>Additional academic hours below the {ABSENCE_LIMIT}% FX limit, based on confirmed absences.</p>
              </div>
            </header>
            <div className="sheet">
              {courses.length ? (
                <>
                  <div className="attendance-ledger academic-ledger-head" aria-hidden="true">
                    <span>Course</span><span>Attendance</span><span>Confirmed absent</span>
                    <span>Unmarked</span><span>Allowance</span><span>Status</span><span />
                  </div>
                  <ul className="academic-ledger-list">
                    {courses.map(course => (
                      <AttendanceCourse key={course.key} course={course} loading={loading} />
                    ))}
                  </ul>
                </>
              ) : (
                <EmptyState icon={<Icons.Calendar size={20} />}
                  title={issueText ? 'Attendance could not be loaded' : 'No attendance records yet'}
                  text={issueText ? 'Sync with SDU to try again.' : 'Course records will appear after SDU publishes them.'} />
              )}
            </div>
            {courses.length > 0 && <p className="footnote attendance-footnote">Allowances reflect the synced journal and SDU attendance rule. Your instructor’s current journal determines attendance standing.</p>}
          </section>
        </>
      )}
    </div>
  )
}
