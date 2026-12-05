import React, { useEffect, useId, useState } from 'react'
import { downloadDeadlinesExcel } from './deadlineExport.js'
import {
  ALL_COURSES, NOTE_LIMIT,
  addTask, editTask, deleteTask, deadlinesToCsv,
  formatTimer, idleTimer, loadNote, loadPins, loadTasks,
  pauseTimer, resetTimer, saveNote, savePins, saveTasks,
  startTimer, taskSummary, tickTimer, tasksToImport, togglePin,
} from './study.js'
import { fetchPersonalTasks, importPersonalTasks, removePersonalTask, savePersonalTask } from './personalTasks.js'

/* Personal study tools (US-27 ... US-32).
   Business logic stays in study.js; styles live in the consolidated design system. */

const getStorage = () => {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/* US-27: Personal study checklist */
export function StudyChecklistCard({ userId, token }) {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [syncError, setSyncError] = useState('')
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const [editError, setEditError] = useState('')
  const inputId = useId()

  useEffect(() => {
    if (!token) return
    let active = true
    setTasks([])
    setLoading(true)
    setSyncError('')
    setEditingId(null)
    setEditTitle('')
    setEditError('')
    setError('')
    ;(async () => {
      try {
        let server = await fetchPersonalTasks(token)
        const storage = getStorage()
        const local = loadTasks(storage, userId)
        const pending = tasksToImport(local, server)
        if (pending.length) server = await importPersonalTasks(token, pending)
        // Browser copies are cleared only after they are on the account, so a failed import loses nothing
        if (local.every(t => server.some(s => s.id === t.id))) saveTasks(storage, userId, [])
        if (active) setTasks(server)
      } catch {
        if (active) setSyncError('Your checklist could not be loaded. Try again later.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [userId, token])

  const reload = async () => {
    try {
      setTasks(await fetchPersonalTasks(token))
    } catch {
      /* keep what is shown; the error below explains the failed change */
    }
  }

  // Changes show at once; if the server refuses one, the list is reloaded from the account
  const persist = async action => {
    try {
      await action()
      setSyncError('')
    } catch {
      setSyncError('That change was not saved. Try again.')
      await reload()
    }
  }

  const submit = async e => {
    e.preventDefault()
    const result = addTask(tasks, title)
    if (result.error) {
      setError(result.error)
      return
    }
    const task = result.tasks[result.tasks.length - 1]
    setTasks(result.tasks)
    setTitle('')
    setError('')
    await persist(() => savePersonalTask(token, task.id, { title: task.title, done: false }))
  }

  const toggle = async task => {
    const done = !task.done
    setTasks(prev => prev.map(t => (t.id === task.id ? { ...t, done } : t)))
    await persist(() => savePersonalTask(token, task.id, { done }))
  }

  const startEditing = task => {
    setEditingId(task.id)
    setEditTitle(task.title)
    setEditError('')
  }

  const cancelEditing = () => {
    setEditingId(null)
    setEditTitle('')
    setEditError('')
  }

  const saveEditing = async id => {
    const result = editTask(tasks, id, editTitle)
    if (result.error) {
      setEditError(result.error)
      return
    }
    const { title: renamed } = result.tasks.find(t => t.id === id)
    setTasks(result.tasks)
    cancelEditing()
    await persist(() => savePersonalTask(token, id, { title: renamed }))
  }

  const removeTask = async id => {
    setTasks(deleteTask(tasks, id))
    if (editingId === id) cancelEditing()
    await persist(() => removePersonalTask(token, id))
  }

  const { done, total } = taskSummary(tasks)

  return (
    <section className="section-open">
      <header className="section-head">
        <div>
          <h2>Personal checklist</h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            {total > 0 ? `${done} of ${total} completed` : 'Track personal study tasks alongside Moodle'}
          </p>
        </div>
        {total > 0 && (
          <span className="count-pill" aria-label={`${done} of ${total} done`}>
            {done}/{total}
          </span>
        )}
      </header>
      <aside className="rail-panel study-card">

      <form className="study-add" onSubmit={submit} noValidate>
        <label className="sr-only" htmlFor={inputId}>New study task</label>
        <input
          id={inputId}
          className="input"
          type="text"
          value={title}
          placeholder="Add a study task…"
          maxLength={120}
          autoComplete="off"
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-error` : undefined}
          onChange={e => {
            setTitle(e.target.value)
            if (error) setError('')
          }}
        />
        <button type="submit" className="btn-primary btn-sm">Add</button>
      </form>

      {error && (
        <p id={`${inputId}-error`} className="study-error" role="alert">{error}</p>
      )}

      {syncError && (
        <p className="study-error" role="alert">{syncError}</p>
      )}

      {tasks.length === 0 ? (
        <p className="muted study-empty">{loading ? 'Loading your checklist…' : 'No personal tasks yet. Add what you want to review or finish.'}</p>
      ) : (
        <ul className="task-list study-tasks">
          {tasks.map(t => (
            <li key={t.id}>
              {editingId === t.id ? (
                <form
                  className="study-add"
                  style={{ padding: '6px 0' }}
                  onSubmit={e => { e.preventDefault(); saveEditing(t.id) }}
                  noValidate
                >
                  <input
                    className="input"
                    type="text"
                    value={editTitle}
                    maxLength={120}
                    autoFocus
                    aria-label="Edit task title"
                    aria-invalid={!!editError}
                    onChange={e => { setEditTitle(e.target.value); setEditError('') }}
                  />
                  <button type="submit" className="btn-primary btn-sm">Save</button>
                  <button type="button" className="btn-ghost btn-sm" onClick={cancelEditing}>Cancel</button>
                  {editError && <p className="study-error" role="alert">{editError}</p>}
                </form>
              ) : (
                <div className="study-task-row">
                  <label className={`task ${t.done ? 'done' : ''}`} style={{ flex: 1, minWidth: 0 }}>
                    <input
                      type="checkbox"
                      checked={t.done}
                      onChange={() => toggle(t)}
                    />
                    <span>{t.title}</span>
                  </label>
                  <div className="study-task-actions">
                    <button
                      type="button"
                      className="task-action-link"
                      onClick={() => startEditing(t)}
                      aria-label={`Edit ${t.title}`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="task-action-link danger"
                      onClick={() => removeTask(t.id)}
                      aria-label={`Delete ${t.title}`}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </aside>
    </section>
  )
}

const FOCUS_STORAGE_KEY = 'sm_focus_timer_v1'

function loadPersistedFocus() {
  const storage = getStorage()
  if (!storage) return null
  try {
    const raw = JSON.parse(storage.getItem(FOCUS_STORAGE_KEY))
    if (!raw || typeof raw !== 'object') return null
    const minutes = Number.isInteger(raw.minutes) && raw.minutes >= 1 && raw.minutes <= 180 ? raw.minutes : 25
    const mode = ['focus', 'short', 'long'].includes(raw.mode) ? raw.mode : 'focus'
    const sessions = Number.isInteger(raw.sessions) && raw.sessions >= 0 ? raw.sessions : 0
    const autoBreak = typeof raw.autoBreak === 'boolean' ? raw.autoBreak : true
    let timer = raw.timer && typeof raw.timer.remainingMs === 'number' ? raw.timer : idleTimer(minutes * 60 * 1000)
    if (timer.status === 'running') {
      timer = tickTimer(timer, Date.now())
    }
    return { minutes, mode, sessions, autoBreak, timer }
  } catch {
    return null
  }
}

/* US-29: Study focus timer (persists across route navigation) */
export function FocusTimerCard() {
  const [initial] = useState(() => loadPersistedFocus())
  const [minutes, setMinutes] = useState(initial?.minutes ?? 25)
  const [customMinutes, setCustomMinutes] = useState(String(initial?.minutes ?? 25))
  const [showCustom, setShowCustom] = useState(false)
  const [mode, setMode] = useState(initial?.mode ?? 'focus')
  const [sessions, setSessions] = useState(initial?.sessions ?? 0)
  const [autoBreak, setAutoBreak] = useState(initial?.autoBreak ?? true)
  const [message, setMessage] = useState('')
  const [timer, setTimer] = useState(() => initial?.timer ?? idleTimer())

  const { status } = timer
  const duration = mode === 'short' ? 5 : mode === 'long' ? 15 : minutes

  useEffect(() => {
    const storage = getStorage()
    if (!storage) return
    try {
      storage.setItem(FOCUS_STORAGE_KEY, JSON.stringify({ minutes, mode, sessions, autoBreak, timer }))
    } catch {}
  }, [minutes, mode, sessions, autoBreak, timer])

  useEffect(() => {
    if (timer.status !== 'running') return
    const id = setInterval(() => {
      setTimer(t => tickTimer(t, Date.now()))
    }, 250)
    return () => clearInterval(id)
  }, [timer.status])

  useEffect(() => {
    if (status !== 'done') return
    if (mode === 'focus') {
      const completed = sessions + 1
      setSessions(completed)
      setMessage('Focus session completed.')
      if (autoBreak) {
        const nextMode = completed % 4 === 0 ? 'long' : 'short'
        const breakMinutes = nextMode === 'long' ? 15 : 5
        setMode(nextMode)
        setTimer(idleTimer(breakMinutes * 60 * 1000))
      }
    } else {
      setMessage('Break completed. Ready to focus again.')
      setMode('focus')
      setTimer(idleTimer(minutes * 60 * 1000))
    }
  }, [status])

  const changeMode = nextMode => {
    setMode(nextMode)
    setMessage('')
    const nextDuration = nextMode === 'short' ? 5 : nextMode === 'long' ? 15 : minutes
    setTimer(idleTimer(nextDuration * 60 * 1000))
  }

  const changeDuration = value => {
    setMinutes(value)
    setCustomMinutes(String(value))
    setMode('focus')
    setMessage('')
    setTimer(idleTimer(value * 60 * 1000))
  }

  const applyCustomTime = e => {
    e?.preventDefault()
    const value = Number(customMinutes)
    if (!Number.isInteger(value) || value < 1 || value > 180) {
      setMessage('Enter a duration from 1 to 180 minutes.')
      return
    }
    changeDuration(value)
    setShowCustom(false)
  }

  const progress = Math.min(100, Math.max(0, (1 - timer.remainingMs / (duration * 60 * 1000)) * 100))
  const locked = status === 'running' || status === 'paused'

  return (
    <article className="card focus-timer-v2">
      <header className="card-head" style={{ marginBottom: 0 }}>
        <h2>{mode === 'focus' ? 'Focus session' : mode === 'short' ? 'Short break' : 'Long break'}</h2>
        <span className="muted tabular">{duration} min</span>
      </header>

      <div className="focus-mode-selector" role="tablist" aria-label="Timer mode">
        {[
          ['focus', 'Focus'],
          ['short', 'Short Break'],
          ['long', 'Long Break'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            className={mode === value ? 'active' : ''}
            onClick={() => changeMode(value)}
            disabled={locked}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="focus-circle-wrapper">
        <div className="focus-circle" role="timer" aria-label="Session time remaining">
          <svg viewBox="0 0 240 240" aria-hidden="true">
            <circle className="focus-circle-track" cx="120" cy="120" r="108" />
            <circle
              className="focus-circle-progress"
              cx="120"
              cy="120"
              r="108"
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={progress}
              transform="rotate(-90 120 120)"
            />
          </svg>
          <div className="focus-circle-content">
            <span className="focus-time">{formatTimer(timer.remainingMs)}</span>
            <span className="focus-circle-label">
              {status === 'paused'
                ? 'Paused'
                : status === 'done'
                  ? 'Completed'
                  : mode !== 'focus'
                    ? 'Break time'
                    : status === 'running'
                      ? 'Stay focused'
                      : 'Ready to focus'}
            </span>
          </div>
        </div>
      </div>

      <div className="timer-controls">
        {status === 'running' ? (
          <button type="button" className="btn-ghost" onClick={() => setTimer(t => pauseTimer(t, Date.now()))}>
            Pause
          </button>
        ) : status !== 'done' && (
          <button
            type="button"
            className="btn-primary"
            onClick={() => { setMessage(''); setTimer(t => startTimer(t, Date.now())) }}
          >
            {status === 'paused' ? 'Resume' : 'Start session'}
          </button>
        )}
        <button
          type="button"
          className="btn-ghost"
          onClick={() => { setTimer(resetTimer(duration * 60 * 1000)); setMessage('') }}
          disabled={status === 'idle'}
        >
          Reset
        </button>
      </div>

      {mode === 'focus' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="focus-presets">
            {[15, 25, 45, 60].map(value => (
              <button
                key={value}
                type="button"
                className={minutes === value && !showCustom ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
                onClick={() => { setShowCustom(false); changeDuration(value) }}
                disabled={locked}
              >
                {value} min
              </button>
            ))}
            <button
              type="button"
              className={showCustom || ![15, 25, 45, 60].includes(minutes) ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
              onClick={() => setShowCustom(v => !v)}
              disabled={locked}
            >
              Custom
            </button>
          </div>

          {showCustom && (
            <form className="focus-custom-time" onSubmit={applyCustomTime}>
              <input
                className="input"
                type="number"
                min="1"
                max="180"
                step="1"
                value={customMinutes}
                onChange={e => setCustomMinutes(e.target.value)}
                placeholder="Minutes"
                aria-label="Custom focus duration"
                disabled={locked}
              />
              <button type="submit" className="btn-ghost btn-sm" disabled={locked}>
                Set time
              </button>
            </form>
          )}
        </div>
      )}

      <label className="focus-auto-break">
        <input type="checkbox" checked={autoBreak} onChange={e => setAutoBreak(e.target.checked)} />
        Automatically switch to break after focus
      </label>

      <div className="focus-session-stats">
        <span>Completed focus sessions</span>
        <strong>{sessions} {sessions === 1 ? 'session' : 'sessions'}</strong>
      </div>

      {message && <p className="timer-note muted" role="status">{message}</p>}
    </article>
  )
}

/* US-28: Personal course notes */
export function CourseNote({ userId, course }) {
  const [saved, setSaved] = useState(() => loadNote(getStorage(), userId, course))
  const [text, setText] = useState(saved)
  const [failed, setFailed] = useState(false)
  const fieldId = useId()
  const dirty = text !== saved

  const save = () => {
    const ok = saveNote(getStorage(), userId, course, text)
    setFailed(!ok)
    if (ok) setSaved(text)
  }

  return (
    <section className="course-note">
      <h3 className="section-title">My course note</h3>
      <label className="sr-only" htmlFor={fieldId}>Personal note for {course.course_name}</label>
      <textarea
        id={fieldId}
        className="input textarea"
        rows={4}
        value={text}
        maxLength={NOTE_LIMIT}
        placeholder="What do you need to review for this course?"
        onChange={e => { setText(e.target.value); setFailed(false) }}
      />
      <div className="note-foot">
        <span className={`note-count ${text.length >= NOTE_LIMIT ? 'at-limit' : ''}`}>
          {text.length}/{NOTE_LIMIT}
        </span>
        <span className="note-state muted" role="status">
          {failed ? "Couldn't save in this browser." : dirty ? 'Unsaved changes' : saved ? 'Saved' : ''}
        </span>
        <button type="button" className="btn-primary btn-sm" onClick={save} disabled={!dirty}>
          Save note
        </button>
      </div>
    </section>
  )
}

/* US-30: Pin priority courses */
export function usePins(userId) {
  const [pins, setPins] = useState(() => loadPins(getStorage(), userId))
  useEffect(() => { setPins(loadPins(getStorage(), userId)) }, [userId])

  const toggle = key => {
    const next = togglePin(pins, key)
    setPins(next)
    savePins(getStorage(), userId, next)
  }
  return [pins, toggle]
}

export function PinToggle({ pinned, onToggle, courseName }) {
  const label = `${pinned ? 'Unpin' : 'Pin'} ${courseName}`
  return (
    <button
      type="button"
      className={`pin-btn ${pinned ? 'pinned' : ''}`}
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      onClick={e => { e.stopPropagation(); onToggle() }}
      onKeyDown={e => e.stopPropagation()}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill={pinned ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 17v5" />
        <path d="M9 3h6l-1 6 3 3v2H7v-2l3-3-1-6z" />
      </svg>
    </button>
  )
}

/* US-31 / US-32: Deadline filter and Excel / CSV export */
function downloadTextFile(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function DeadlineTools({ options, selected, onSelect, upcoming, courseLabel, emptyId }) {
  const nothing = upcoming.length === 0
  const selectId = useId()
  const [exportOpen, setExportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  const exportExcel = async () => {
    setExportOpen(false)
    setExporting(true)
    setExportError('')
    try {
      await downloadDeadlinesExcel(upcoming, courseLabel)
    } catch (error) {
      console.error('Excel export failed:', error)
      setExportError('Could not export Excel. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  const exportCsv = () => {
    setExportOpen(false)
    setExportError('')
    downloadTextFile('StudyMate-Upcoming-Deadlines.csv', deadlinesToCsv(upcoming, courseLabel))
  }

  return (
    <div className="deadline-tools">
      <label className="sr-only" htmlFor={selectId}>Filter deadlines by course</label>
      <select
        id={selectId}
        className="select select-sm"
        value={selected}
        onChange={e => {
          onSelect(e.target.value)
          setExportOpen(false)
          setExportError('')
        }}
      >
        <option value={ALL_COURSES}>All courses</option>
        {options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>

      <div
        className="deadline-export"
        onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setExportOpen(false) }}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            setExportOpen(false)
            e.currentTarget.querySelector('button')?.focus()
          }
        }}
      >
        <button
          type="button"
          className="deadline-export-btn"
          disabled={nothing || exporting}
          aria-expanded={exportOpen}
          aria-describedby={nothing ? emptyId : undefined}
          onClick={() => setExportOpen(v => !v)}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>{exporting ? 'Exporting…' : 'Export'}</span>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {exportOpen && (
          <div className="deadline-export-menu" role="menu">
            <button type="button" className="deadline-export-option" role="menuitem" onClick={exportExcel}>
              <span className="export-file-icon excel-icon">XLSX</span>
              <span className="export-option-text">
                <strong>Download Excel</strong>
                <small>Styled workbook (.xlsx)</small>
              </span>
            </button>
            <div className="export-divider" />
            <button type="button" className="deadline-export-option" role="menuitem" onClick={exportCsv}>
              <span className="export-file-icon csv-icon">CSV</span>
              <span className="export-option-text">
                <strong>Download CSV</strong>
                <small>Plain spreadsheet (.csv)</small>
              </span>
            </button>
          </div>
        )}
      </div>

      {exportError && <p className="study-error" role="alert">{exportError}</p>}
    </div>
  )
}
