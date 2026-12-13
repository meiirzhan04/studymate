import React, { useEffect, useState } from 'react'
import { api } from '../../services/api.js'
import { currentTermCourses } from '../../utils/academics.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { EmptyState, Pill } from '../../components/ui/Primitives.jsx'

const DEFAULT_WHATIF_ROWS = [
  { name: 'Midterm', weight: 30, score: '' },
  { name: 'Endterm', weight: 30, score: '' },
  { name: 'Final exam', weight: 40, score: '' },
]
const MAX_WHATIF_ROWS = 12

const WHATIF_SOURCE_HINTS = {
  saved: 'Loaded from your last saved scenario for this course (synced with Goals).',
  sdu: 'Loaded from your SDU course grades and weights.',
  syllabus: 'Weights from the official course syllabus. Enter scores you already have; edit if your section differs.',
  default: 'SDU shares only the final course grade, so these are typical starting weights. Edit them to match your syllabus.',
}

// Components without a score are the ones to solve for; if every one is empty (or none is), the last one
const unscored = rows => {
  const missing = rows.map((r, i) => (r.score === '' ? i : -1)).filter(i => i >= 0)
  if (!missing.length || missing.length === rows.length) return [rows.length - 1]
  return missing
}

const joinNames = names => (names.length <= 1 ? names[0] || '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

const isFullWeight = total => Math.abs(total - 100) < 0.5

function WhatIfRows({ rows, solving, onToggle, onChange, onRemove }) {
  return (
    <div className="whatif-grid" role="group" aria-label="Assessment components">
      <span className="whatif-grid-head" title="Components to solve for: tick one or several">Solve</span>
      <span className="whatif-grid-head">Component</span>
      <span className="whatif-grid-head">Weight %</span>
      <span className="whatif-grid-head">Your score %</span>
      <span />
      {rows.map((r, i) => {
        const isSolving = solving.includes(i)
        return (
          <React.Fragment key={i}>
            <input
              type="checkbox"
              checked={isSolving}
              onChange={() => onToggle(i)}
              disabled={isSolving && solving.length === 1}
              aria-label={`Solve for ${r.name || 'this component'}`}
            />
            <input className="input" value={r.name} maxLength={100} onChange={e => onChange(i, 'name', e.target.value)} aria-label="Component name" />
            <input className="input tabular" type="number" min={0} max={100} step="any" value={r.weight} onChange={e => onChange(i, 'weight', e.target.value)} aria-label="Weight percent" />
            <input
              className="input tabular"
              type="number"
              min={0}
              max={100}
              step="any"
              value={isSolving ? '' : r.score}
              placeholder={isSolving ? '?' : '—'}
              disabled={isSolving}
              onChange={e => onChange(i, 'score', e.target.value)}
              aria-label="Your score percent"
            />
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => onRemove(i)} disabled={rows.length <= 2} aria-label={`Remove ${r.name}`}>
              <Icons.Close size={14} />
            </button>
          </React.Fragment>
        )
      })}
    </div>
  )
}

export function WhatIfPage({ token, transcript = [], initialCourse = null }) {
  const [fetchedCourses, setFetchedCourses] = useState([])
  const [courseCode, setCourseCode] = useState(initialCourse?.code || '')
  const [rows, setRows] = useState(DEFAULT_WHATIF_ROWS)
  const [solving, setSolving] = useState([DEFAULT_WHATIF_ROWS.length - 1])
  const [source, setSource] = useState('default')
  const [sourceLabel, setSourceLabel] = useState(null)
  const [target, setTarget] = useState(initialCourse?.target ?? 85)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadingComp, setLoadingComp] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (initialCourse?.code) setCourseCode(initialCourse.code)
    if (initialCourse?.target != null) setTarget(initialCourse.target)
  }, [initialCourse])

  const transcriptCourses = currentTermCourses(transcript)
  const listed = transcriptCourses.length ? transcriptCourses : fetchedCourses
  const courses = initialCourse && !listed.some(c => c.code === initialCourse.code)
    ? [{ code: initialCourse.code, course: initialCourse.course, score: initialCourse.score ?? null }, ...listed]
    : listed
  const courseCodes = courses.map(c => c.code).join('|')

  useEffect(() => {
    if (transcriptCourses.length || !token) return
    api('/api/student/grades?semester=spring-2026', token)
      .then(d => setFetchedCourses((d?.items || []).map(c => ({ code: c.code, course: c.course, score: c.score }))))
      .catch(e => setErr(e.message))
  }, [transcriptCourses.length, token])

  useEffect(() => {
    const codes = courseCodes ? courseCodes.split('|') : []
    if (!codes.includes(courseCode)) setCourseCode(codes[0] ?? '')
  }, [courseCodes, courseCode])

  useEffect(() => {
    if (!courseCode || !token) return
    let active = true
    const applyTemplate = (list, nextSource, nextLabel) => {
      if (!active) return
      setRows(list)
      setSolving(unscored(list))
      setSource(nextSource)
      setSourceLabel(nextLabel)
    }
    setLoadingComp(true); setResult(null); setErr('')
    const courseName = courses.find(c => c.code === courseCode)?.course || ''
    api(`/api/student/grades/whatif/template?course_code=${encodeURIComponent(courseCode)}&course=${encodeURIComponent(courseName)}`, token)
      .then(d => {
        const list = (d.components || []).map(c => ({
          name: c.name,
          weight: Math.round(c.weight * 1000) / 10,
          score: c.score ?? '',
        }))
        if (list.length < 2) return applyTemplate(DEFAULT_WHATIF_ROWS, 'default', null)
        applyTemplate(list, d.source, d.label)
      })
      .catch(() => applyTemplate(DEFAULT_WHATIF_ROWS, 'default', null))
      .finally(() => { if (active) setLoadingComp(false) })
    return () => { active = false }
  }, [courseCode, token])

  const weightTotal = rows.reduce((sum, r) => sum + (Number(r.weight) || 0), 0)
  const rowsValid = rows.every((r, i) => {
    const weight = Number(r.weight)
    const score = Number(r.score)
    const scoreOk = solving.includes(i) || r.score === '' || (score >= 0 && score <= 100)
    return r.name.trim() && weight > 0 && weight <= 100 && scoreOk
  })
  const targetOk = target !== '' && Number(target) >= 0 && Number(target) <= 100
  const canCalculate = !loading && !loadingComp && rowsValid && targetOk && isFullWeight(weightTotal) && Boolean(courseCode)

  const updateRow = (index, field, value) => {
    setRows(prev => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)))
    setResult(null)
  }
  const addRow = () => {
    setRows(prev => [...prev, { name: `Component ${prev.length + 1}`, weight: 0, score: '' }])
    setResult(null)
  }
  const removeRow = index => {
    setRows(prev => prev.filter((_, i) => i !== index))
    setSolving(prev => {
      const next = prev.filter(i => i !== index).map(i => (i > index ? i - 1 : i))
      return next.length ? next : [0]
    })
    setResult(null)
  }
  const toggleSolve = index => {
    setSolving(prev => (prev.includes(index) ? (prev.length > 1 ? prev.filter(i => i !== index) : prev) : [...prev, index].sort((a, b) => a - b)))
    setResult(null)
  }

  const calculate = async e => {
    e?.preventDefault()
    if (!canCalculate) return
    setLoading(true); setErr(''); setResult(null)
    try {
      const r = await api('/api/student/grades/whatif', token, {
        method: 'POST',
        body: JSON.stringify({
          course_code: courseCode,
          target_score: Number(target),
          component_names: solving.map(i => rows[i].name.trim()),
          components: rows.map((row, i) => ({
            name: row.name.trim(),
            weight: Number(row.weight) / 100,
            score: solving.includes(i) || row.score === '' ? null : Number(row.score),
          })),
        }),
      })
      setResult(r)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setLoading(false)
    }
  }

  const resetToSdu = async () => {
    if (!courseCode || !token) return
    setLoadingComp(true); setResult(null); setErr('')
    const courseName = courses.find(c => c.code === courseCode)?.course || ''
    try {
      const d = await api(`/api/student/grades/whatif/template?course_code=${encodeURIComponent(courseCode)}&course=${encodeURIComponent(courseName)}&ignore_saved=true`, token)
      const list = (d.components || []).map(c => ({
        name: c.name,
        weight: Math.round(c.weight * 1000) / 10,
        score: c.score ?? '',
      }))
      if (list.length >= 2) {
        setRows(list)
        setSolving(unscored(list))
        setSource(d.source)
        setSourceLabel(d.label)
        await api('/api/student/grades/whatif/template', token, {
          method: 'PUT',
          body: JSON.stringify({
            course_code: courseCode,
            components: list.map(r => ({ name: r.name.trim(), weight: Number(r.weight) / 100, score: r.score === '' ? null : Number(r.score) })),
          }),
        })
      }
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setLoadingComp(false)
    }
  }

  const activeCourseObj = courses.find(c => c.code === courseCode)
  const solvingRows = solving.map(i => rows[i]).filter(Boolean)
  const solvingWeight = Math.round(solvingRows.reduce((sum, r) => sum + (Number(r.weight) || 0), 0) * 10) / 10

  return (
    <div className="page page-fade">
      <form className="split-wide" onSubmit={calculate}>
        <div className="card form-stack">
          <header className="card-head" style={{ marginBottom: 4 }}>
            <div>
              <h2>Assessment weights & scores</h2>
              <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                Tick one or more assessments to solve for, fill in the scores you already have, and check that weights total 100%.
              </p>
            </div>
          </header>

          {courses.length ? (
            <label>
              Course
              <select className="select select-block" value={courseCode} onChange={e => setCourseCode(e.target.value)}>
                {courses.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.course} {c.score != null ? `(${c.score}%)` : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <EmptyState
              icon={<Icons.Book size={20} />}
              title="No courses for the current term yet"
              text="Connect and sync your SDU account to load your active courses."
            />
          )}

          {loadingComp && <div className="muted" style={{ fontSize: 13 }}>Loading assessment components…</div>}

          {courses.length > 0 && !loadingComp && (
            <>
              <WhatIfRows
                rows={rows}
                solving={solving}
                onToggle={toggleSolve}
                onChange={updateRow}
                onRemove={removeRow}
              />
              <div className="whatif-meta">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn-ghost btn-sm" onClick={addRow} disabled={rows.length >= MAX_WHATIF_ROWS}>
                    + Add component
                  </button>
                  {source === 'saved' && (
                    <button type="button" className="link-btn" onClick={resetToSdu} disabled={loading || loadingComp}>
                      Reset to SDU grades
                    </button>
                  )}
                </div>
                <span className={isFullWeight(weightTotal) && rowsValid ? 'tabular' : 'whatif-warn tabular'}>
                  {rowsValid
                    ? `Weights total ${weightTotal}%${isFullWeight(weightTotal) ? '' : ' — must equal 100%'}`
                    : 'Each weight must be 1–100%, scores 0–100%'}
                </span>
              </div>
              {WHATIF_SOURCE_HINTS[source] && (
                <details className="disclosure-quiet">
                  <summary>
                    <span>About syllabus weights{sourceLabel ? ` · ${sourceLabel}` : ''}</span>
                    <Icons.ChevronDown size={14} className="disclosure-chevron" />
                  </summary>
                  <div className="disclosure-quiet-body">{WHATIF_SOURCE_HINTS[source]}</div>
                </details>
              )}
            </>
          )}
        </div>

        <aside className="rail-panel form-stack">
          <header className="section-head" style={{ marginBottom: 4 }}>
            <h2>Target & outcome</h2>
            {activeCourseObj?.code && <code className="course-code">{activeCourseObj.code}</code>}
          </header>

          <label>
            Target final score (0–100%)
            <input
              className="input tabular"
              type="number"
              min={0}
              max={100}
              step="any"
              value={target}
              onChange={e => { setTarget(e.target.value); setResult(null) }}
            />
          </label>

          {!loadingComp && solvingRows.length > 0 && (
            <p className="muted" style={{ fontSize: 12.5 }}>
              Solving for <strong style={{ color: 'var(--text-primary)' }}>{joinNames(solvingRows.map(r => r.name || 'component'))}</strong>{' '}
              ({solvingWeight}% weight{solvingRows.length > 1 ? ' in total, same score on each' : ''}) to reach{' '}
              <strong className="tabular" style={{ color: 'var(--text-primary)' }}>{target || 0}%</strong>.
            </p>
          )}

          <button type="submit" className="btn-primary btn-block" disabled={!canCalculate}>
            <Icons.Sliders size={15} /> {loading ? 'Calculating…' : 'Calculate required score'}
          </button>

          {err && <div className="alert-box alert-danger">{err}</div>}

          {result ? (() => {
            const needed = result.needed_score ?? result.required_score
            return (
              <div className={`whatif-result ${result.feasible ? 'feasible' : 'infeasible'}`} role="status" aria-live="polite">
                <div className="whatif-result-top">
                  {needed != null && Number.isFinite(Number(needed)) && (
                    <span className={`whatif-result-score ${result.feasible ? 'tone-success' : 'tone-danger'}`}>
                      {Number(needed).toFixed(1)}%
                      {(result.components?.length ?? 0) > 1 && <small className="whatif-result-each"> on each</small>}
                    </span>
                  )}
                  <Pill tone={result.feasible ? 'success' : 'danger'}>
                    {result.feasible ? 'Achievable' : 'Exceeds 100%'}
                  </Pill>
                </div>
                <div>
                  <b>{result.message}</b>
                  <p>
                    {result.feasible
                      ? 'Your scenario has been saved and synced with Goals and Grades.'
                      : 'Consider adjusting your target score or checking your syllabus weights.'}
                  </p>
                </div>
              </div>
            )
          })() : (
            <p className="footnote">
              Results appear here and automatically sync your syllabus breakdown with Goals and Grades.
            </p>
          )}
        </aside>
      </form>
    </div>
  )
}
