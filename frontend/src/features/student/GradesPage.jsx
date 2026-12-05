import React, { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../../services/api.js'
import { calcGPA, calcCompletedCredits, ectsOf } from '../../gpa.js'
import { graduationProgress, semesterSeries, yearSeries } from '../../gradesHistory.js'
import { courseKey, orderByPins } from '../../study.js'
import { CourseNote, PinToggle, usePins } from '../../StudyTools.jsx'
import {
  DEGREE_CREDITS,
  formatScore, gradeTone, isFailed, isInProgress,
} from '../../utils/academics.js'
import { courseTitle } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import {
  CustomChartTooltip, EmptyState, KpiBand, KpiCell, Modal, PageLoader,
  ProgressBar, Segmented, SemesterPicker, Status, Tabs,
} from '../../components/ui/Primitives.jsx'
import { SduOnboardCard } from '../auth/SduOnboardCard.jsx'

const SERIES_SLOTS = 6
const BREAKDOWN_SOURCE_NOTES = {
  syllabus: 'Weights from the official course syllabus.',
  saved: 'Weights from your What-if planner breakdown for this course.',
}
const pct = weight => Math.round(weight * 1000) / 10
const scoreOf = p => p.percentage ?? p.score

function WeightBar({ parts }) {
  const [active, setActive] = useState(null)
  const starts = parts.reduce((acc, p, i) => [...acc, i ? acc[i - 1] + parts[i - 1].weight : 0], [])
  const tip = active != null ? parts[active] : null

  return (
    <div className="weight-viz">
      {tip && (
        <div className="weight-tip" role="status" style={{ left: `${(starts[active] + tip.weight / 2) * 100}%` }}>
          <b>{tip.name}</b> · {pct(tip.weight)}% of the grade
          {scoreOf(tip) != null && <> · scored {scoreOf(tip)}%</>}
        </div>
      )}
      <div className={`weight-bar ${active != null ? 'has-active' : ''}`} onMouseLeave={() => setActive(null)}>
        {parts.map((p, i) => (
          <span
            key={p.name}
            className={`weight-seg ${active === i ? 'is-active' : ''}`}
            style={{ flexGrow: p.weight }}
            tabIndex={0}
            aria-label={`${p.name}: ${pct(p.weight)}% of the grade`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
          >
            <i className={`series-${(i % SERIES_SLOTS) + 1}`} />
          </span>
        ))}
      </div>
    </div>
  )
}

function BreakdownModal({ token, userId, course, onClose, onOpenWhatIf }) {
  const [state, setState] = useState({ loading: true, parts: [], source: null, label: null })

  useEffect(() => {
    let cancelled = false
    const req = course.course_code
      ? api(`/api/student/grades/whatif/template?course_code=${encodeURIComponent(course.course_code)}&course=${encodeURIComponent(course.course_name || '')}`, token)
        .then(t => {
          const validSources = ['saved', 'sdu', 'grades', 'syllabus']
          const parts = (t?.components || []).filter(p => p.weight != null)
          return validSources.includes(t?.source) && parts.length >= 2
            ? { parts, source: t.source, label: t.label }
            : { parts: [] }
        })
      : api(`/api/student/grades/breakdown?course=${encodeURIComponent(course.course_name)}`, token)
        .then(d => {
          const parts = (d?.components || []).filter(p => p.weight != null)
          return parts.length >= 2 ? { parts, source: 'grades', label: null } : { parts: [] }
        })

    req
      .catch(() => ({ parts: [] }))
      .then(result => !cancelled && setState({ loading: false, source: null, label: null, ...result }))
    return () => { cancelled = true }
  }, [token, course.course_name, course.course_code])

  const { loading, parts, source, label } = state
  const hasBreakdown = parts.length >= 2
  const finalScore = course.grade_percent ?? course.grade

  return (
    <Modal
      title={courseTitle(course.course_name, course.course_code)}
      subtitle={`${course.course_code || ''} · Final ${finalScore != null ? `${finalScore}%` : '—'} ${course.letter_grade ? `(${course.letter_grade})` : ''}`.trim()}
      size="lg"
      onClose={onClose}
      footer={
        <>
          {onOpenWhatIf && course.course_code && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                onClose()
                onOpenWhatIf({ code: course.course_code, course: course.course_name || course.course_code, score: finalScore ?? null })
              }}
            >
              <Icons.Sliders size={15} /> Open in What-if Planner
            </button>
          )}
          <button type="button" className="btn-primary" onClick={onClose}>Done</button>
        </>
      }
    >
      <div className="modal-body modal-scroll">
        {loading ? (
          <PageLoader label="Loading breakdown…" />
        ) : !hasBreakdown ? (
          <EmptyState
            icon={<Icons.Chart size={20} />}
            title="No assessment breakdown"
            text="SDU reports only the final grade for this course. Save your syllabus weights in the What-if Planner and they will appear here."
          />
        ) : (
          <>
            <div className="viz-root">
              <h3 className="section-title" style={{ marginBottom: 4 }}>How the final grade is weighted</h3>
              {BREAKDOWN_SOURCE_NOTES[source] && (
                <p className="breakdown-source">{label && <b>{label}. </b>}{BREAKDOWN_SOURCE_NOTES[source]}</p>
              )}
              <WeightBar parts={parts} />
              <ul className="weight-legend">
                {parts.map((p, i) => (
                  <li key={p.name}><i className={`series-${(i % SERIES_SLOTS) + 1}`} />{p.name} <b>{pct(p.weight)}%</b></li>
                ))}
              </ul>
            </div>
            <table className="breakdown-table">
              <thead>
                <tr><th>Assessment</th><th>Weight</th><th>Score</th><th>Adds to final</th></tr>
              </thead>
              <tbody>
                {parts.map(p => (
                  <tr key={p.name}>
                    <td>{p.name}</td>
                    <td>{pct(p.weight)}%</td>
                    <td>{scoreOf(p) != null ? `${scoreOf(p)}%` : '—'}</td>
                    <td>{scoreOf(p) != null ? `${Math.round(scoreOf(p) * p.weight * 10) / 10} pts` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <CourseNote key={courseKey(course)} userId={userId} course={course} />
      </div>
    </Modal>
  )
}

function GpaTrendCard({ transcript }) {
  const [scale, setScale] = useState('semesters')
  const semesters = useMemo(() => semesterSeries(transcript), [transcript])
  const years = useMemo(() => yearSeries(transcript).map(y => ({
    ...y,
    name: y.provisional ? `${y.name} (provisional)` : y.name,
  })), [transcript])
  const cumulative = useMemo(() => calcGPA(transcript), [transcript])
  const data = scale === 'years' ? years : semesters
  const hasGpa = data.some(d => d.gpa != null)

  return (
    <article className="card grades-card">
      <header className="card-head">
        <h2>GPA history</h2>
        <Segmented
          label="Trend scale"
          options={[{ id: 'semesters', label: 'Semesters' }, { id: 'years', label: 'Years' }]}
          value={scale}
          onChange={setScale}
        />
      </header>
      <p className="muted" style={{ margin: '0 0 12px' }}>
        {scale === 'years'
          ? 'Year GPA is weighted by ECTS across all graded courses in that academic year.'
          : 'Semester GPA is weighted by ECTS. Semesters without grades stay in place as gaps.'}
      </p>
      {hasGpa ? (
        <div className="grades-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 12, right: 28, left: -24, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} interval={0} padding={{ left: 12, right: 12 }} />
              <YAxis domain={[0, 4]} ticks={[0, 1, 2, 3, 4]} stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip content={<CustomChartTooltip />} />
              <Line type="monotone" dataKey="gpa" connectNulls={false} stroke="var(--accent)" strokeWidth={2.5} dot={{ r: 4, fill: 'var(--accent)' }} activeDot={{ r: 6 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState title="No graded semesters yet" />
      )}
      <footer className="grades-foot">
        <span>Cumulative GPA</span>
        <strong className="tabular">{cumulative == null ? '—' : cumulative.toFixed(2)}</strong>
        <span className="muted">Across all graded courses, weighted by ECTS.</span>
      </footer>
    </article>
  )
}

function DegreeProgressCard({ transcript }) {
  const g = useMemo(() => graduationProgress(transcript), [transcript])
  const share = value => `${Math.min(100, (value / g.required) * 100)}%`

  return (
    <article className="card grades-card">
      <header className="card-head">
        <h2>Graduation progress</h2>
        <span className="muted tabular">{g.required} ECTS required</span>
      </header>
      <div className="grad-hero">
        <div className="metric-value">{g.progressPct}%</div>
        <span className="muted">graduation complete</span>
      </div>
      <div style={{ marginTop: 12 }}><ProgressBar pct={g.progressPct} label="Graduation progress" /></div>
      <div className="grad-stats">
        <div className="grad-stat"><span className="muted">Completed credits</span><strong className="tabular">{g.completed} ECTS</strong></div>
        <div className="grad-stat"><span className="muted">Credits in progress</span><strong className="tabular">{g.inProgress} ECTS</strong></div>
        <div className="grad-stat"><span className="muted">Remaining credits</span><strong className="tabular">{g.remaining} ECTS</strong></div>
      </div>
      <div className="grad-projection">
        <div className="grad-projection-head">
          <span>After completing current courses</span>
          <strong className="tabular">{g.projectedPct}%</strong>
        </div>
        <div className="grad-stack" role="img" aria-label={`Completed ${g.completed}, in progress ${g.inProgress}, remaining ${g.projectedRemaining} ECTS`}>
          <span className="grad-seg grad-seg-done" style={{ width: share(g.completed) }} />
          <span className="grad-seg grad-seg-progress" style={{ width: share(g.inProgress) }} />
        </div>
        <p className="muted tabular" style={{ margin: '8px 0 0' }}>
          {g.projectedRemaining} ECTS remaining after current courses
        </p>
      </div>
    </article>
  )
}

function forecastNote(f, minCompletion) {
  if (f.status === 'predicted') return `${f.completion}% graded · likely ${f.low}–${f.high}%`
  if (f.status === 'final') return 'All coursework graded'
  return `${f.completion}% graded · forecast from ${minCompletion}%`
}

function ForecastSection({ token, onOpenWhatIf }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!token) return
    let active = true
    api('/api/student/forecast?semester=spring-2026', token)
      .then(d => { if (active) setData(d) })
      .catch(() => { if (active) setData(null) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token])

  if (loading) return <PageLoader label="Loading grade forecasts…" />

  const items = data?.items || []
  const forecastable = items.filter(i => i.forecast.status !== 'no_breakdown')
  const withoutBreakdown = items.length - forecastable.length

  if (!items.length) {
    return (
      <article className="card">
        <EmptyState
          icon={<Icons.TrendingUp size={20} />}
          title="No active grade forecasts"
          text="Forecasts appear once this term's courses have assessment breakdowns."
          action={onOpenWhatIf && (
            <button type="button" className="btn-primary btn-sm" onClick={() => onOpenWhatIf(null)}>
              Open What-if Planner
            </button>
          )}
        />
      </article>
    )
  }

  const hasPredicted = forecastable.some(i => i.forecast.status === 'predicted')

  return (
    <article className="card card-flush">
      <header className="group-head">
        <h2>Final grade forecast</h2>
        <span>{hasPredicted ? 'This term · 95% confidence range' : 'This term · final graded scores'}</span>
      </header>
      {forecastable.length ? (
        <ul className="course-list">
          {forecastable.map(i => {
            const f = i.forecast
            const shown = f.status === 'predicted' || f.status === 'final'
            return (
              <li key={i.code + i.course} className="course-row">
                <div className="course-main">
                  <b>{i.course}</b>
                  <span>{forecastNote(f, data.min_completion)}</span>
                </div>
                {shown ? (
                  <>
                    <span className="course-score">{formatScore(f.predicted_score)}</span>
                    <span className={`grade tint-${gradeTone(f.letter)}`}>{f.letter}</span>
                  </>
                ) : (
                  <span className="grade grade-wide tint-neutral">Not yet</span>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState
          icon={<Icons.Sliders size={20} />}
          title="Assessment breakdowns needed"
          text={`${withoutBreakdown} ${withoutBreakdown === 1 ? 'course has' : 'courses have'} only a running total from SDU. Add syllabus weights in the What-if Planner to unlock forecasts.`}
          action={onOpenWhatIf && (
            <button type="button" className="btn-primary btn-sm" onClick={() => onOpenWhatIf(null)}>
              Open What-if Planner
            </button>
          )}
        />
      )}
      {forecastable.length > 0 && withoutBreakdown > 0 && (
        <p className="forecast-foot">
          {withoutBreakdown} {withoutBreakdown === 1 ? 'course has' : 'courses have'} only a running total from SDU.{' '}
          {onOpenWhatIf ? (
            <button type="button" className="link-btn" onClick={() => onOpenWhatIf(null)}>
              Add syllabus weights in What-if Planner
            </button>
          ) : (
            'Enter the assessment breakdown in the What-if Planner to see a forecast.'
          )}
        </p>
      )}
    </article>
  )
}

export function GradesPage({ sduData, sduLoading, sduStatus, onConnect, token, userId, initialSemester, onOpenWhatIf }) {
  const [semester, setSemester] = useState(initialSemester != null ? String(initialSemester) : null)
  const [view, setView] = useState('courses') // 'courses' | 'history' | 'forecasts'
  const [breakdownFor, setBreakdownFor] = useState(null)
  const [pins, togglePinned] = usePins(userId)
  const transcript = sduData.transcript || []

  const groups = useMemo(() => {
    const bySem = {}
    transcript.forEach(c => {
      const key = c.semester != null ? String(c.semester) : '—'
      if (!bySem[key]) bySem[key] = []
      bySem[key].push(c)
    })
    return Object.keys(bySem)
      .sort((a, b) => (a === '—') - (b === '—') || Number(a) - Number(b))
      .map(key => {
        const courses = bySem[key]
        const gpa = calcGPA(courses)
        return {
          key,
          name: key === '—' ? 'Other' : `Sem ${key}`,
          courses,
          gpa: gpa != null ? Math.round(gpa * 100) / 100 : null,
          credits: courses.reduce((sum, c) => sum + ectsOf(c), 0),
        }
      })
  }, [transcript])

  if (!sduStatus?.connected) return <SduOnboardCard onConnect={onConnect} />
  if (sduLoading && !transcript.length) return <PageLoader label="Loading grades…" />

  const gpa = calcGPA(transcript)
  const credits = calcCompletedCredits(transcript)
  const passedCount = transcript.filter(c => c.passed === true).length
  const inProgressCount = transcript.filter(isInProgress).length
  const failedCount = transcript.filter(isFailed).length
  const latest = [...groups].reverse().find(g => g.key !== '—')
  const selected = semester ?? latest?.key ?? 'all'
  const visible = selected === 'all' ? groups : groups.filter(g => g.key === selected)

  const exportCSV = () => {
    if (!transcript.length) return
    const headers = ['Semester', 'Course Code', 'Course Name', 'ECTS', 'Grade (%)', 'Letter Grade', 'Grade Point', 'Status']
    const rows = transcript.map(c => [
      c.semester ?? '',
      `"${c.course_code ?? ''}"`,
      `"${c.course_name ?? ''}"`,
      ectsOf(c),
      c.grade_percent ?? c.grade ?? '',
      `"${c.letter_grade ?? ''}"`,
      c.grade_point != null && !Number.isNaN(Number(c.grade_point)) ? Number(c.grade_point).toFixed(2) : (c.grade_point ?? ''),
      c.passed ? 'Passed' : 'Unpassed',
    ])
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
    const link = document.createElement('a')
    link.setAttribute('href', encodeURI(csvContent))
    link.setAttribute('download', `SDU_Transcript_${sduData.profile?.student_id || 'student'}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="page page-fade">
      <KpiBand weighted compact label="Transcript summary">
        <KpiCell
          lead
          label="Cumulative GPA"
          value={gpa != null ? gpa.toFixed(2) : '—'}
          unit="/ 4.00"
          foot={<span className="muted">Weighted by ECTS credits</span>}
        />
        <KpiCell
          label="Completed credits"
          value={credits}
          unit={`/ ${DEGREE_CREDITS} ECTS`}
          foot={<span className="muted">{Math.min(100, Math.round((credits / DEGREE_CREDITS) * 1000) / 10)}% of degree</span>}
        />
        <KpiCell
          label="Courses passed"
          value={passedCount}
          unit={failedCount ? `/ ${passedCount + failedCount}` : 'courses'}
          foot={
            inProgressCount > 0 ? (
              <span className="muted">{inProgressCount} in progress</span>
            ) : failedCount > 0 ? (
              <Status tone="danger">{failedCount} not passed</Status>
            ) : (
              <Status tone="success">All graded courses passed</Status>
            )
          }
        />
      </KpiBand>

      <div className="tabs-row">
        <Tabs
          label="Grades section"
          value={view}
          onChange={setView}
          options={[
            { id: 'courses', label: 'Courses' },
            { id: 'history', label: 'GPA History & Graduation' },
            { id: 'forecasts', label: 'Grade Forecasts' },
          ]}
        />
        <div className="toolbar-end">
          {view === 'courses' && groups.length > 1 && (
            <SemesterPicker
              align="right"
              value={selected}
              onChange={setSemester}
              options={[
                { value: 'all', label: 'All semesters' },
                ...[...groups].reverse().map(g => ({ value: g.key, label: g.name.replace('Sem', 'Semester') })),
              ]}
            />
          )}
          {onOpenWhatIf && (
            <button type="button" className="btn-ghost btn-sm" onClick={() => onOpenWhatIf(null)}>
              <Icons.Sliders size={14} /> What-if Planner
            </button>
          )}
          <button type="button" className="btn-ghost btn-sm" onClick={exportCSV} disabled={!transcript.length}>
            <Icons.Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      <div role="tabpanel">
      {view === 'history' ? (
        <div className="grades-history">
          <GpaTrendCard transcript={transcript} />
          <DegreeProgressCard transcript={transcript} />
        </div>
      ) : view === 'forecasts' ? (
        <ForecastSection token={token} onOpenWhatIf={onOpenWhatIf} />
      ) : !visible.length ? (
        <div className="sheet">
          <EmptyState icon={<Icons.Book size={20} />} title="No courses yet" text="Your transcript will appear after the first SDU sync." />
        </div>
      ) : (
        <div className="page" style={{ gap: 22 }}>
        {visible.map(g => (
          <section key={g.key} className="section-open">
            <header className="section-head">
              <h2>{g.name.replace('Sem', 'Semester')}</h2>
              <span className="section-head-meta tabular">{g.gpa != null ? `GPA ${g.gpa.toFixed(2)} · ` : ''}{g.credits} ECTS · Click any course for breakdown & notes</span>
            </header>
            <div className="sheet">
              <div className="table-wrap teacher-table-desktop">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: 44 }} aria-label="Pin" />
                      <th>Course</th>
                      <th className="col-num">ECTS</th>
                      <th>Status</th>
                      <th className="col-num">Score</th>
                      <th className="col-num">Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderByPins(g.courses, pins).map((c, idx) => {
                      const score = c.grade_percent ?? c.grade
                      const pinned = pins.includes(courseKey(c))
                      const inProg = isInProgress(c)
                      const failed = isFailed(c)
                      return (
                        <tr
                          key={`${courseKey(c)}-${idx}`}
                          className={`row-clickable${pinned ? ' course-row-pinned' : ''}`}
                          tabIndex={0}
                          onClick={() => setBreakdownFor(c)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setBreakdownFor(c)
                            }
                          }}
                          title="View grade breakdown and course notes"
                        >
                          <td style={{ paddingRight: 4 }}>
                            <PinToggle pinned={pinned} courseName={c.course_name} onToggle={() => togglePinned(courseKey(c))} />
                          </td>
                          <td>
                            <div className="course-main">
                              <b>{courseTitle(c.course_name, c.course_code)}</b>
                              <span>{c.course_code}</span>
                            </div>
                          </td>
                          <td className="col-num text-sec">{ectsOf(c)}</td>
                          <td>
                            {inProg ? (
                              <Status tone="accent">In progress</Status>
                            ) : failed ? (
                              <Status tone="danger">Not passed</Status>
                            ) : (
                              <span className="muted" style={{ fontSize: 12.5 }}>Completed</span>
                            )}
                          </td>
                          <td className="col-num">
                            {inProg ? <span className="muted">—</span> : <b>{formatScore(score)}</b>}
                          </td>
                          <td className="col-num">
                            {inProg ? (
                              <span className="grade grade-wide tint-neutral">IP</span>
                            ) : (
                              <span className={`grade tint-${gradeTone(c.letter_grade)}`}>{c.letter_grade || '—'}</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <ul className="course-list teacher-cards-mobile">
                {orderByPins(g.courses, pins).map((c, idx) => {
                  const score = c.grade_percent ?? c.grade
                  const pinned = pins.includes(courseKey(c))
                  return (
                    <li
                      key={`${courseKey(c)}-${idx}`}
                      className={`course-row course-row-pinnable course-row-clickable${pinned ? ' course-row-pinned' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => setBreakdownFor(c)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setBreakdownFor(c)
                        }
                      }}
                    >
                      <PinToggle pinned={pinned} courseName={c.course_name} onToggle={() => togglePinned(courseKey(c))} />
                      <div className="course-main">
                        <b>{courseTitle(c.course_name, c.course_code)}</b>
                        <span>
                          {c.course_code} · {ectsOf(c)} ECTS
                          {isFailed(c) && <span className="tone-danger"> · Not passed</span>}
                        </span>
                      </div>
                      {isInProgress(c) ? (
                        <span className="grade grade-wide tint-neutral">In progress</span>
                      ) : (
                        <>
                          <span className="course-score">{formatScore(score)}</span>
                          <span className={`grade tint-${gradeTone(c.letter_grade)}`}>{c.letter_grade || '—'}</span>
                        </>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>
        ))}
        </div>
      )}
      </div>

      {breakdownFor && (
        <BreakdownModal
          token={token}
          userId={userId}
          course={breakdownFor}
          onClose={() => setBreakdownFor(null)}
          onOpenWhatIf={onOpenWhatIf}
        />
      )}
    </div>
  )
}
