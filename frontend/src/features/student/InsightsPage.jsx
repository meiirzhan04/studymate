import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Bar, BarChart, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api } from '../../services/api.js'
import { nextWeekdaySlots } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import {
  EmptyState, KpiBand, KpiCell, Modal, PageLoader, ProgressBar, Segmented, SemesterPicker, Status, Tabs,
} from '../../components/ui/Primitives.jsx'
import { SduOnboardCard } from '../auth/SduOnboardCard.jsx'
import { DifficultForecast } from '../monitoring/AcademicRiskPage.jsx'

// Grade bands (pass 50, regular scholarship 70, increased scholarship 90). Hex so charts read the same in both themes.
const BAND_COLORS = { red: '#DC2626', amber: '#D97706', blue: '#1B4D8E', green: '#15803D', grey: '#D9DDE5' }
const PASS = 50
const REGULAR = 70
const INCREASED = 90

const bandColor = score => (score < PASS ? BAND_COLORS.red : score < REGULAR ? BAND_COLORS.amber : score < INCREASED ? BAND_COLORS.blue : BAND_COLORS.green)
const fmtScore = v => (v == null ? '—' : `${Math.round(v * 10) / 10}`)
const fmtDelta = (v, unit = '') => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v * 100) / 100)}${unit}`)
const deltaTone = v => (v == null || v === 0 ? 'neutral' : v > 0 ? 'success' : 'danger')
const truncate = (text, max = 26) => (text && text.length > max ? `${text.slice(0, max - 1)}…` : text || '')

function TutoringModal({ token, courses, defaultCourse, onClose, onCreated }) {
  const slots = useMemo(() => nextWeekdaySlots(), [])
  const [course, setCourse] = useState(defaultCourse || courses[0] || '')
  const [time, setTime] = useState(slots[0])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async e => {
    e.preventDefault()
    setBusy(true); setErr('')
    try {
      await api('/api/student/tutoring', token, {
        method: 'POST',
        body: JSON.stringify({ course, preferred_time: time, note: note || null }),
      })
      onCreated()
      onClose()
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Request tutoring"
      subtitle="Your teacher sees the request and confirms a time"
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit}>
        <div className="modal-body">
          <label>
            Course
            <select value={course} onChange={e => setCourse(e.target.value)}>
              {courses.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label>
            Preferred time
            <select value={time} onChange={e => setTime(e.target.value)}>
              {slots.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label>
            What do you need help with? (optional)
            <textarea rows={3} value={note} onChange={e => setNote(e.target.value)} maxLength={300} />
          </label>
          {err && <div className="alert-box alert-danger">{err}</div>}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !course}>
            {busy ? 'Sending…' : 'Send request'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

const RESOURCE_LABELS = { video: 'Lectures', practice: 'Practice', library: 'Library' }

function ResourceList({ items = [] }) {
  if (!items.length) return null
  return (
    <ul className="resource-list" aria-label="Study resources">
      {items.map(r => (
        <li key={r.kind + r.url}>
          <span className="resource-kind">{RESOURCE_LABELS[r.kind] || r.kind}</span>
          <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
        </li>
      ))}
    </ul>
  )
}

function SubjectTick({ x, y, payload }) {
  const full = payload.value
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fontSize={12} fill="var(--text-secondary)">
      <title>{full}</title>
      {truncate(full)}
    </text>
  )
}

function SubjectTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const r = payload[0].payload
  return (
    <div className="chart-tip">
      <b>{r.course}</b>
      <span>Score {fmtScore(r.score)}%{r.letter ? ` · ${r.letter}` : ''}</span>
    </div>
  )
}

function SemesterOption(s) {
  const tags = [s.provisional ? 'in progress' : null, s.isCurrent ? 'current' : null].filter(Boolean)
  return `${s.label}${tags.length ? ` · ${tags.join(', ')}` : ''}`
}

function PerformanceTab({ data, stats, ranked, average, token }) {
  const chartData = useMemo(() => [...ranked].sort((a, b) => b.score - a.score), [ranked])
  const distribution = stats?.distribution || {}
  const donut = [
    { key: '90_100', name: '90–100', value: distribution['90_100'] || 0, color: BAND_COLORS.green },
    { key: '70_89', name: '70–<90', value: distribution['70_89'] || 0, color: BAND_COLORS.blue },
    { key: '50_69', name: '50–<70', value: distribution['50_69'] || 0, color: BAND_COLORS.amber },
    { key: 'below_50', name: '<50', value: distribution['below_50'] || 0, color: BAND_COLORS.red },
  ]
  const gradedTotal = donut.reduce((sum, d) => sum + d.value, 0)
  const strongest = [...ranked].reverse().slice(0, 2)
  const strongestKeys = new Set(strongest.map(r => r.course))
  const lowest = ranked.filter(r => !strongestKeys.has(r.course)).slice(0, 2)

  return (
    <div className="page" style={{ gap: 20 }} role="tabpanel">
      <KpiBand weighted compact label="Semester summary">
        <KpiCell
          lead
          label="Semester average"
          value={average != null ? `${average}%` : '—'}
          foot={<span className="muted">Arithmetic mean of {ranked.length} graded {ranked.length === 1 ? 'course' : 'courses'}</span>}
        />
        <KpiCell
          label="Semester GPA"
          value={stats?.gpa != null ? stats.gpa.toFixed(2) : '—'}
          unit={stats?.gpa != null ? '/ 4.00' : undefined}
          foot={<span className="muted">ECTS-weighted{stats?.provisional ? ' · provisional' : ''}</span>}
        />
        <KpiCell
          label="Courses passed"
          value={stats ? stats.passed : '—'}
          unit={stats ? `/ ${stats.total}` : undefined}
          foot={
            <span className="muted">
              {stats?.ungraded ? `${stats.ungraded} without a grade yet` : 'All courses graded'}
              {stats?.provisional ? ' · provisional' : ''}
            </span>
          }
        />
      </KpiBand>

      <div className="insights-grid2">
        <section className="card">
          <header className="card-head"><h2>Subjects by score</h2><span className="muted">0–100%</span></header>
          {ranked.length ? (
            <>
              <div style={{ width: '100%', height: Math.max(180, chartData.length * 40 + 40) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 0 }}>
                    <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="course" width={170} tick={<SubjectTick />} tickLine={false} axisLine={false} interval={0} />
                    <Tooltip content={<SubjectTooltip />} cursor={{ fill: 'transparent' }} />
                    {average != null && (
                      <ReferenceLine x={average} stroke="var(--text-secondary)" strokeDasharray="4 4" />
                    )}
                    <Bar dataKey="score" radius={[0, 4, 4, 0]} isAnimationActive={false}
                      label={{ position: 'right', fontSize: 12, fill: 'var(--text-secondary)', formatter: v => `${fmtScore(v)}%` }}>
                      {chartData.map(r => <Cell key={r.course + r.code} fill={bandColor(r.score)} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="muted footnote">Dashed line: average {average}%. Red below 50 · amber 50–69 · blue 70–89 · green 90+</p>
            </>
          ) : (
            <EmptyState title="Awaiting grades" text="Scores appear here once SDU publishes grades for this semester." />
          )}
        </section>

        <section className="card">
          <header className="card-head"><h2>Grade distribution</h2><span className="muted">{gradedTotal} graded</span></header>
          {gradedTotal ? (
            <div className="insights-donut">
              <div className="insights-donut-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={donut} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="90%" paddingAngle={2} stroke="none" isAnimationActive={false}>
                      {donut.map(d => <Cell key={d.key} fill={d.color} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="insights-donut-centre" aria-label={`${gradedTotal} graded courses`}>
                  <b className="tabular">{gradedTotal}</b>
                  <span className="muted">graded</span>
                </div>
              </div>
              <ul className="insights-legend">
                {donut.map(d => (
                  <li key={d.key}>
                    <span className="insights-swatch" style={{ background: d.color }} />
                    <span>{d.name}</span>
                    <b className="tabular">{d.value}</b>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <EmptyState title="Awaiting grades" text="Graded courses are counted here. Courses without a grade are not included." />
          )}
        </section>
      </div>

      <div className="insights-grid2">
        <section className="card">
          <header className="card-head"><h2>Strongest subjects</h2></header>
          {strongest.length ? (
            <ul className="insights-subject-list">
              {strongest.map(r => (
                <li key={r.course + r.code}><span className="tag tag-success" title={r.course}>{truncate(r.course, 34)}</span><b className="tabular">{fmtScore(r.score)}%</b></li>
              ))}
            </ul>
          ) : <p className="muted">No graded subjects yet.</p>}
        </section>
        <section className="card">
          <header className="card-head"><h2>Lowest subjects</h2></header>
          {lowest.length ? (
            <ul className="insights-subject-list">
              {lowest.map(r => (
                <li key={r.course + r.code}>
                  <span className={`tag ${r.score < PASS ? 'tag-danger' : 'tag-warning'}`} title={r.course}>{truncate(r.course, 34)}</span>
                  <b className="tabular">{fmtScore(r.score)}%</b>
                </li>
              ))}
            </ul>
          ) : <p className="muted">{ranked.length ? 'Only the strongest subjects are graded so far.' : 'No graded subjects yet.'}</p>}
        </section>
      </div>

      <DifficultForecast api={api} token={token} />
    </div>
  )
}

function ComparisonTab({ semesters }) {
  const ordered = semesters
  const [a, setA] = useState(() => ordered[Math.max(0, ordered.length - 2)]?.term ?? null)
  const [b, setB] = useState(() => ordered[ordered.length - 1]?.term ?? null)
  if (ordered.length < 2) {
    return <EmptyState title="Need two semesters" text="A comparison appears once SDU has data for at least two semesters." />
  }
  const sa = ordered.find(s => s.term === a) || ordered[0]
  const sb = ordered.find(s => s.term === b) || ordered[ordered.length - 1]
  const avgDelta = sa.average != null && sb.average != null ? Math.round((sb.average - sa.average) * 10) / 10 : null
  const gpaDelta = sa.gpa != null && sb.gpa != null ? Math.round((sb.gpa - sa.gpa) * 100) / 100 : null
  const passDelta = sa.pass_rate != null && sb.pass_rate != null ? Math.round((sb.pass_rate - sa.pass_rate) * 10) / 10 : null
  const topDelta = sa.pct_ge_90 != null && sb.pct_ge_90 != null ? Math.round((sb.pct_ge_90 - sa.pct_ge_90) * 10) / 10 : null
  const options = ordered.map(s => ({ value: s.term, label: s.label + (s.provisional ? ' (provisional)' : '') }))
  const bands = [['90_100', '90–100'], ['70_89', '70–<90'], ['50_69', '50–<70'], ['below_50', '<50']]

  return (
    <div className="page" style={{ gap: 20 }} role="tabpanel">
      <div className="insights-compare-pickers">
        <label><span className="muted">Compare</span>
          <select value={sa.term} onChange={e => setA(Number(e.target.value))}>
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <label><span className="muted">With</span>
          <select value={sb.term} onChange={e => setB(Number(e.target.value))}>
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      </div>

      <div className="insights-compare-cards">
        <article className="card insights-delta-card">
          <span className="muted">Average change</span>
          <b className={`tabular tone-${deltaTone(avgDelta)}`}>{fmtDelta(avgDelta, ' pts')}</b>
          <span className="muted">{fmtScore(sa.average)}% → {fmtScore(sb.average)}%</span>
        </article>
        <article className="card insights-delta-card">
          <span className="muted">GPA change</span>
          <b className={`tabular tone-${deltaTone(gpaDelta)}`}>{fmtDelta(gpaDelta)}</b>
          <span className="muted">{sa.gpa != null ? sa.gpa.toFixed(2) : '—'} → {sb.gpa != null ? sb.gpa.toFixed(2) : '—'}{sa.provisional || sb.provisional ? ' · provisional' : ''}</span>
        </article>
      </div>

      <section className="card">
        <table className="data-table insights-compare-table">
          <thead>
            <tr><th>Measure</th><th className="col-num">{sa.label}{sa.provisional ? ' *' : ''}</th><th className="col-num">{sb.label}{sb.provisional ? ' *' : ''}</th><th className="col-num">Change</th></tr>
          </thead>
          <tbody>
            <tr><td>Semester GPA (ECTS-weighted)</td><td className="col-num tabular">{sa.gpa != null ? sa.gpa.toFixed(2) : '—'}</td><td className="col-num tabular">{sb.gpa != null ? sb.gpa.toFixed(2) : '—'}</td><td className={`col-num tabular tone-${deltaTone(gpaDelta)}`}>{fmtDelta(gpaDelta)}</td></tr>
            <tr><td>Average grade</td><td className="col-num tabular">{fmtScore(sa.average)}%</td><td className="col-num tabular">{fmtScore(sb.average)}%</td><td className={`col-num tabular tone-${deltaTone(avgDelta)}`}>{fmtDelta(avgDelta, ' pts')}</td></tr>
            <tr><td>Pass rate (graded courses)</td><td className="col-num tabular">{fmtScore(sa.pass_rate)}%</td><td className="col-num tabular">{fmtScore(sb.pass_rate)}%</td><td className={`col-num tabular tone-${deltaTone(passDelta)}`}>{fmtDelta(passDelta, ' pp')}</td></tr>
            <tr><td>Courses at 90% or above</td><td className="col-num tabular">{fmtScore(sa.pct_ge_90)}%</td><td className="col-num tabular">{fmtScore(sb.pct_ge_90)}%</td><td className={`col-num tabular tone-${deltaTone(topDelta)}`}>{fmtDelta(topDelta, ' pp')}</td></tr>
            <tr><td>Courses passed</td><td className="col-num tabular">{sa.passed} / {sa.total}</td><td className="col-num tabular">{sb.passed} / {sb.total}</td><td className="col-num muted">—</td></tr>
          </tbody>
        </table>
        {(sa.provisional || sb.provisional) && (
          <p className="footnote" style={{ marginTop: 10 }}>* Provisional: this semester still has courses in progress.</p>
        )}
      </section>

      <section className="card">
        <header className="card-head"><h2>Grade distribution</h2><span className="muted">Graded courses · grey {sa.label}, blue {sb.label}</span></header>
        <div className="insights-band-compare">
          {bands.map(([key, label]) => {
            const va = sa.distribution?.[key] || 0
            const vb = sb.distribution?.[key] || 0
            const maxA = Math.max(1, sa.graded)
            const maxB = Math.max(1, sb.graded)
            return (
              <div key={key} className="insights-band-row">
                <span className="insights-band-label">{label}</span>
                <div className="insights-band-bars">
                  <div className="insights-band-bar">
                    <span style={{ width: `${(va / maxA) * 100}%`, background: 'var(--text-muted)' }} />
                    <small className="tabular">{sa.label}</small>
                  </div>
                  <div className="insights-band-bar">
                    <span style={{ width: `${(vb / maxB) * 100}%`, background: BAND_COLORS.blue }} />
                    <small className="tabular">{sb.label}</small>
                  </div>
                </div>
                <div className="insights-band-counts tabular">
                  <span>{va}</span>
                  <span>{vb}</span>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function ScholarshipCard({ label, threshold, ranked, provisional }) {
  const graded = ranked.length
  const meeting = ranked.filter(r => r.score >= threshold).length
  const pct = graded ? Math.round((meeting / graded) * 1000) / 10 : 0
  return (
    <article className="card insights-scholar-card">
      <header className="card-head">
        <h2>{label}</h2>
        <span className="muted tabular">{threshold}% threshold</span>
      </header>
      {graded ? (
        <>
          <div className="insights-scholar-figure"><b className="tabular">{meeting}</b><span className="muted">of {graded} graded courses</span></div>
          <ProgressBar pct={pct} tone={meeting === graded ? 'success' : 'accent'} label={`${label} progress`} />
          <p className="muted insights-scholar-status">
            {meeting === graded ? `Every graded course is at or above ${threshold}%.` : `${graded - meeting} ${graded - meeting === 1 ? 'course is' : 'courses are'} below ${threshold}%.`}
            {provisional ? ' Provisional: the semester is still in progress.' : ''}
          </p>
        </>
      ) : (
        <EmptyState title="Awaiting grades" text="Progress appears once grades are published. Missing grades are not counted as failed." />
      )}
    </article>
  )
}

const THRESHOLD_OPTIONS = [
  { id: String(PASS), label: 'Pass 50' },
  { id: String(REGULAR), label: 'Scholarship 70' },
  { id: String(INCREASED), label: 'Increased 90' },
]

function ThresholdAnalysis({ ranked, threshold, onThreshold }) {
  const below = ranked.filter(r => r.score < threshold)
  return (
    <section className="card">
      <header className="card-head">
        <h2>Courses below threshold</h2>
        <Segmented label="Threshold" options={THRESHOLD_OPTIONS} value={String(threshold)} onChange={v => onThreshold(Number(v))} />
      </header>
      {!ranked.length ? (
        <EmptyState title="Awaiting grades" text="Courses appear here once graded." />
      ) : !below.length ? (
        <p className="insights-positive"><Icons.CheckCircle size={16} /> No graded course is below {threshold}% this semester.</p>
      ) : (
        <ul className="insights-threshold-list">
          {below.map(r => {
            const short = Math.round((threshold - r.score) * 10) / 10
            return (
              <li key={r.course + r.code}>
                <div className="insights-threshold-head">
                  <b title={r.course}>{truncate(r.course, 40)}</b>
                  <span className="tabular">{fmtScore(r.score)}% · {short} pts short</span>
                </div>
                <div className="insights-threshold-bar" role="img" aria-label={`${fmtScore(r.score)} of 100, ${short} points short of ${threshold}`}>
                  <span style={{ width: `${r.score}%`, background: BAND_COLORS.blue }} />
                  <span style={{ width: `${threshold - r.score}%`, background: BAND_COLORS.amber }} />
                  <span style={{ width: `${100 - threshold}%`, background: BAND_COLORS.grey }} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <p className="muted footnote" style={{ marginTop: 10 }}>Blue is the score, amber the points still missing, grey the rest of the 0–100 scale.</p>
    </section>
  )
}

function ConsistencyCard({ consistency }) {
  if (!consistency) {
    return (
      <section className="card">
        <header className="card-head"><h2>Academic consistency</h2></header>
        <EmptyState title="Awaiting grades" text="Consistency appears once two or more courses are graded." />
      </section>
    )
  }
  const { lowest, highest, average, difference } = consistency
  const at = v => `${Math.max(0, Math.min(100, v))}%`
  return (
    <section className="card">
      <header className="card-head"><h2>Academic consistency</h2><span className="muted tabular">Spread {difference} pts</span></header>
      <div className="insights-consistency" role="img" aria-label={`Lowest ${lowest}, average ${average}, highest ${highest} on a 0 to 100 scale`}>
        <div className="insights-consistency-range" style={{ left: at(lowest), width: `${Math.max(0, highest - lowest)}%` }} />
        <span className="insights-consistency-mark" style={{ left: at(lowest), background: BAND_COLORS.red }} />
        <span className="insights-consistency-mark" style={{ left: at(average), background: BAND_COLORS.blue }} />
        <span className="insights-consistency-mark" style={{ left: at(highest), background: BAND_COLORS.green }} />
      </div>
      <div className="insights-consistency-scale"><span>0</span><span>50</span><span>100</span></div>
      <dl className="insights-consistency-stats">
        <div><dt className="muted">Lowest</dt><dd className="tabular">{lowest}%</dd></div>
        <div><dt className="muted">Average</dt><dd className="tabular">{average}%</dd></div>
        <div><dt className="muted">Highest</dt><dd className="tabular">{highest}%</dd></div>
        <div><dt className="muted">Difference</dt><dd className="tabular">{difference} pts</dd></div>
      </dl>
    </section>
  )
}

function InsightsTab({ data, ranked, stats, consistency, threshold, onThreshold, onToggle, onTutor }) {
  const weak = data.weak_subjects || []
  const plan = data.study_plan || { tasks: [], done: 0, total: 0 }
  return (
    <div className="page" style={{ gap: 20 }} role="tabpanel">
      <div className="insights-grid2">
        <ScholarshipCard label="Regular scholarship" threshold={REGULAR} ranked={ranked} provisional={stats?.provisional} />
        <ScholarshipCard label="Increased scholarship" threshold={INCREASED} ranked={ranked} provisional={stats?.provisional} />
      </div>
      <p className="muted footnote" style={{ marginTop: -8 }}>Progress against published thresholds only. It is not an eligibility decision.</p>

      <div className="insights-grid2">
        <ThresholdAnalysis ranked={ranked} threshold={threshold} onThreshold={onThreshold} />
        <ConsistencyCard consistency={consistency} />
      </div>

      {weak.length > 0 && (
        <section className="card">
          <header className="card-head" style={{ marginBottom: 12 }}>
            <div>
              <h2>Priority study plan</h2>
              <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>Actionable tasks for subjects below {PASS}%</p>
            </div>
            {plan.total > 0 && <span className="muted tabular">{plan.done} / {plan.total} done</span>}
          </header>
          <ProgressBar pct={plan.completion_rate || 0} tone="success" label="Study plan completion" />
          <div className="insights-plan-grid">
            {weak.map(w => (
              <div key={w.course} className="insights-plan-card">
                <div className="plan-head">
                  <b>{w.course}</b>
                  <button type="button" className="link-btn" onClick={() => onTutor(w.course)}>Request tutoring</button>
                </div>
                <ul className="task-list">
                  {plan.tasks.filter(t => t.course === w.course).map(t => (
                    <li key={t.id}>
                      <label className={`task ${t.done ? 'done' : ''}`}>
                        <input type="checkbox" checked={t.done} onChange={() => onToggle(t)} />
                        <span>{t.text}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                <ResourceList items={w.resources} />
              </div>
            ))}
          </div>
        </section>
      )}

      {data.tutoring_requests?.length > 0 && (
        <section className="section-open">
          <header className="section-head">
            <h2>Tutoring requests</h2>
          </header>
          <div className="sheet">
            <ul className="course-list">
              {data.tutoring_requests.map(r => (
                <li key={r.id} className="course-row request-row">
                  <div className="course-main">
                    <b>{r.course}</b>
                    <span>{r.preferred_time}{r.note ? ` · ${r.note}` : ''}</span>
                  </div>
                  <Status tone="warning">Requested</Status>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  )
}

export function InsightsPage({ token, sduStatus, onConnect }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [tab, setTab] = useState('performance') // 'performance' | 'comparison' | 'insights'
  const [term, setTerm] = useState(null)
  const [tutoringFor, setTutoringFor] = useState(null)
  const [threshold, setThreshold] = useState(PASS)

  const load = useCallback((nextTerm) => {
    const query = nextTerm ? `?term=${nextTerm}` : ''
    api(`/api/student/insights${query}`, token)
      .then(d => { setData(d); setErr(''); if (!nextTerm) setTerm(d.selected_term ?? null) })
      .catch(e => setErr(e.message))
  }, [token])

  useEffect(() => { load(null) }, [load])

  useEffect(() => {
    if (term != null && data && term !== data.selected_term) load(term)
  }, [term, load]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!sduStatus?.connected) return <SduOnboardCard onConnect={onConnect} />
  if (err) return <div className="page page-narrow"><div className="alert-box alert-danger">{err}</div></div>
  if (!data) return <PageLoader label="Analyzing your academic insights…" />

  const toggle = async task => {
    setData(prev => ({
      ...prev,
      study_plan: (() => {
        const tasks = prev.study_plan.tasks.map(t => (t.id === task.id ? { ...t, done: !t.done } : t))
        const done = tasks.filter(t => t.done).length
        return { ...prev.study_plan, tasks, done, completion_rate: tasks.length ? Math.round((done / tasks.length) * 100) : null }
      })(),
    }))
    try {
      await api(`/api/student/study-tasks/${task.id}`, token, { method: 'POST', body: JSON.stringify({ done: !task.done }) })
    } catch {
      load(term)
    }
  }

  const ranked = data.ranked || []
  // Without a transcript semester (older sync), the page works from the course list it has, with the same rules
  const stats = data.stats || (ranked.length ? {
    total: ranked.length, graded: ranked.length, ungraded: 0, provisional: false, gpa: null,
    passed: ranked.filter(r => r.score >= PASS).length,
    average: data.average ?? null,
    distribution: {
      '90_100': ranked.filter(r => r.score >= INCREASED).length,
      '70_89': ranked.filter(r => r.score >= REGULAR && r.score < INCREASED).length,
      '50_69': ranked.filter(r => r.score >= PASS && r.score < REGULAR).length,
      below_50: ranked.filter(r => r.score < PASS).length,
    },
  } : null)
  const consistency = data.consistency || (ranked.length ? (() => {
    const values = ranked.map(r => r.score)
    const lowest = Math.min(...values)
    const highest = Math.max(...values)
    return {
      lowest, highest,
      average: Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10,
      difference: Math.round((highest - lowest) * 10) / 10,
    }
  })() : null)
  const semesters = (data.semesters || []).map(s => ({ ...s, isCurrent: s.term === data.current_term }))
  const semesterOptions = semesters.map(s => ({ value: s.term, label: SemesterOption(s) })).reverse()
  const courseNames = ranked.map(r => r.course)
  const hasSemester = data.selected_term != null
  const average = stats?.average ?? null
  const weakCount = (data.weak_subjects || []).length
  const tutorDefault = (data.weak_subjects || [])[0]?.course || courseNames[0] || ''

  return (
    <div className="page page-fade">
      <div className="tabs-row">
        <Tabs
          label="Insights view"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'performance', label: 'Performance', badge: weakCount || null },
            { id: 'comparison', label: 'Semester Comparison' },
            { id: 'insights', label: 'Insights' },
          ]}
        />
        <div className="toolbar-end" style={{ gap: 8 }}>
          {hasSemester && tab !== 'comparison' && (
            <SemesterPicker align="right" value={data.selected_term} options={semesterOptions} onChange={setTerm} />
          )}
          {courseNames.length > 0 && (
            <button type="button" className="btn-ghost btn-sm" onClick={() => setTutoringFor(tutorDefault)}>
              <Icons.Mail size={14} /> Request tutoring
            </button>
          )}
        </div>
      </div>

      {!hasSemester && !ranked.length ? (
        <EmptyState title="Awaiting grades" text="Analytics appear after your first SDU sync." />
      ) : tab === 'performance' ? (
        ranked.length || stats?.ungraded ? (
          <PerformanceTab data={data} stats={stats} ranked={ranked} average={average} token={token} />
        ) : (
          <EmptyState title="Awaiting grades" text="Scores appear here once SDU publishes grades for this semester." />
        )
      ) : tab === 'comparison' ? (
        <ComparisonTab semesters={semesters} />
      ) : (
        <div className="insights-tab-wrap">
          <InsightsTab
            data={data}
            ranked={ranked}
            stats={stats}
            consistency={consistency}
            threshold={threshold}
            onThreshold={setThreshold}
            onToggle={toggle}
            onTutor={setTutoringFor}
          />
        </div>
      )}

      {tutoringFor !== null && (
        <TutoringModal
          token={token}
          courses={courseNames.length ? courseNames : [tutoringFor]}
          defaultCourse={tutoringFor}
          onClose={() => setTutoringFor(null)}
          onCreated={() => load(term)}
        />
      )}
    </div>
  )
}
