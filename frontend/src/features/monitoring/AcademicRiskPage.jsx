import React, { useCallback, useEffect, useState } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  ABSENCE_PERIODS, RISK_TABS, absenceCourseOptions, absenceTrend, attendanceFactors, attendanceRisk, deadlineFactors, deadlinePriority,
  freshnessLines, gradeFactors, gradeRisk, latestTimestamp, nearestDeadlines, remainingLabel,
} from '../../academicRisk.js'
import { RISK_TONE, riskTone } from '../../monitoring.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { EmptyState, PageLoader, Pill, ProgressBar, Segmented, Status } from '../../components/ui/Primitives.jsx'
import { SduOnboardCard } from '../auth/SduOnboardCard.jsx'
import { fmtNum } from '../../utils/format.js'

// The app holds no scholarship or eligibility records, so scholarship statuses are never shown.
// A GPA goal is a personal target, not a scholarship requirement.
const SCHOLARSHIP_CONTEXT_AVAILABLE = false

const fmtDue = iso => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' })
}

function useGoals(api, token, version) {
  const [state, setState] = useState({ loading: true, goal: null, courses: [], semester: null, error: '' })
  useEffect(() => {
    let active = true
    // No semester is passed: the server answers with the current term from the last SDU sync (null if never synced)
    api('/api/student/goals', token)
      .then(res => active && setState({
        loading: false,
        goal: res?.goal || null,
        semester: res?.semester || null,
        courses: res?.semester ? (res?.tracking?.courses || []) : [],
        error: '',
      }))
      .catch(e => active && setState({ loading: false, goal: null, semester: null, courses: [], error: e.message || 'Could not load grades.' }))
    return () => { active = false }
  }, [api, token, version])
  return state
}

// count: how many courses (or deadlines) are affected. It is never the number of messages below.
// awaiting: courses that have no current grade yet. They are information, not a risk, so they are neutral.
function FactorColumn({ title, items, kind, count = 0, awaiting = 0 }) {
  const Icon = kind === 'attention' ? Icons.AlertTriangle : Icons.CheckCircle
  return (
    <div className="ar-factor-col">
      <h3 className={`ar-factor-head ar-factor-head-${kind}`}>
        <Icon size={14} /> {title}
        {count > 0 && <span className="count-pill">{count}</span>}
      </h3>
      {items.length ? (
        <ul className="ar-factor-list">
          {items.map((f, i) => (
            <li key={`${kind}-${i}`}>
              <span className={`ar-dot ar-dot-${f.tone}`} aria-hidden="true" />
              <span>{f.text}</span>
            </li>
          ))}
        </ul>
      ) : kind === 'attention' ? (
        awaiting > 0 ? (
          <p className="muted ar-factor-empty ar-awaiting"><Icons.Clock size={14} /> Awaiting current grades</p>
        ) : (
          <p className="muted ar-factor-empty">Nothing needs attention here.</p>
        )
      ) : (
        <p className="muted ar-factor-empty">No verified positive indicators yet.</p>
      )}
    </div>
  )
}

function FactorRow({ attention, safe, attentionCount, awaiting }) {
  return (
    <div className="ar-factors">
      <FactorColumn title="Needs attention" items={attention} kind="attention" count={attentionCount} awaiting={awaiting} />
      <FactorColumn title="Keeping you safe" items={safe} kind="safe" count={safe.length} />
    </div>
  )
}

/* ─── Grade Risk ─────────────────────────────────────────────────── */

function GradeTab({ model, scholarshipRelevant }) {
  if (!model.total) {
    return (
      <EmptyState
        icon={<Icons.Book size={20} />}
        title="No current-semester courses yet"
        text="Sync with SDU to load this semester's courses and grades."
      />
    )
  }
  if (model.mode === 'clear') {
    // Missing grades are not risks: they get a neutral waiting state, not a warning
    if (model.awaiting) {
      return (
        <EmptyState
          icon={<Icons.Clock size={20} />}
          title="Awaiting grades"
          text={`${model.awaiting} ${model.awaiting === 1 ? 'course has' : 'courses have'} no current grade yet.`}
        />
      )
    }
    return (
      <EmptyState
        icon={<Icons.CheckCircle size={20} />}
        title="No course needs attention right now"
        text="Every current grade is at or above the thresholds."
      />
    )
  }
  return (
    <>
      <div className="ar-cards">
        {model.cards.map(card => (
          <article key={card.code || card.name} className="ar-card">
            <div className="ar-card-head">
              <div className="ar-course">
                <b>{card.name}</b>
                {card.code && <code className="course-code">{card.code}</code>}
              </div>
              <Pill tone={card.status.tone}>{card.status.label}</Pill>
            </div>
            <div className="ar-metric-row">
              {card.score == null ? (
                <span className="muted">Awaiting current grades</span>
              ) : (
                <>
                  <span className="ar-metric">
                    <span className="ar-metric-label">Current assessment</span>
                    <b className="tabular">{fmtNum(card.score)}%</b>
                  </span>
                  {card.target != null && (
                    <span className="ar-metric">
                      <span className="ar-metric-label">Your target</span>
                      <b className="tabular">{fmtNum(card.target, 0)}%</b>
                    </span>
                  )}
                </>
              )}
            </div>
            {card.score != null && <ProgressBar pct={card.score} tone={card.status.tone === 'neutral' ? 'accent' : card.status.tone} label={`${card.name} current grade`} />}
          </article>
        ))}
      </div>
      <p className="ar-note">
        Academic benchmarks: 50% passing, 70% and 90% for reference. Courses with your own target are compared with that target.
      </p>
    </>
  )
}

/* ─── Attendance Risk ────────────────────────────────────────────── */

const fmtWeek = iso => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const fmtPp = value => `${value > 0 ? '+' : value < 0 ? '−' : ''}${fmtNum(Math.abs(value))} pp`

function AbsenceTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const w = payload[0].payload
  return (
    <div className="chart-tip">
      <b>Week of {fmtWeek(w.start)}</b>
      {w.pct == null
        ? <span>No reliable rate this week</span>
        : <span>Rate {fmtNum(w.pct)}%</span>}
      <span>Confirmed absent sessions {w.absent}</span>
      <span>Evaluated sessions {w.evaluated}</span>
    </div>
  )
}

/** Absence trend: real weekly rates only. Hidden when fewer than two weeks are reliable. */
function AbsenceTrendCard({ rows, now }) {
  const [period, setPeriod] = useState('3w')
  const [courseId, setCourseId] = useState('all')
  const options = absenceCourseOptions(rows)
  const selected = options.some(o => o.id === courseId) ? courseId : 'all'
  const trend = absenceTrend(rows, { period, courseId: selected, today: new Date(now) })
  const tone = trend?.trend === 'increasing' ? 'danger' : trend?.trend === 'improving' ? 'success' : 'neutral'
  const label = { increasing: 'Increasing', improving: 'Improving', stable: 'Stable' }
  const changeTone = !trend ? 'neutral' : trend.change > 0 ? 'danger' : trend.change < 0 ? 'success' : 'neutral'
  const data = trend ? trend.weeks.map(w => ({ ...w, name: fmtWeek(w.start) })) : []

  return (
    <section className="ar-trend" aria-label="Absence trend">
      <div className="ar-trend-controls">
        <div className="ar-trend-head">
          <span>Absence trend</span>
          {trend && <Status tone={tone}>{label[trend.trend]}</Status>}
        </div>
        <div className="ar-trend-filters">
          <label className="ar-trend-course">
            <span className="muted">Course</span>
            <select value={selected} onChange={e => setCourseId(e.target.value)}>
              <option value="all">All courses</option>
              {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          <Segmented
            label="Trend period"
            options={ABSENCE_PERIODS.map(p => ({ id: p.id, label: p.label }))}
            value={period}
            onChange={setPeriod}
          />
        </div>
      </div>
      {!trend ? (
        <p className="muted ar-trend-note">Not enough reliable weekly records yet. The chart appears once two completed weeks have marked sessions.</p>
      ) : (
        <>
          <div className="ar-trend-metrics">
            <div><span className="muted">First available week</span><b className="tabular">{fmtNum(trend.first.pct)}%</b><span className="muted">Week of {fmtWeek(trend.first.start)}</span></div>
            <div><span className="muted">Latest week</span><b className="tabular">{fmtNum(trend.latest.pct)}%</b><span className="muted">Week of {fmtWeek(trend.latest.start)}</span></div>
            <div><span className="muted">Change</span><b className={`tabular tone-${changeTone}`}>{fmtPp(trend.change)}</b><span className="muted">percentage points</span></div>
          </div>
          <div className="ar-trend-chart" role="img" aria-label={`Weekly absence rate, ${data.length} weeks`}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 12, right: 16, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="absenceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} interval={0} padding={{ left: 12, right: 12 }} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={v => `${v}%`} stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip content={<AbsenceTooltip />} />
                <Area type="monotone" dataKey="pct" connectNulls={false} stroke="var(--accent)" strokeWidth={2.5}
                  fill="url(#absenceFill)" dot={{ r: 4, fill: 'var(--accent)' }} activeDot={{ r: 6 }} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
      <p className="muted ar-trend-foot">
        Weekly rate = confirmed absent sessions ÷ evaluated sessions. Unmarked and upcoming sessions are excluded; excused sessions are not counted as absent.
        {trend?.latestMark && <> Latest marked session: {fmtWeek(trend.latestMark)}.</>}
      </p>
    </section>
  )
}

function AttendanceTab({ model, rows, now, onSelectTab }) {
  if (model.mode === 'clear') {
    return (
      <EmptyState
        icon={<Icons.CheckCircle size={20} />}
        title="No confirmed absences"
        text="Every course has zero confirmed absent hours so far."
      />
    )
  }
  return (
    <>
      <div className="ar-cards">
        {model.cards.map(card => (
          <article key={card.code || card.name} className="ar-card">
            <div className="ar-card-head">
              <div className="ar-course">
                <b>{card.name}</b>
                {card.code && <code className="course-code">{card.code}</code>}
              </div>
              <Pill tone={card.status.tone}>{card.status.label}</Pill>
            </div>
            <div className="ar-metric-row">
              <span className="ar-metric">
                <span className="ar-metric-label">Confirmed absence</span>
                <b className="tabular">{fmtNum(card.pct)}%</b>
              </span>
              <span className="ar-metric">
                <span className="ar-metric-label">Absent hours</span>
                <b className="tabular">{fmtNum(card.absent, 0)} of {fmtNum(card.hours, 0)} h</b>
              </span>
            </div>
            <ProgressBar pct={(card.pct / 30) * 100} tone={card.pct >= 30 ? 'danger' : card.pct > 23 ? 'warning' : 'accent'} label={`${card.name} absence against the 30% FX limit`} />
            <div className="ar-card-foot">
              <small className="muted">FX limit 30% · warning level 23%</small>
              <button type="button" className="link-btn" onClick={() => onSelectTab?.('attendance')}>
                Review attendance <Icons.ArrowRight size={13} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {model.mode === 'watch' && (
        <p className="ar-note">No course is above 23%. The two highest confirmed absence rates are shown.</p>
      )}
      <AbsenceTrendCard rows={rows} now={now} />
    </>
  )
}

/* ─── Deadline Risk ──────────────────────────────────────────────── */

function DeadlineTab({ model, deadlines, now, onSelectTab }) {
  const data = deadlines?.data
  const overdue = data?.overdue || []
  // Items always win; the Moodle message only explains an empty list when Moodle is not connected
  if (!model.items.length && !overdue.length && data && data.moodle_connected === false) {
    return (
      <EmptyState
        icon={<Icons.ListTodo size={20} />}
        title="Moodle is not connected"
        text="Connect Moodle in Tasks & Deadlines to see the nearest assignment deadlines here."
        action={<button type="button" className="btn-ghost btn-sm" onClick={() => onSelectTab?.('tasks')}>Open Tasks & Deadlines</button>}
      />
    )
  }
  if (!model.items.length && !overdue.length) {
    return (
      <EmptyState
        icon={<Icons.CheckCircle size={20} />}
        title="No upcoming deadlines"
        text="No unsubmitted assignments are due in the next 7 days."
        action={<button type="button" className="btn-ghost btn-sm" onClick={() => onSelectTab?.('tasks')}>Open Tasks & Deadlines</button>}
      />
    )
  }
  const priority = model.items.length ? deadlinePriority(model.dueAt, now) : null
  return (
    <>
      {overdue.length > 0 && (
        <div className="alert-box alert-danger" role="status" style={{ marginBottom: 14 }}>
          <Icons.AlertTriangle size={16} />
          <span>
            <b>{overdue.length} overdue {overdue.length === 1 ? 'assignment' : 'assignments'}:</b>{' '}
            {overdue.map(d => d.title).join(', ')} (not submitted).
          </span>
          <button type="button" className="link-btn" onClick={() => onSelectTab?.('tasks')}>Review</button>
        </div>
      )}
      {model.items.length > 0 && (
        <>
          <div className="ar-deadline-head">
            <span className="muted">Nearest deadline: <b className="tabular">{fmtDue(model.dueAt)}</b></span>
            <Pill tone={priority.tone}>{priority.label}</Pill>
          </div>
          <ul className="ar-deadlines">
            {model.items.map(d => (
              <li key={d.id} className="ar-deadline">
                <div className="ar-course">
                  <b>{d.title}</b>
                  {d.course && <small className="muted">{d.course}</small>}
                </div>
                <span className="ar-deadline-meta">
                  <span className="tabular">{remainingLabel(d.due_at, now)}</span>
                  <small className="muted">{d.state === 'not_submitted' ? 'Not submitted' : 'Submission status unknown'}</small>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="ar-card-foot">
        <small className="muted">{model.later ? `${model.later} later ${model.later === 1 ? 'deadline is' : 'deadlines are'} listed in Tasks & Deadlines.` : ''}</small>
        <button type="button" className="link-btn" onClick={() => onSelectTab?.('tasks')}>
          Open Tasks & Deadlines <Icons.ArrowRight size={13} />
        </button>
      </div>
    </>
  )
}

const FACTOR_TITLES = {
  attendance_pressure: 'Absence allowance used',
  max_absence_pct: 'Closest course to 30% FX limit',
  absent_hours: 'Confirmed missed hours',
  pending_hours: 'Unmarked hours',
  avg_grade: 'Overall grade average',
  min_grade: 'Lowest course score',
  grade_trend: 'Semester grade trend',
  missed_deadlines: 'Overdue assignments',
  low_grade_courses: 'Courses below passing mark',
}

function useMlOverview(api, token, version) {
  const [data, setData] = useState(null)
  useEffect(() => {
    if (!token) return
    let active = true
    api('/api/monitoring/overview', token)
      .then(res => { if (active) setData(res || null) })
      .catch(() => { if (active) setData(null) })
    return () => { active = false }
  }, [api, token, version])
  return data
}

function riskLevelLabel(level, fx) {
  if (fx) return 'FX danger'
  if (level === 'high') return 'High risk'
  if (level === 'medium') return 'Moderate risk'
  return 'Low risk'
}

function MlRiskSummary({ risk }) {
  if (!risk) return null
  const tone = riskTone(risk.risk_percent)
  const reasons = (risk.reasons || []).slice(0, 3)
  const helping = (risk.helping || []).slice(0, 3)
  const maxImpact = Math.max(1, ...reasons.map(r => Math.abs(r.impact || 0)))
  const maxHelp = Math.max(1, ...helping.map(r => Math.abs(r.impact || 0)))
  const explainerLabel = risk.explainer === 'shap' ? 'SHAP explanation' : 'ML explanation'

  return (
    <section className={`risk-hero-sheet tone-bar-${tone}`} aria-label="AI academic risk prediction">
      <div className="risk-verdict">
        <div className="risk-verdict-score">
          <span className="risk-eyebrow">AI risk prediction</span>
          <div className="risk-score-row">
            <span className={`risk-verdict-num tone-${tone} tabular`}>{risk.risk_percent}%</span>
            <Pill tone={RISK_TONE[risk.level] || 'neutral'}>{riskLevelLabel(risk.level, risk.fx)}</Pill>
          </div>
          {risk.predicted_gpa != null && (
            <small className="muted tabular">Predicted GPA: <b>{Number(risk.predicted_gpa).toFixed(2)}</b> / 4.00</small>
          )}
        </div>
        <div className="risk-verdict-body">
          <p>{risk.summary}</p>
          <small className="muted">
            {explainerLabel}{risk.model_version ? ` · model ${risk.model_version}` : ''} · SHAP values show each factor&apos;s shift relative to the average student baseline (risk bounded 0–100%).
          </small>
        </div>
      </div>

      {(reasons.length > 0 || helping.length > 0) && (
        <div className="risk-factors-grid" style={{ padding: '0 22px 18px' }}>
          <div className="risk-factors-col">
            <h3 className="factor-col-head factor-up">
              <span className="status-dot" style={{ background: 'var(--danger)' }} />
              Top risk reasons (SHAP){reasons.length ? ` (${reasons.length})` : ''}
            </h3>
            {reasons.length > 0 ? (
              <ul className="mon-reasons">
                {reasons.map(r => {
                  const title = FACTOR_TITLES[r.feature] || r.label || 'Risk factor'
                  const badge = r.impact === 0 && r.feature === 'max_absence_pct'
                    ? 'FX rule'
                    : `${r.impact > 0 ? '+' : ''}${Math.round(r.impact * 10) / 10}%`
                  return (
                    <li key={r.feature}>
                      <span className="risk-factor-text">
                        <strong className="risk-factor-name">{title}</strong>
                        <span>{r.text}</span>
                      </span>
                      <span className="mon-reason-bar">
                        <i style={{ width: `${Math.max(10, (Math.abs(r.impact || maxImpact) / maxImpact) * 100)}%` }} />
                      </span>
                      <b>{badge}</b>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="muted" style={{ fontSize: 13 }}>No major upward risk factors detected.</p>
            )}
          </div>

          <div className="risk-factors-col">
            <h3 className="factor-col-head factor-down">
              <span className="status-dot" style={{ background: 'var(--success)' }} />
              Keeping you safe{helping.length ? ` (${helping.length})` : ''}
            </h3>
            {helping.length > 0 ? (
              <ul className="mon-reasons mon-helping">
                {helping.map(r => {
                  const title = FACTOR_TITLES[r.feature] || r.label || 'Protective factor'
                  const cleanImpact = Math.abs(Math.round((r.impact || 0) * 10) / 10)
                  return (
                    <li key={r.feature}>
                      <span className="risk-factor-text">
                        <strong className="risk-factor-name">{title}</strong>
                        <span>{r.text}</span>
                      </span>
                      <span className="mon-reason-bar">
                        <i style={{ width: `${Math.max(10, (Math.abs(r.impact || 0) / maxHelp) * 100)}%` }} />
                      </span>
                      <b>−{cleanImpact}%</b>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="muted" style={{ fontSize: 13 }}>Keep grades and attendance strong to lower risk.</p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

/* ─── Page ───────────────────────────────────────────────────────── */

export function AcademicRiskPage({
  api,
  token,
  sduStatus,
  sduData,
  deadlines,
  onConnect,
  onSync,
  syncing,
  version,
  initialSection = 'grades',
  onSelectTab,
}) {
  const [tab, setTab] = useState(RISK_TABS.some(t => t.id === initialSection) ? initialSection : 'grades')
  const [now] = useState(() => Date.now())
  const goals = useGoals(api, token, version)
  const mlOverview = useMlOverview(api, token, version)

  useEffect(() => {
    if (RISK_TABS.some(t => t.id === initialSection)) setTab(initialSection)
  }, [initialSection])

  const sync = useCallback(async () => {
    await onSync?.()
  }, [onSync])

  if (!sduStatus?.connected) return <SduOnboardCard onConnect={onConnect} />
  if (goals.loading || (sduData?.attendance == null && !sduData?.attendanceIssue)) {
    return <PageLoader label="Checking your academic risk…" />
  }

  const scholarshipRelevant = SCHOLARSHIP_CONTEXT_AVAILABLE
  const gradeModel = gradeRisk(goals.courses, { scholarshipRelevant })
  const attendanceModel = attendanceRisk(sduData?.attendance || [])
  const deadlineModel = nearestDeadlines(deadlines?.data?.upcoming || [], now)
  // Real timestamps only: the SDU sync time, and the newest per-row attendance update time
  const freshness = freshnessLines({
    sduSyncedAt: sduStatus?.updated_at,
    attendanceUpdatedAt: latestTimestamp((sduData?.attendance || []).map(row => row?.updated_at)),
  }, now)

  const panels = {
    grades: { factors: gradeFactors(gradeModel), count: gradeModel.affected, awaiting: gradeModel.awaiting },
    attendance: { factors: attendanceFactors(attendanceModel), count: attendanceModel.mode === 'attention' ? attendanceModel.cards.length : 0 },
    deadlines: { factors: deadlineFactors(deadlineModel, now), count: deadlineModel.items.length },
  }

  return (
    <div className="page page-fade ar-page">
      <MlRiskSummary risk={mlOverview?.risk} />

      <div className="tab-bar ar-tabs" role="tablist" aria-label="Academic risk areas">
        {RISK_TABS.map(t => {
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`ar-tab-${t.id}`}
              aria-selected={active}
              aria-controls={`ar-panel-${t.id}`}
              className={`tab-btn ${active ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {panels[t.id].count > 0 && <span className="count-pill">{panels[t.id].count}</span>}
            </button>
          )
        })}
      </div>

      <section className="ar-panel" role="tabpanel" id={`ar-panel-${tab}`} aria-labelledby={`ar-tab-${tab}`}>
        <FactorRow attention={panels[tab].factors.attention} safe={panels[tab].factors.safe}
          attentionCount={panels[tab].count} awaiting={panels[tab].awaiting || 0} />

        {tab === 'grades' && <GradeTab model={gradeModel} scholarshipRelevant={scholarshipRelevant} />}
        {tab === 'attendance' && <AttendanceTab model={attendanceModel} rows={sduData?.attendance || []} now={now} onSelectTab={onSelectTab} />}
        {tab === 'deadlines' && (
          <DeadlineTab model={deadlineModel} deadlines={deadlines} now={now} onSelectTab={onSelectTab} />
        )}
      </section>

      <DifficultForecast api={api} token={token} />

      <footer className="ar-freshness">
        {freshness.map(line => (
          <span key={line.label}><span className="muted">{line.label}:</span> <b>{line.value}</b></span>
        ))}
        {onSync && (
          <button type="button" className="btn-ghost btn-sm" onClick={sync} disabled={syncing}>
            <Icons.Refresh size={14} className={syncing ? 'spinning' : ''} />
            {syncing ? 'Syncing…' : 'Refresh SDU'}
          </button>
        )}
      </footer>
      {goals.error && <div className="alert-box alert-warning" role="status">{goals.error}</div>}
    </div>
  )
}

/* ─── Difficult Subject Forecast (used in Analytics & Insights) ──── */
export function DifficultForecast({ api, token }) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    api('/api/monitoring/forecast', token)
      .then(d => setRows(d.items))
      .catch(() => setRows([]))
  }, [api, token])

  if (!rows || !rows.length) return null
  const data = rows.map(r => ({
    name: r.course || r.code,
    current: r.current_score,
    forecast: r.predicted_score,
    low: r.low,
    high: r.high,
  }))
  const forecastable = data.filter(d => d.forecast != null).length

  return (
    <article className="card">
      <header className="card-head">
        <div>
          <h2>Difficult subjects forecast</h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Lowest current coursework scores first (includes in-progress courses) · {forecastable} of {data.length} with syllabus breakdown forecast
          </p>
        </div>
        <div className="mon-legend" style={{ marginTop: 0 }}>
          <span><i style={{ background: 'var(--text-muted)' }} />Current</span>
          {forecastable > 0 && <span><i style={{ background: 'var(--accent)' }} />Forecast final</span>}
        </div>
      </header>
      <div aria-label="Current score and forecast final score for difficult subjects">
        <ResponsiveContainer width="100%" height={Math.max(204, data.length * (forecastable > 0 ? 48 : 38) + 14)}>
          <BarChart data={data} layout="vertical" margin={{ top: 22, right: 44, bottom: 4, left: 8 }} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
            <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" width={180} tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} interval={0} axisLine={false} tickLine={false} />
            <ReferenceLine x={50} stroke="var(--danger)" strokeDasharray="4 4" label={{ value: 'Pass 50%', fontSize: 10.5, fill: 'var(--danger)', position: 'top' }} />
            <Tooltip
              formatter={(v, name, item) => (
                name === 'Forecast final' && item.payload.low != null
                  ? [`${v}% (95% range ${item.payload.low}–${item.payload.high}%)`, name]
                  : [`${v}%`, name]
              )}
            />
            <Bar dataKey="current" name="Current score" fill="var(--text-muted)" radius={[0, 4, 4, 0]} barSize={13} isAnimationActive={false}>
              <LabelList dataKey="current" position="right" formatter={v => `${v}%`} fill="var(--text-secondary)" fontSize={11.5} />
            </Bar>
            {forecastable > 0 && (
              <Bar dataKey="forecast" name="Forecast final" radius={[0, 4, 4, 0]} barSize={13} isAnimationActive={false}>
                {data.map((d, i) => (
                  <Cell key={i} fill={d.forecast != null && d.forecast < 50 ? 'var(--danger)' : 'var(--accent)'} />
                ))}
                <LabelList dataKey="forecast" position="right" formatter={v => (v != null ? `${v}%` : '')} fill="var(--accent-text)" fontSize={11.5} />
              </Bar>
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="footnote">
        {forecastable
          ? 'Courses without a blue forecast bar need their syllabus breakdown saved in the What-if Planner (and ≥ 70% graded).'
          : 'Grey bars show current scores. Final forecasts appear once 70% of a course is graded and its assessment breakdown is saved in the What-if Planner.'}
      </p>
    </article>
  )
}
