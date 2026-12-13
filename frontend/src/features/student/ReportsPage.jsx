import React, { useEffect, useState } from 'react'
import { api } from '../../services/api.js'
import { fmtDay, fmtMonth, fmtNum } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { AcademicPageHeader, KpiBand, KpiCell, PageLoader, ProgressBar, Segmented } from '../../components/ui/Primitives.jsx'
import { GoalStatus } from './GoalsPage.jsx'

const PERIODS = [
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
]

const plural = (count, one, many = one + 's') => `${count} ${count === 1 ? one : many}`
const onPace = ['achieved', 'ahead', 'on_track']
function dateRange({ from, to }) {
  const startYear = new Date(from).getFullYear()
  const endYear = new Date(to).getFullYear()
  return `${fmtDay(from)}${startYear === endYear ? '' : ` ${startYear}`} – ${fmtDay(to)} ${endYear}`
}

function Change({ value, unit = '', decimals = 1, context }) {
  if (value == null) return <span className="muted">Comparison unavailable</span>
  return (
    <span className="academic-change">
      <b className={value > 0 ? 'tone-success' : value < 0 ? 'tone-danger' : 'muted'}>
        {value === 0 ? 'No change' : `${value > 0 ? '+' : '−'}${fmtNum(Math.abs(value), decimals)}${unit}`}
      </b>
      <span>{context}</span>
    </span>
  )
}

function Activity({ icon: Icon, title, summary, children }) {
  const content = React.Children.toArray(children).length > 0
  if (!content) {
    return (
      <div className="academic-disclosure report-activity-empty">
        <span className="report-activity-name"><Icon size={17} /> {title}</span>
        <span className="report-activity-summary">{summary}</span>
      </div>
    )
  }
  return (
    <details className="academic-disclosure report-activity">
      <summary>
        <span className="report-activity-name"><Icon size={17} /> {title}</span>
        <span className="report-activity-summary">{summary}</span>
        <Icons.ChevronDown size={15} className="academic-chevron" />
      </summary>
      <ul className="report-activity-list">{children}</ul>
    </details>
  )
}

function ReportContent({ data, period, userName }) {
  const { attendance, gpa, deadlines, goals } = data
  const current = attendance.this_period || {}
  const previous = attendance.previous_period || {}
  const canCompareAttendance = current.status === 'ok' && previous.status === 'ok'
  const showTermAttendance = current.status !== 'ok'
  const marks = data.new_marks.length ? data.new_marks : data.grade_updates
  const missed = deadlines.missed || []
  const upcoming = deadlines.upcoming || []
  const deadlineDetails = [...missed, ...upcoming]
  const onTrack = goals.items.filter(g => onPace.includes(g.status)).length
  const goalsToReview = goals.items.filter(g => ['behind', 'unachievable'].includes(g.status)).length
  const achievements = (goals.events || []).filter(e => /achieved/i.test(e.title))
  const milestones = data.milestones || []
  const achievementDetails = [
    ...milestones.filter(m => !(goals.events || []).some(e => e.detail === m)),
    ...(goals.events || []).map(e => e.detail || e.title),
  ]
  const nextSteps = []
  if (attendance.below_requirement) nextSteps.push(['attendance', 'Check which courses are near the FX limit'])
  if (missed.length) nextSteps.push(['tasks', 'Review overdue work for tasks you can still submit'])
  else if (upcoming.length) nextSteps.push(['tasks', `Plan time for ${upcoming[0].title}`])
  if (goalsToReview) nextSteps.push(['goals', 'Review targets that need attention'])
  else if (!goals.items.length) nextSteps.push(['goals', 'Set a target for the next report'])
  if (!nextSteps.length && data.has_baseline && marks.length) nextSteps.push(['grades', 'Review assessment feedback for the latest marks'])

  return (
    <>
      <header className="print-only print-head">
        <h1>StudyMate {period === 'month' ? 'monthly' : 'weekly'} academic report</h1>
        <p>{userName} · {dateRange(data)}</p>
      </header>

      <KpiBand compact columns={goals.items.length ? 3 : 2} label="Academic summary">
        <KpiCell
          lead
          label="Cumulative GPA"
          value={gpa.current == null ? '—' : Number(gpa.current).toFixed(2)}
          unit={gpa.current == null ? undefined : '/ 4.00'}
          foot={gpa.current == null ? 'No cumulative GPA recorded' : (
            <Change value={gpa.change} decimals={2} context="since period start" />
          )}
        />
        <KpiCell
          label={showTermAttendance ? 'Overall attendance' : 'Attendance this period'}
          value={(showTermAttendance ? attendance.current : current.pct) == null
            ? '—'
            : `${fmtNum(showTermAttendance ? attendance.current : current.pct)}%`}
          foot={
            <>
              {showTermAttendance ? (
                attendance.current == null ? 'No attendance recorded' :
                  <Change value={attendance.change} unit=" pp" context="since period start" />
              ) : <Change value={attendance.period_change} unit=" pp" context="vs previous period" />}
              {!showTermAttendance && attendance.current != null && (
                <small className="muted" style={{ display: 'block', marginTop: 4 }}>
                  Semester overall: {fmtNum(attendance.current)}%
                </small>
              )}
            </>
          }
        />
        {goals.items.length > 0 && (
          <KpiCell label="Goals on track" value={onTrack} unit={`/ ${goals.items.length}`}
            foot={goalsToReview ? `Semester & course targets · ${plural(goalsToReview, 'target')} to review` : 'Semester & course targets · all on track'} />
        )}
      </KpiBand>

      {attendance.below_requirement && (
        <p className="academic-notice tone-warning">
          <Icons.AlertTriangle size={17} />
          <span>Attendance is below the {fmtNum(attendance.requirement)}% benchmark in the report.</span>
        </p>
      )}

      <section className="section-open">
        <header className="section-head"><h2>Progress overview</h2></header>
        {canCompareAttendance ? (
          <div className="sheet report-comparison" aria-label="Attendance across two periods">
            {[[previous, 'Previous period'], [current, 'Selected period']].map(([item, label]) => (
              <div className="report-comparison-row" key={label}>
                <span>{label}</span>
                <ProgressBar pct={item.pct} tone={item === current ? 'accent' : 'neutral'} label={`${label} attendance`} />
                <b className="tabular">{fmtNum(item.pct)}%</b>
              </div>
            ))}
          </div>
        ) : (
          <p className="report-context">
            {!data.has_baseline
              ? `Period comparisons need an earlier SDU sync.${data.tracked_since ? ` Tracking began ${fmtDay(data.tracked_since)}.` : ''}`
              : current.status === 'no_classes'
                ? 'No class hours were recorded in this period.'
                : 'An attendance comparison requires recorded class hours in both periods.'}
          </p>
        )}
      </section>

      <section className="section-open">
        <header className="section-head"><h2>Academic activity</h2></header>
        <div className="sheet academic-disclosures">
          <Activity icon={Icons.Book} title="New grades" summary={marks.length ? plural(marks.length, 'new result') : 'No new grades recorded'}>
            {marks.map((mark, i) => (
              <li key={i}>
                <span>{mark.course || mark.title}<small>{mark.name || mark.detail}{mark.weight > 0
                  ? ` · ${fmtNum(mark.weight <= 1 ? mark.weight * 100 : mark.weight)}% of course grade` : ''}</small></span>
                <b>{mark.score == null ? fmtDay(mark.at) : fmtNum(mark.score)}</b>
              </li>
            ))}
          </Activity>
          <Activity icon={Icons.CheckCircle} title="Attendance changes"
            summary={current.status === 'ok' ? `${fmtNum(current.attended)} h attended · ${fmtNum(current.missed)} h missed` :
              current.status === 'no_classes' ? 'No recorded class hours' : 'Period hours unavailable'}>
            {(current.courses || []).map(c => (
              <li key={c.course}>
                <span>{c.course}<small>{fmtNum(c.attended)} h attended · {fmtNum(c.missed)} h missed</small></span>
                <b>{fmtNum(c.pct)}%</b>
              </li>
            ))}
          </Activity>
          <Activity icon={Icons.Calendar} title="Deadlines"
            summary={deadlines.available ? [
              upcoming.length ? `${upcoming.length} due in the next 7 days` : 'None due in the next 7 days',
              missed.length ? `${missed.length} overdue` : '',
            ].filter(Boolean).join(' · ') : 'Deadline data unavailable'}>
            {deadlineDetails.map((d, i) => (
              <li key={`${d.id}-${i}`}>
                <span>{d.title}<small>{d.course}</small></span>
                {missed.includes(d) ? <b className="tone-danger">Missed</b> : <b>{fmtDay(d.due_at)}</b>}
              </li>
            ))}
            {!deadlines.available && deadlines.reason ? <li>{deadlines.reason}</li> : null}
          </Activity>
          <Activity icon={Icons.Target} title="Goal progress" summary={goals.items.length ? plural(goals.items.length, 'target tracked', 'targets tracked') : 'No goals set'}>
            {goals.items.map(g => <li key={g.goal}><span>{g.goal}</span><GoalStatus status={g.status || 'insufficient_data'} /></li>)}
          </Activity>
          <Activity icon={Icons.Award} title="Academic achievements"
            summary={achievements.length ? plural(achievements.length, 'goal achieved', 'goals achieved') :
              milestones.length ? plural(milestones.length, 'milestone') : 'No achievements recorded'}>
            {(period === 'month' ? [...new Set(achievementDetails)] : achievements.map(e => e.detail || e.title))
              .map((detail, i) => <li key={i}>{detail}</li>)}
          </Activity>
        </div>
      </section>

      {nextSteps.length > 0 && (
        <section className="section-open">
          <header className="section-head"><h2>Next steps</h2></header>
          <ul className="report-next-steps">
            {nextSteps.map(([route, label]) => (
              <li key={route}><a href={`#/${route}`}>{label} <Icons.ArrowRight size={14} /></a></li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

export function ReportsPage({ token, userName }) {
  const [period, setPeriod] = useState('week')
  const [month, setMonth] = useState('')
  const [archive, setArchive] = useState([])
  const [report, setReport] = useState(null)
  const [mail, setMail] = useState({ busy: false, note: '', tone: 'success' })
  const query = `period=${period}${period === 'month' && month ? `&month=${month}` : ''}`
  const data = report?.query === query ? report.data : null
  const error = report?.query === query ? report.error : null

  useEffect(() => {
    let active = true
    api(`/api/student/summary?${query}`, token)
      .then(data => {
        if (!active) return
        setReport({ query, data })
        if (data.archive) setArchive(data.archive)
      })
      .catch(e => { if (active) setReport({ query, error: e.message }) })
    return () => { active = false }
  }, [token, query])

  const emailMe = async () => {
    setMail({ busy: true, note: '', tone: 'success' })
    try {
      const r = await api(`/api/student/summary/email?period=${period}`, token, { method: 'POST' })
      setMail({ busy: false, note: `Sent to ${r.to}`, tone: 'success' })
    } catch (e) {
      setMail({ busy: false, note: e.message, tone: 'danger' })
    }
  }

  return (
    <div className="page academic-page page-fade">
      <div className="no-print">
        <AcademicPageHeader title="Progress Reports"
          subtitle={data ? `${dateRange(data)}${data.archived ? ' · Archived report' : ''}` : 'Review your academic activity by period'}>
          <button type="button" className="btn-ghost btn-sm" onClick={emailMe} disabled={mail.busy || !data}>
            <Icons.Mail size={15} /> {mail.busy ? 'Sending…' : data?.archived ? 'Email latest report' : 'Email report'}
          </button>
          <button type="button" className="btn-primary btn-sm" onClick={() => window.print()} disabled={!data}>
            <Icons.Download size={15} /> Print / PDF
          </button>
        </AcademicPageHeader>
      </div>

      <div className="academic-controls no-print">
        <Segmented options={PERIODS} value={period} label="Report period" onChange={value => { setPeriod(value); setMonth('') }} />
        {period === 'month' && archive.length > 1 && (
          <select className="select" value={month || archive[0]} aria-label="Month archive"
            onChange={e => setMonth(e.target.value === archive[0] ? '' : e.target.value)}>
            {archive.map(key => <option key={key} value={key}>{fmtMonth(key)}</option>)}
          </select>
        )}
        {mail.note && <span role="status" className={`tone-${mail.tone}`}>{mail.note}</span>}
      </div>

      {error ? <div role="alert" className="alert-box alert-danger">{error}</div>
        : data ? <ReportContent key={query} data={data} period={period} userName={userName} />
          : <PageLoader label="Preparing your progress report…" />}
    </div>
  )
}
