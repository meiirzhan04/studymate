import React, { useEffect, useRef, useState } from 'react'
import { api } from '../../services/api.js'
import { STATUS_LABEL, STATUS_TONE, checkTarget, reachLine, serverFieldErrors, simulateCourse } from '../../goals.js'
import { formatScore } from '../../utils/academics.js'
import { fmtNum, numberOrNull } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { AcademicPageHeader, EmptyState, KpiBand, KpiCell, PageLoader, ProgressBar, Status } from '../../components/ui/Primitives.jsx'

const GPA_GOAL_RANGE = { min: 1, max: 4, step: 0.01 }
const ATTENDANCE_GOAL_RANGE = { min: 50, max: 100, step: 0.1 }

const DEFAULT_WHATIF_ROWS = [
  { name: 'Midterm', weight: 30, score: '' },
  { name: 'Endterm', weight: 30, score: '' },
  { name: 'Final exam', weight: 40, score: '' },
]

const COURSE_WHATIF_SOURCES = {
  saved: 'Your saved what-if scenario (synced with What-if Planner).',
  sdu: 'Your grades from SDU. Type expected scores for remaining assessments.',
  grades: 'Your recorded grades. Type expected scores for remaining assessments.',
  syllabus: 'Weights from the course syllabus; enter your scores.',
  default: 'SDU provides no breakdown for this course — edit these typical weights to match your syllabus.',
}

export function GoalStatus({ status }) {
  if (!status) return null
  return <Status tone={STATUS_TONE[status] || 'neutral'}>{STATUS_LABEL[status] || status}</Status>
}

function GoalMetric({ label, current, target, status, maximum, unit = '', decimals = 0, lead }) {
  const scale = value => Math.max(0, Math.min(100, value / maximum * 100))
  const format = value => value == null ? '—' : `${unit ? fmtNum(value, decimals) : Number(value).toFixed(decimals)}${unit}`
  return (
    <KpiCell
      lead={lead}
      label={label}
      value={format(current)}
      unit={target == null ? undefined : `/ ${format(target)} target`}
      foot={
        <>
          {current != null && target != null && (
            <div className="goal-target-meter">
              <ProgressBar pct={scale(current)} label={`${label} on a ${maximum}${unit} scale`} />
              <i aria-hidden="true" style={{ left: `${scale(target)}%` }} />
            </div>
          )}
          {target != null ? <GoalStatus status={status || 'insufficient_data'} /> :
            <span className="muted">{current == null ? 'Current result unavailable · no target' : 'No target set'}</span>}
        </>
      }
    />
  )
}

function goalForm(goal) {
  return {
    gpa: goal?.target_gpa ?? '',
    attendance: goal?.target_attendance ?? '',
    courses: Object.fromEntries(Object.entries(goal?.course_targets || {}).map(([k, v]) => [k, String(v)])),
  }
}

function TargetFeedback({ id, check, reach, serverError, unit = '%', decimals = 1, onApply }) {
  const impossible = serverError || check.state === 'impossible'
  const suggested = serverError?.suggested ?? check.suggested
  return (
    <div className="goal-feedback" id={id} aria-live="polite">
      {impossible ? (
        <span className="goal-error">
          {serverError?.message || 'Not achievable: this is above the maximum you can still reach.'}
          {suggested != null && (
            <button type="button" className="link-btn" onClick={() => onApply(suggested)}>
              Use {fmtNum(suggested, decimals)}{unit}
            </button>
          )}
        </span>
      ) : check.state === 'invalid' ? (
        <span className="goal-error">Enter a number in the allowed range.</span>
      ) : check.state === 'unverified' && reach?.known && reach.bound_only ? (
        <span className="muted">Within the theoretical maximum; unable to verify goal feasibility yet.</span>
      ) : null}
      <span className="muted">{reachLine(reach, unit, decimals)}</span>
    </div>
  )
}

function CourseWhatIf({ course, token, onOpenFull }) {
  const ev = course.evaluation || {}
  const real = course.breakdown || []
  const weightsLocked = real.length > 0
  const toRows = list => list.map(a => ({
    name: a.name,
    weight: Math.round(Number(a.weight) * (Number(a.weight) <= 1 ? 1000 : 10)) / 10,
    score: a.score ?? '',
  }))
  const [rows, setRows] = useState(null)
  const [source, setSource] = useState(null)
  const [note, setNote] = useState({ text: '', tone: 'success' })
  const [busy, setBusy] = useState(false)

  const load = () => {
    api(`/api/student/grades/whatif/template?course_code=${encodeURIComponent(course.code)}&course=${encodeURIComponent(course.course)}`, token)
      .then(d => {
        const list = toRows(d.components || [])
        const matches = !weightsLocked || (list.length === real.length && list.every((r, i) => r.name === real[i].name))
        if (list.length && matches) { setRows(list); setSource(d.source) } else { setRows(toRows(real)); setSource('sdu') }
      })
      .catch(() => { setRows(weightsLocked ? toRows(real) : DEFAULT_WHATIF_ROWS); setSource(weightsLocked ? 'sdu' : 'default') })
  }

  const update = (i, field, value) => {
    setNote({ text: '' })
    setRows(prev => prev.map((r, j) => (j === i ? { ...r, [field]: value } : r)))
  }

  const useReal = () => {
    setNote({ text: '' })
    setRows(weightsLocked ? toRows(real) : rows.map(r => ({ ...r, score: '' })))
    setSource(weightsLocked ? course.breakdown_source : source)
  }

  const save = async () => {
    setBusy(true)
    try {
      await api('/api/student/grades/whatif/template', token, {
        method: 'PUT',
        body: JSON.stringify({
          course_code: course.code,
          components: rows.map(r => ({ name: r.name.trim(), weight: Number(r.weight) / 100, score: r.score === '' ? null : Number(r.score) })),
        }),
      })
      setSource('saved')
      setNote({ text: 'Saved to your What-if Planner.', tone: 'success' })
    } catch (e) {
      setNote({ text: e.message, tone: 'danger' })
    } finally {
      setBusy(false)
    }
  }

  const sim = rows ? simulateCourse(rows, course.target) : null
  const realScore = name => real.find(a => a.name === name)?.score

  return (
    <details className="goal-details" onToggle={e => { if (e.currentTarget.open && !rows) load() }}>
      <summary>Quick what-if breakdown</summary>
      <div className="goal-math goal-whatif">
        {!rows ? <p className="muted">Loading course breakdown…</p> : (
          <>
            <p className="muted">{COURSE_WHATIF_SOURCES[source] || COURSE_WHATIF_SOURCES.default}</p>
            <div className="whatif-mini-head" aria-hidden="true"><span>Assessment</span><span>Weight</span><span>Score</span></div>
            <ul className="whatif-mini">
              {rows.map((r, i) => {
                const actual = realScore(r.name)
                const isReal = actual != null && String(actual) === String(r.score)
                return (
                  <li key={i}>
                    <span className="whatif-mini-name">{r.name}{isReal && <small className="tag tag-success">graded</small>}</span>
                    {weightsLocked
                      ? <span className="whatif-mini-weight">{fmtNum(r.weight)}%</span>
                      : <input className="input" type="number" min={0} max={100} step={1} value={r.weight} aria-label={`${r.name} weight, %`} onChange={e => update(i, 'weight', e.target.value)} />}
                    <input className="input" type="number" min={0} max={100} step={0.1} value={r.score} placeholder="—" aria-label={`${r.name} score`} onChange={e => update(i, 'score', e.target.value)} />
                  </li>
                )
              })}
            </ul>
            <p className="whatif-mini-result" aria-live="polite">
              {sim.state === 'weights' && <span className="goal-error">Weights add up to {fmtNum(sim.totalWeight)}%, not 100%.</span>}
              {sim.state === 'scores' && <span className="goal-error">Scores must be between 0 and 100.</span>}
              {sim.state === 'total' && (
                <>With these scores: <b>{fmtNum(sim.total)}% · {sim.letter} ({sim.gp.toFixed(2)})</b>
                  {course.target != null && (sim.reaches
                    ? <span className="tone-success"> · reaches your {fmtNum(course.target)}% target</span>
                    : <span className="tone-danger"> · {fmtNum(course.target - sim.total)} below your {fmtNum(course.target)}% target</span>)}
                </>
              )}
              {sim.state === 'partial' && (
                <>So far <b>{fmtNum(sim.earned)} pts</b>, at most <b>{fmtNum(sim.max)}%</b>.
                  {sim.need && (sim.need.possible
                    ? <> You need <b>{fmtNum(sim.need.score)}</b> on {sim.need.name} for {fmtNum(course.target)}%.</>
                    : <span className="tone-danger"> {fmtNum(course.target)}% is out of reach with these scores.</span>)}
                  {!sim.need && ' Fill in every score to see the final grade.'}
                </>
              )}
            </p>
            <div className="whatif-mini-actions">
              <button type="button" className="link-btn" onClick={useReal}>{weightsLocked ? 'Use my real grades' : 'Clear scores'}</button>
              <button type="button" className="link-btn" onClick={save} disabled={busy || sim.state === 'weights' || sim.state === 'scores'}>
                {busy ? 'Saving…' : 'Save scenario'}
              </button>
              <button type="button" className="link-btn" onClick={() => onOpenFull({ code: course.code, course: course.course, score: course.score, target: course.target })}>
                Open in What-if Planner
              </button>
              {note.text && <span className={`tone-${note.tone}`}>{note.text}</span>}
            </div>
            {ev.known && (
              <p className="muted">
                Real grades: {fmtNum(ev.earned)} pts from {ev.completion}% graded; maximum achievable {fmtNum(ev.maximum)}%. Scenarios never alter official grades.
              </p>
            )}
          </>
        )}
      </div>
    </details>
  )
}

function CourseTargetField({ course, value, onChange, serverError, token, onOpenWhatIf }) {
  const ev = course.evaluation || {}
  const reach = ev.known ? ev : { known: false, missing: ['assessment weights and grades'] }
  const feedbackId = 'goal-course-feedback'
  return (
    <>
      <GoalTargetField id="goal-course-target" label="Target grade, %" value={value}
        range={{ min: 0, max: 100, step: 0.1 }} reach={reach} serverError={serverError}
        onChange={value => onChange(course.code, value)} feedbackId={feedbackId} />
      {course.target != null && ev.known && ev.message && <p className="goal-required">{ev.message}</p>}
      <CourseWhatIf key={course.code} course={course} token={token} onOpenFull={onOpenWhatIf} />
    </>
  )
}

function GoalTargetField({ id, label, value, range, reach, serverError, unit = '%', decimals = 1, onChange, feedbackId = `${id}-feedback` }) {
  const check = checkTarget(value, reach, range)
  const invalid = Boolean(serverError) || ['invalid', 'impossible'].includes(check.state)
  return (
    <div className="goal-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className={`input${invalid ? ' input-invalid' : ''}`} type="number" inputMode="decimal"
        min={range.min} max={range.max} step={range.step} placeholder="No target"
        value={value ?? ''} aria-invalid={invalid} aria-describedby={feedbackId}
        onChange={e => onChange(e.target.value)} />
      <TargetFeedback id={feedbackId} check={check} reach={reach} serverError={serverError}
        unit={unit} decimals={decimals} onApply={value => onChange(String(value))} />
    </div>
  )
}

function AttendanceRecovery({ attendance }) {
  const rows = (attendance.courses || []).filter(c => c.known)
  if (!rows.length) return null
  return (
    <details className="disclosure-panel">
      <summary>
        <span>Attendance recovery calculator ({rows.length} {rows.length === 1 ? 'course' : 'courses'})</span>
        <Icons.ChevronDown size={16} className="disclosure-chevron" />
      </summary>
      <div className="disclosure-body">
        <ul className="goal-math-list" style={{ marginTop: 6 }}>
          {rows.map(c => (
            <li key={c.code || c.course}>
              <span>
                <b style={{ display: 'block', color: 'var(--text-primary)' }}>{c.course}</b>
                <small className="muted">
                  {fmtNum(c.current)}% now · max {fmtNum(c.maximum)}% · {c.remaining} of {c.hours} class hours left
                  {c.limit_buffer >= 0 && c.remaining > 0 ? ` · ${c.limit_buffer} more absences before SDU limit` : ''}
                </small>
              </span>
              <span className="goal-recovery-side">
                {c.target != null && <GoalStatus status={c.status} />}
                {c.target != null && c.status !== 'unachievable' && c.remaining > 0 && (
                  <small className="muted">attend ≥ {c.must_attend} · can miss {c.affordable}</small>
                )}
              </span>
            </li>
          ))}
        </ul>
        <p className="footnote" style={{ marginTop: 10 }}>
          SDU counts absence against every scheduled hour, and excused hours are not absences. &ldquo;Can miss&rdquo; shows how many more hours keep the course at your target.
        </p>
      </div>
    </details>
  )
}

function GpaPlan({ plan, onApply }) {
  if (!plan || !plan.status) return null
  if (plan.status !== 'planned') return plan.status === 'unachievable' ? null : <p className="muted goal-hint">{plan.message}</p>
  const open = plan.courses.filter(c => !c.fixed)
  return (
    <details className="disclosure-quiet">
      <summary>
        <span>Suggested grades to reach {Number(plan.target).toFixed(2)} GPA</span>
        <Icons.ChevronDown size={14} className="disclosure-chevron" />
      </summary>
      <div className="goal-plan" style={{ marginTop: 8 }}>
        <div className="goal-plan-head">
          <b>Recommended minimum grades</b>
          <button type="button" className="link-btn" onClick={() => onApply(open)}>Apply as course targets</button>
        </div>
        <ul className="goal-math-list">
          {plan.courses.map(c => (
            <li key={c.code}>
              <span>{c.course}<small className="muted"> · {fmtNum(c.credits)} ECTS</small></span>
              <b>
                {c.fixed ? `${c.letter} · final` : `${c.letter} · ${fmtNum(c.min_score)}%+`}
                {c.required_average != null && c.required_average !== c.min_score && (
                  <small className="muted"> (avg {fmtNum(c.required_average)}% on remaining)</small>
                )}
              </b>
            </li>
          ))}
        </ul>
        <p className="muted">{plan.message} Higher letters go where they are easiest to reach from existing grades.</p>
      </div>
    </details>
  )
}

const COURSE_GOAL_PRIORITY = { unachievable: 0, behind: 1, insufficient_data: 2, on_track: 3, ahead: 4, achieved: 5 }

function CourseTargets({ courses, onEdit }) {
  const ordered = [...courses].sort((a, b) =>
    (COURSE_GOAL_PRIORITY[a.evaluation?.status] ?? 6) - (COURSE_GOAL_PRIORITY[b.evaluation?.status] ?? 6)
    || a.course.localeCompare(b.course))
  const configured = courses.filter(c => c.target != null).length

  return (
    <section className="section-open">
      <header className="section-head">
        <h2>Course targets</h2>
        <span className="section-head-meta">{configured} of {courses.length} set</span>
      </header>
      <div className="sheet">
        {courses.length ? (
          <>
            <div className="academic-ledger-head goal-ledger" aria-hidden="true">
              <span>Course</span><span>Current</span><span>Target</span><span>Remaining work</span><span>Status</span><span />
            </div>
            <ul className="academic-ledger-list">
              {ordered.map(c => {
                const ev = c.evaluation || {}
                const work = ev.required_average != null
                  ? `${fmtNum(ev.required_average)}% ${ev.remaining?.length === 1 ? 'needed' : 'avg. needed'}`
                  : ev.status === 'unachievable' && ev.maximum != null ? `${fmtNum(ev.maximum)}% maximum` : '—'
                return (
                  <li className="goal-ledger academic-ledger-row" key={c.code}>
                    <div className="academic-course"><b>{c.course}</b>{!/^SDU-\d+$/.test(c.code) && <small>{c.code}</small>}</div>
                    <div><span className="academic-mobile-label">Current</span><b>{formatScore(c.score ?? ev.current_form)}</b></div>
                    <div><span className="academic-mobile-label">Target</span><b>{c.target == null ? '—' : formatScore(c.target)}</b></div>
                    <div className="goal-ledger-work">
                      <span className="academic-mobile-label">Remaining work</span>
                      <span className="muted">{work}</span>
                    </div>
                    <div className="goal-ledger-status">{c.target == null ? <span className="muted">No target</span>
                      : <GoalStatus status={ev.status || 'insufficient_data'} />}</div>
                    <button type="button" className="link-btn goal-ledger-edit" aria-label={`Edit target for ${c.course}`}
                      onClick={() => onEdit(c.code)}>Edit <Icons.ChevronRight size={14} /></button>
                  </li>
                )
              })}
            </ul>
          </>
        ) : <EmptyState icon={<Icons.Award size={20} />} title="No courses this term"
          text="Course targets appear after your courses are synced." />}
      </div>
    </section>
  )
}

export function GoalsPage({ token, onOpenWhatIf, syncVersion }) {
  const [data, setData] = useState(null)
  const [editor, setEditor] = useState(null)
  const [form, setForm] = useState(() => goalForm(null))
  const [err, setErr] = useState('')
  const [notice, setNotice] = useState('')
  const [serverErrors, setServerErrors] = useState(() => serverFieldErrors(null))
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [loadedPlan, setLoadedPlan] = useState(null)
  const editorRef = useRef(null)
  const editing = editor != null
  const plan = loadedPlan?.target === Number(form.gpa) ? loadedPlan.data : null

  useEffect(() => {
    if (editing) editorRef.current?.focus()
  }, [editing])

  useEffect(() => {
    let active = true
    api('/api/student/goals', token)
      .then(d => { if (active) { setData(d); setErr('') } })
      .catch(e => { if (active) setErr(e.message) })
    return () => { active = false }
  }, [token, syncVersion])

  useEffect(() => {
    const target = Number(form.gpa)
    if (editor !== 'overall' || !Number.isFinite(target) || target < GPA_GOAL_RANGE.min || target > GPA_GOAL_RANGE.max) return
    let active = true
    const timer = setTimeout(() => {
      api(`/api/student/goals/plan?target_gpa=${target}`, token)
        .then(p => { if (active) setLoadedPlan({ target, data: p }) })
        .catch(() => {})
    }, 350)
    return () => { active = false; clearTimeout(timer) }
  }, [editor, form.gpa, token])

  if (!data) return (
    <div className="page academic-page">
      <AcademicPageHeader title="Goals" />
      {err ? <div role="alert" className="alert-box alert-danger">{err}</div> : <PageLoader label="Loading your goals…" />}
    </div>
  )

  const tracking = data.tracking || {}
  const courses = tracking.courses || []
  const gpa = tracking.gpa || {}
  const attendance = tracking.attendance || {}
  const gpaReach = tracking.gpa_options?.cumulative
  const attReach = attendance.bound_only
    ? { known: true, bound_only: true, max_exact: attendance.max_exact, maximum: attendance.maximum }
    : attendance
  const invalid = (value, reach, range) => ['invalid', 'impossible'].includes(checkTarget(value, reach, range).state)
  const editingCourse = courses.find(c => c.code === editor)
  const recommendations = (tracking.recommendations || []).slice(0, 2)
  const attention = (tracking.alerts || []).find(a => a.tone === 'danger' || a.tone === 'warning')

  const startEdit = (section = 'overall', suggestions = []) => {
    const next = goalForm(data.goal)
    for (const row of suggestions) next.courses[row.code] = String(row.min_score)
    setForm(next)
    setErr('')
    setNotice(suggestions.length ? 'Suggested grades applied to the draft. Save to add them to your targets.' : '')
    setServerErrors(serverFieldErrors(null))
    setSaved(false)
    setEditor(section)
  }

  const closeEdit = () => {
    setEditor(null)
    setErr('')
    setNotice('')
  }

  const setField = (key, value) => {
    setForm(prev => ({ ...prev, [key]: value }))
    setServerErrors(prev => ({ ...prev, [key]: null }))
  }

  const setCourse = (code, value) => {
    setForm(prev => ({ ...prev, courses: { ...prev.courses, [code]: value } }))
    setServerErrors(prev => ({ ...prev, courses: { ...prev.courses, [code]: null } }))
  }

  const applyPlan = rows => {
    if (!rows.length) return
    if (!editor) {
      startEdit(rows[0].code, rows)
      return
    }
    for (const row of rows) setCourse(row.code, String(row.min_score))
    setNotice('Suggested grades applied to the draft. Save to add them to your targets.')
    setEditor(rows[0].code)
  }

  const save = async e => {
    e.preventDefault()
    if (busy) return
    const invalidOverall = invalid(form.gpa, gpaReach, GPA_GOAL_RANGE) ||
      invalid(form.attendance, attReach, ATTENDANCE_GOAL_RANGE)
    const invalidCourse = courses.find(c => invalid(form.courses[c.code], c.evaluation))
    if (invalidOverall || invalidCourse) {
      setEditor(invalidOverall ? 'overall' : invalidCourse.code)
      setNotice('Correct the marked target before saving.')
      return
    }
    setBusy(true); setErr(''); setNotice('')
    const currentCodes = new Set(courses.map(c => c.code))
    const courseTargets = Object.fromEntries(
      Object.entries(form.courses).filter(([k, v]) => v !== '' && currentCodes.has(k)).map(([k, v]) => [k, Number(v)])
    )
    try {
      const result = await api('/api/student/goals', token, {
        method: 'PUT',
        body: JSON.stringify({
          target_gpa: numberOrNull(form.gpa),
          target_attendance: numberOrNull(form.attendance),
          course_targets: courseTargets,
          gpa_basis: 'cumulative',
        }),
      })
      setData(result)
      setSaved(true)
      closeEdit()
    } catch (error) {
      const detail = error.body?.detail
      if (error.status === 422 && detail?.errors) {
        if (detail.goals) setData(detail.goals)
        const fields = serverFieldErrors(detail)
        setServerErrors(fields)
        setEditor(fields.gpa || fields.attendance ? 'overall' : Object.keys(fields.courses)[0] || editor)
        setNotice(detail.message)
      } else {
        setErr(error.message)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page academic-page page-fade">
      <AcademicPageHeader title="Goals" subtitle={editor ? 'Update your GPA, attendance, or course targets' : 'Track your progress toward the targets you set'}>
        {editor ? <button type="button" className="btn-ghost btn-sm" onClick={closeEdit} disabled={busy}>
          Overview
        </button> : <button type="button" className="btn-primary btn-sm" onClick={() => startEdit()}>
          <Icons.Target size={16} /> Edit targets
        </button>}
      </AcademicPageHeader>

      {editor ? (
        <form className="sheet academic-goal-editor" onSubmit={save} noValidate>
          <fieldset disabled={busy}>
            <label className="goal-field">
              <span>Target to edit</span>
              <select ref={editorRef} className="select" value={editor} onChange={e => setEditor(e.target.value)}>
                <option value="overall">GPA &amp; attendance</option>
                {courses.map(c => <option key={c.code} value={c.code}>{c.course}</option>)}
              </select>
            </label>
            {editingCourse ? (
              <CourseTargetField course={editingCourse} value={form.courses[editingCourse.code]}
                serverError={serverErrors.courses[editingCourse.code]} onChange={setCourse}
                token={token} onOpenWhatIf={onOpenWhatIf} />
            ) : (
              <>
                <div className="goal-fields">
                  <GoalTargetField id="goal-gpa" label="Target cumulative GPA" value={form.gpa} range={GPA_GOAL_RANGE}
                    reach={gpaReach} serverError={serverErrors.gpa} unit="" decimals={2} onChange={v => setField('gpa', v)} />
                  <GoalTargetField id="goal-attendance" label="Target attendance, %" value={form.attendance} range={ATTENDANCE_GOAL_RANGE}
                    reach={attReach} serverError={serverErrors.attendance} onChange={v => setField('attendance', v)} />
                </div>
                <GpaPlan plan={plan} onApply={applyPlan} />
              </>
            )}
          </fieldset>
          {notice && <p className="academic-notice tone-warning" role="status">{notice}</p>}
          {err && <p className="academic-notice tone-danger" role="alert">{err}</p>}
          <div className="goal-actions">
            <button type="button" className="btn-ghost" onClick={closeEdit} disabled={busy}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save goals'}</button>
          </div>
        </form>
      ) : (
        <>
          {saved && <p role="status" className="academic-notice tone-success"><Icons.CheckCircle size={17} /> Goals saved</p>}
          {err && <p role="alert" className="academic-notice tone-danger">{err}</p>}
          <KpiBand compact columns={2} label="Semester targets">
            <GoalMetric lead label="Cumulative GPA" current={gpa.current} target={gpa.target}
              status={gpa.status} maximum={4} decimals={2} />
            <GoalMetric label="Attendance" current={attendance.current ?? attendance.official} target={attendance.target}
              status={attendance.status} maximum={100} unit="%" decimals={1} />
          </KpiBand>

          <CourseTargets courses={courses} onEdit={startEdit} />

          {(attention || recommendations.length > 0) && (
            <section className="section-open">
              <header className="section-head"><h2>Next steps</h2></header>
              {attention && <p className={`academic-notice tone-${attention.tone}`}>
                <Icons.AlertTriangle size={17} /><span><b>{attention.title}</b> · {attention.detail}</span>
              </p>}
              {recommendations.length > 0 && <ul className="goal-next-steps">{recommendations.map(r => <li key={r}>{r}</li>)}</ul>}
            </section>
          )}

          <details className="sheet academic-disclosure goal-tools">
            <summary><span>Planning tools</span><Icons.ChevronDown size={15} className="academic-chevron" /></summary>
            <div className="goal-tools-body">
              {gpa.pace && <p className="muted">{gpa.pace}</p>}
              <GpaPlan plan={tracking.gpa_plan} onApply={applyPlan} />
              <AttendanceRecovery attendance={attendance} />
              <button type="button" className="link-btn" onClick={() => onOpenWhatIf(null)}>
                <Icons.Sliders size={15} /> Open What-if Planner <Icons.ArrowRight size={14} />
              </button>
            </div>
          </details>
        </>
      )}
    </div>
  )
}
