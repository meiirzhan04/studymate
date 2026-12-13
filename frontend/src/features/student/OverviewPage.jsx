import React, { useEffect, useState } from 'react'
import { api } from '../../services/api.js'
import { calcGPA, calcCompletedCredits } from '../../gpa.js'
import { classLocation, classTimes, findNextClass, getDayOrder } from '../../schedule.js'
import { usePastAttendance } from '../../hooks/useSduData.js'
import {
  ABSENCE_LIMIT, ABSENCE_WARN, DEGREE_CREDITS, LOW_GRADE_THRESHOLD,
  absenceOf, absenceTone, attendanceStanding, attendanceTitle,
  calcOverallAttendance, gpaStanding, isFailed, isInProgress, latestSemester,
} from '../../utils/academics.js'
import { DAY_SHORT, courseTitle, dueLabel, fmtDate, lessonType, stripTeacher, timeOfDay } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { EmptyState, KpiBand, KpiCell, Pill, ProgressBar, SemesterPicker, SkeletonDashboard, Status } from '../../components/ui/Primitives.jsx'
import { SduOnboardCard } from '../auth/SduOnboardCard.jsx'

/* Overview V2 — SDU Campus Architectural Hero + Weighted Academic Summary Band
   + Asymmetric Open Editorial Workspace (Schedule/Deadlines left, Attention + Quick Jump right). */

export function OverviewPage({
  firstName = '',
  sduData,
  sduLoading,
  sduStatus,
  onConnect,
  setTab,
  token,
  onOpenCourses,
  syncVersion,
  deadlines,
  onOpenMoodle,
}) {
  const [recommendations, setRecommendations] = useState([])
  const [riskSummary, setRiskSummary] = useState(null)
  const [semester, setSemester] = useState(null)

  const connected = !!sduStatus?.connected
  const latestSem = latestSemester(sduData.transcript || [])
  const termsBack = semester != null && latestSem != null ? Math.max(0, latestSem - semester) : 0
  const pastAttendance = usePastAttendance(token, connected, termsBack)

  useEffect(() => {
    if (!token || !connected) return
    let active = true
    api('/api/student/dashboard?semester=spring-2026', token)
      .then(d => { if (active) setRecommendations(d?.recommendations || []) })
      .catch(() => {})
    api('/api/monitoring/overview', token)
      .then(d => { if (active) setRiskSummary(d?.risk || null) })
      .catch(() => {})
    return () => { active = false }
  }, [token, connected, syncVersion])

  if (!connected) return <SduOnboardCard onConnect={onConnect} />
  if (sduLoading && !sduData.transcript && !sduData.schedule) return <SkeletonDashboard />

  const transcript = sduData.transcript || []
  const attendanceList = sduData.attendance || []
  const currentSemester = latestSemester(transcript)
  const semesters = [...new Set(transcript.map(c => Number(c.semester)).filter(n => n > 0))].sort((a, b) => a - b)
  const selected = semester ?? currentSemester
  const isCurrent = selected === currentSemester
  const semCourses = transcript.filter(c => Number(c.semester) === selected)

  const cumulativeGpa = calcGPA(transcript)
  const semesterGpa = calcGPA(semCourses)
  const showCumulative = isCurrent && semesterGpa == null
  const gpa = showCumulative ? cumulativeGpa : semesterGpa
  const standing = gpaStanding(gpa)

  const shownAttendance = isCurrent ? attendanceList : pastAttendance.list
  const attendance = calcOverallAttendance(shownAttendance)
  const anyAttWarn = shownAttendance.some(a => absenceOf(a) >= ABSENCE_WARN)
  const attStanding = !anyAttWarn && attendance >= 85
    ? { tone: 'success', label: 'All courses within limit' }
    : attendanceStanding(attendance)
  const pastAttendanceNote = pastAttendance.loading
    ? 'Loading…'
    : pastAttendance.failed
      ? 'Could not load attendance for this semester'
      : `No attendance from SDU for semester ${selected}`

  const totalCredits = calcCompletedCredits(transcript)
  const semCredits = calcCompletedCredits(semCourses)

  const nextInfo = findNextClass(sduData.schedule || [])
  const nextCourse = nextInfo?.course
  const upcomingDeadlines = (deadlines.data?.upcoming || []).slice(0, 3)
  const overdueDeadlines = deadlines.data?.overdue || []
  const moodleIssue = deadlines.data?.moodle_connected && !deadlines.data?.available

  const conciseRiskReason = text => String(text || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()

  /* Prioritized academic warnings */
  const attention = [
    ...overdueDeadlines.map(d => ({
      tone: 'danger',
      title: d.title,
      text: `Overdue deadline · ${stripTeacher(d.course || '') || d.type}`,
      tab: 'tasks',
    })),
    ...attendanceList
      .filter(a => absenceOf(a) >= ABSENCE_WARN)
      .sort((a, b) => absenceOf(b) - absenceOf(a))
      .map(a => ({
        tone: absenceTone(absenceOf(a)),
        title: attendanceTitle(a),
        text: absenceOf(a) >= ABSENCE_LIMIT
          ? `${absenceOf(a)}% absent — over the ${ABSENCE_LIMIT}% FX limit`
          : `${absenceOf(a)}% absent — approaching the ${ABSENCE_LIMIT}% limit`,
        tab: 'attendance',
      })),
    ...transcript
      .filter(c => isFailed(c) || (!isInProgress(c) && c.semester != null && c.semester === currentSemester && Number(c.grade_percent ?? c.grade) < LOW_GRADE_THRESHOLD))
      .map(c => ({
        tone: 'danger',
        title: c.course_name,
        text: isFailed(c)
          ? `Not passed · grade ${c.letter_grade || '—'}`
          : `Low grade · ${c.grade_percent ?? c.grade}% (below ${LOW_GRADE_THRESHOLD}%)`,
        tab: 'grades',
      })),
    ...(riskSummary && riskSummary.risk_percent >= 50
      ? [{
          tone: 'warning',
          title: `Elevated academic risk (${riskSummary.risk_percent}%)`,
          text: conciseRiskReason(riskSummary.reasons?.[0]?.text) || `Predicted GPA ${riskSummary.predicted_gpa.toFixed(2)} — review prevention steps`,
          tab: 'risk',
        }]
      : []),
    ...recommendations
      .slice(0, 1)
      .map(r => ({ tone: 'accent', title: r.course, text: r.action, tab: 'insights' })),
  ].slice(0, 5)

  const programLine = [
    sduData.profile?.program,
    selected ? `Semester ${selected}` : null,
    semCourses.length ? `${semCourses.length} ${semCourses.length === 1 ? 'course' : 'courses'}` : null,
  ].filter(Boolean).join(' · ')

  return (
    <div className="page page-fade">
      {/* 1. SDU Campus Welcome Hero — integrates identity, greeting & term controls */}
      <section className="campus-hero" aria-label="Welcome banner">
        <div className="campus-hero-bg" aria-hidden="true" />
        <div className="campus-hero-inner">
          <div className="campus-hero-top">
            <div className="campus-hero-copy">
              <span className="campus-hero-eyebrow">{fmtDate()} · SDU University</span>
              <h1 className="campus-hero-title">Good {timeOfDay()}{firstName ? `, ${firstName}` : ''}</h1>
              {programLine && <p className="campus-hero-sub">{programLine}</p>}
            </div>
          </div>

          <div className="campus-hero-bar">
            <div className="campus-hero-actions">
              {semesters.length > 1 && (
                <SemesterPicker
                  value={selected}
                  onChange={v => setSemester(Number(v))}
                  options={[...semesters].reverse().map(n => ({
                    value: n,
                    label: `Semester ${n}`,
                    hint: n === currentSemester ? 'current' : null,
                  }))}
                />
              )}
              {semCourses.length > 0 && (
                <button type="button" className="hero-chip" onClick={() => onOpenCourses(selected)}>
                  <span>View {semCourses.length} {semCourses.length === 1 ? 'course' : 'courses'}</span>
                  <Icons.ArrowRight size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {moodleIssue && (
        <div className="alert-box alert-warning" role="status">
          <Icons.AlertTriangle size={16} />
          <span>Moodle sync needs attention: {deadlines.data?.reason || 'session expired.'}</span>
          <button type="button" className="link-btn" onClick={onOpenMoodle}>Reconnect Moodle</button>
        </div>
      )}

      {/* 2. Unified Horizontal Academic Summary Band (asymmetric hierarchy, no 3-card soup) */}
      <KpiBand weighted label="Academic standing">
        <KpiCell
          lead
          tone={standing.tone === 'neutral' ? undefined : standing.tone}
          label={showCumulative ? 'Cumulative GPA' : `Semester ${selected} GPA`}
          value={gpa != null ? gpa.toFixed(2) : '—'}
          unit="/ 4.00"
          foot={
            <Status tone={standing.tone}>
              {showCumulative
                ? standing.label
                : `Cumulative ${cumulativeGpa != null ? cumulativeGpa.toFixed(2) : '—'}`}
            </Status>
          }
        />
        <KpiCell
          label="Attendance"
          value={shownAttendance.length ? `${attendance}%` : '—'}
          foot={
            isCurrent || shownAttendance.length ? (
              <Status tone={shownAttendance.length ? attStanding.tone : 'neutral'}>
                {shownAttendance.length ? attStanding.label : 'No data yet'}
              </Status>
            ) : (
              <span className="muted">{pastAttendanceNote}</span>
            )
          }
        />
        <KpiCell
          label="Credits earned"
          value={totalCredits}
          unit={`/ ${DEGREE_CREDITS} ECTS`}
          foot={
            <>
              <ProgressBar pct={Math.min(100, (totalCredits / DEGREE_CREDITS) * 100)} label="Degree credit progress" />
              {!isCurrent && <span className="muted metric-note">{semCredits} ECTS in semester {selected}</span>}
            </>
          }
        />
      </KpiBand>

      {/* 3. Open Asymmetric Editorial Workspace */}
      <section className="split-wide">
        {/* Left: Open Daily Schedule & Deadlines Feed */}
        <div className="section-open">
          <header className="section-head">
            <h2>Coming up</h2>
            <button type="button" className="link-btn" onClick={() => setTab('schedule')}>
              Full schedule <Icons.ArrowRight size={14} />
            </button>
          </header>

          {nextCourse ? (
            <div className="overview-next-strip">
              <div className="overview-next-time">
                <span>{nextInfo.isToday ? 'Today' : DAY_SHORT[getDayOrder(nextCourse)] || 'Next'}</span>
                <b>{classTimes(nextCourse)[0] || '—'}</b>
              </div>
              <div className="course-main">
                <b>{courseTitle(nextCourse.course_name, nextCourse.course_code)}</b>
                <span>{[classLocation(nextCourse), lessonType(nextCourse.lesson_type)].filter(Boolean).join(' · ')}</span>
              </div>
              {nextCourse.course_code && <code className="course-code">{nextCourse.course_code}</code>}
            </div>
          ) : (
            <p className="muted up-empty">
              {sduData.scheduleIssue && !sduData.schedule?.length
                ? "Couldn't load your schedule from SDU."
                : 'No upcoming classes scheduled.'}
            </p>
          )}

          <div className="overview-subhead">
            <span className="overview-eyebrow">Upcoming deadlines</span>
            <button type="button" className="link-btn" onClick={() => setTab('tasks')}>
              Tasks & Deadlines <Icons.ArrowRight size={14} />
            </button>
          </div>

          <div className="sheet" style={{ padding: '4px 16px' }}>
            {deadlines.err || (deadlines.data && !deadlines.data.available) ? (
              <p className="muted" style={{ padding: '14px 0', fontSize: 13.5 }}>
                {deadlines.err || (deadlines.data?.moodle_connected ? deadlines.data.reason : 'Moodle is not connected.')}{' '}
                <button type="button" className="link-btn" onClick={onOpenMoodle}>
                  {deadlines.data?.moodle_connected ? 'Reconnect' : 'Connect Moodle'}
                </button>
              </p>
            ) : !deadlines.data ? (
              <div className="skeleton" style={{ height: 48, margin: '10px 0' }} />
            ) : !upcomingDeadlines.length ? (
              <p className="muted" style={{ padding: '14px 0', fontSize: 13.5 }}>Nothing due in the next 7 days.</p>
            ) : (
              <ul className="deadline-list">
                {upcomingDeadlines.map(d => (
                  <li key={d.id} className="deadline">
                    <span className="deadline-dot" />
                    <div className="course-main">
                      <b>{d.title}</b>
                      <span>{d.course ? stripTeacher(d.course) : d.type}</span>
                    </div>
                    <span className="deadline-when">{dueLabel(d.due_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {overdueDeadlines.length > 0 && (
            <p className="up-overdue">
              <button type="button" className="link-btn" onClick={() => setTab('tasks')}>
                <Status tone="danger">{overdueDeadlines.length} overdue, not submitted</Status>
              </button>
            </p>
          )}
        </div>

        {/* Right: Tight-Wrapped Attention Rail + Organized Quick Tools */}
        <aside className="overview-rail" aria-label="Attention and tools">
          <div className="rail-panel">
            <header className="section-head" style={{ marginBottom: 6 }}>
              <h2>Needs attention</h2>
              {attention.length > 0 && <span className="count-pill">{attention.length}</span>}
            </header>

            {attention.length ? (
              <ul className="attention-list">
                {attention.map((item, i) => (
                  <li key={i}>
                    <button type="button" className={`attention-item tone-bar-${item.tone}`} onClick={() => setTab(item.tab)}>
                      <span className="attention-text">
                        <b>{item.title}</b>
                        <span>{item.text}</span>
                      </span>
                      <Icons.ChevronRight size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={<Icons.CheckCircle size={18} />}
                title="All clear"
                text="No absence, grade, or deadline warnings right now."
              />
            )}
          </div>

          {riskSummary && (
            <div className="rail-panel" aria-label="AI risk summary">
              <header className="section-head" style={{ marginBottom: 8 }}>
                <h2>AI risk summary</h2>
                <Pill tone={riskSummary.level === 'high' ? 'danger' : riskSummary.level === 'medium' ? 'warning' : 'success'}>
                  {riskSummary.risk_percent}% · {riskSummary.level === 'high' ? 'High' : riskSummary.level === 'medium' ? 'Moderate' : 'Low'}
                </Pill>
              </header>
              <p className="muted" style={{ fontSize: 13, lineHeight: 1.5, margin: '0 0 8px' }}>
                {conciseRiskReason(riskSummary.reasons?.[0]?.text) || riskSummary.summary}
              </p>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                {riskSummary.predicted_gpa != null && (
                  <span className="muted tabular" style={{ fontSize: 12.5 }}>
                    Predicted GPA: <strong style={{ color: 'var(--text-primary)' }}>{Number(riskSummary.predicted_gpa).toFixed(2)}</strong>
                  </span>
                )}
                <button type="button" className="link-btn" onClick={() => setTab('risk')}>
                  View SHAP analysis <Icons.ArrowRight size={13} />
                </button>
              </div>
            </div>
          )}

          <div className="section-open">
            <span className="overview-eyebrow" style={{ marginBottom: 8 }}>Quick tools</span>
            <nav className="quick-index" aria-label="Quick tools">
              <button type="button" className="quick-index-item" onClick={() => setTab('risk')}>
                <Icons.Shield size={16} />
                <span>Academic Risk</span>
              </button>
              <button type="button" className="quick-index-item" onClick={() => setTab('what-if')}>
                <Icons.Sliders size={16} />
                <span>What-if Planner</span>
              </button>
              <button type="button" className="quick-index-item" onClick={() => setTab('focus')}>
                <Icons.Clock size={16} />
                <span>Focus Timer</span>
              </button>
              <button type="button" className="quick-index-item" onClick={() => setTab('reports')}>
                <Icons.FileText size={16} />
                <span>Progress Reports</span>
              </button>
            </nav>
          </div>
        </aside>
      </section>
    </div>
  )
}
