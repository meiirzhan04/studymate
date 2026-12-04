/* ─── Academic Risk rules (pure, no React) ──────────────────────────────
 * Three independent tabs: grade risk, attendance risk, deadline risk.
 * Every function returns only what the records support. A missing value stays
 * missing: it is never replaced by 0, 75 or any other default.
 */

export const RISK_TABS = [
  { id: 'grades', label: 'Grade Risk' },
  { id: 'attendance', label: 'Attendance Risk' },
  { id: 'deadlines', label: 'Deadline Risk' },
]

// User-provided grade thresholds (percent)
export const GRADE_THRESHOLDS = { passing: 50, scholarship: 70, increased: 90 }
// Internal StudyMate attendance thresholds (percent of confirmed absent hours)
export const ATTENDANCE_THRESHOLDS = { watch: 23, fx: 30 }
// Percentage-point change that counts as a real trend
export const TREND_MARGIN = 5
// Fewest marked sessions a week needs before it can take part in the trend
const MIN_MARKED_PER_WEEK = 2

const num = value => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value))
const round1 = value => Math.round(value * 10) / 10

/* ─── Grade risk ─────────────────────────────────────────────────── */

/**
 * Priority of one course. `score` is the current assessment score (null = no current grade);
 * `target` is the student's saved course target; `scholarshipRelevant` is true when the student
 * has a saved GPA goal, so scholarship statuses apply.
 */
export function gradeStatus(score, target, { scholarshipRelevant = false } = {}) {
  if (score == null) return { key: 'awaiting', label: 'Awaiting current grades', tone: 'neutral', rank: 9 }
  if (score < GRADE_THRESHOLDS.passing) return { key: 'high', label: 'High priority', tone: 'danger', rank: 0 }
  if (target != null && score < target) return { key: 'below_target', label: 'Below target', tone: 'warning', rank: 1 }
  if (scholarshipRelevant && score < GRADE_THRESHOLDS.scholarship) {
    return { key: 'scholarship', label: 'Scholarship at risk', tone: 'danger', rank: 2 }
  }
  if (scholarshipRelevant && score < GRADE_THRESHOLDS.increased) {
    return { key: 'increased', label: 'Below increased target', tone: 'warning', rank: 3 }
  }
  if (score < GRADE_THRESHOLDS.increased) return { key: 'improve', label: 'Needs improvement', tone: 'warning', rank: 4 }
  return { key: 'on_track', label: 'On track', tone: 'success', rank: 5 }
}

/**
 * Grade-risk tab model from the goals tracking courses ({ course, code, score, target }).
 * Shows courses below the applicable threshold, lowest first. If none is below it, shows up to
 * two lowest courses that still need improvement. Completed courses are never passed in.
 */
export function gradeRisk(courses = [], { scholarshipRelevant = false } = {}) {
  // Only active-semester courses count: completed or previous-term entries are dropped
  const active = (courses || []).filter(c => c && (c.code || c.course) && c.completed !== true && c.status !== 'completed')
  const cards = active.map(c => {
    const score = num(c.score)
    const target = num(c.target)
    return {
      code: c.code || '',
      name: c.course || c.code,
      score,
      target,
      status: gradeStatus(score, target, { scholarshipRelevant }),
    }
  })
  const scored = cards.filter(c => c.score != null)
  const belowThreshold = scored.filter(c => c.status.rank <= 3)
  const byScore = (a, b) => a.score - b.score || a.name.localeCompare(b.name)

  let shown = []
  let mode = 'clear'
  if (belowThreshold.length) {
    shown = belowThreshold
    mode = 'attention'
  } else {
    const improve = scored.filter(c => c.status.rank === 4).sort(byScore).slice(0, 2)
    if (improve.length) {
      shown = improve
      mode = 'improve'
    }
  }
  return {
    mode,
    cards: [...shown].sort(byScore),
    total: cards.length,
<<<<<<< ours
=======
    // Courses that really are a risk. Courses without a current grade are never counted as risks
    affected: belowThreshold.length,
>>>>>>> theirs
    awaiting: cards.length - scored.length,
    counts: {
      high: scored.filter(c => c.status.key === 'high').length,
      belowTarget: scored.filter(c => c.status.key === 'below_target').length,
      scholarship: scored.filter(c => c.status.key === 'scholarship').length,
      increased: scored.filter(c => c.status.key === 'increased').length,
      atOrAboveIncreased: scored.filter(c => c.score >= GRADE_THRESHOLDS.increased).length,
      meetingTarget: scored.filter(c => c.target != null && c.score >= c.target).length,
    },
  }
}

/* ─── Attendance risk ────────────────────────────────────────────── */

/** Confirmed absence % = confirmed absent hours / total semester contact hours x 100. */
export function confirmedAbsencePct(absent, hours) {
  const a = num(absent)
  const h = num(hours)
  if (a == null || h == null || h <= 0) return null
  return round1((a / h) * 100)
}

export function attendanceStatus(pct) {
  if (pct >= ATTENDANCE_THRESHOLDS.fx) return { key: 'fx', label: 'FX limit reached', tone: 'danger', rank: 0 }
  if (pct > ATTENDANCE_THRESHOLDS.watch) return { key: 'high', label: 'High priority', tone: 'warning', rank: 1 }
  return { key: 'watch', label: 'Watch', tone: 'neutral', rank: 2 }
}

/**
 * Attendance-risk tab model from the live SDU attendance rows. Each course is judged on its own
 * hours. Above the watch threshold: all such courses, highest first. Otherwise: the two highest
 * positive absence rates. No confirmed absence at all: an empty `clear` result.
 */
export function attendanceRisk(rows = []) {
  const courses = (rows || []).map(row => {
    const hours = num(row.hours)
    const absent = num(row.absent ?? row.absent_hours)
    const pct = confirmedAbsencePct(absent, hours)
    return {
      code: row.course_code || '',
      name: row.lesson || row.course_name || row.course_code || 'Course',
      hours,
      absent,
      pct,
    }
  }).filter(c => c.pct != null)

  const desc = (a, b) => b.pct - a.pct || a.name.localeCompare(b.name)
  const over = courses.filter(c => c.pct > ATTENDANCE_THRESHOLDS.watch).sort(desc)
  let shown = []
  let mode = 'clear'
  if (over.length) {
    shown = over
    mode = 'attention'
  } else {
    const top = courses.filter(c => c.pct > 0).sort(desc).slice(0, 2)
    if (top.length) {
      shown = top
      mode = 'watch'
    }
  }
  return {
    mode,
    cards: shown.map(c => ({ ...c, status: attendanceStatus(c.pct) })),
    total: courses.length,
    counts: {
      fx: courses.filter(c => c.pct >= ATTENDANCE_THRESHOLDS.fx).length,
      high: courses.filter(c => c.pct > ATTENDANCE_THRESHOLDS.watch && c.pct < ATTENDANCE_THRESHOLDS.fx).length,
      withinWatch: courses.filter(c => c.pct <= ATTENDANCE_THRESHOLDS.watch).length,
    },
  }
}

/* ─── Attendance trend (last three completed weeks) ──────────────── */

const isoDay = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const mondayOf = day => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7))

/**
 * Weekly absence trend. Uses only dated present/absent marks: unmarked, upcoming and excused
 * sessions are left out. Returns null (hide the block) unless each of the three completed weeks
 * has enough marked sessions.
 */
<<<<<<< ours
export function attendanceTrend(rows = [], today = new Date()) {
  const marks = []
  for (const row of rows || []) {
    for (const s of row?.sessions || []) {
      if (typeof s?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && (s.status === 'present' || s.status === 'absent')) {
        marks.push(s)
      }
    }
  }
  const thisMonday = mondayOf(isoDay(today))
  const weeks = [21, 14, 7].map(back => {
    const start = addDays(thisMonday, -back)
    const end = addDays(start, 7)
    const inWeek = marks.filter(m => m.date >= start && m.date < end)
    const absent = inWeek.filter(m => m.status === 'absent').length
    return { start, marked: inWeek.length, pct: inWeek.length ? round1((absent / inWeek.length) * 100) : null }
  })
  if (weeks.some(w => w.marked < MIN_MARKED_PER_WEEK)) return null
  const [oldest, middle, latest] = weeks.map(w => w.pct)
  const delta = round1(latest - (oldest + middle) / 2)
  const trend = delta > TREND_MARGIN ? 'increasing' : delta < -TREND_MARGIN ? 'improving' : 'stable'
  return { trend, delta, weeks }
=======
export const ABSENCE_PERIODS = [
  { id: '3w', label: '3 weeks', weeks: 3 },
  { id: '1m', label: '1 month', weeks: 4 },
  { id: 'semester', label: 'Semester', weeks: null },
]

const sessionMarks = row => (row?.sessions || []).filter(s =>
  typeof s?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date)
  && ['present', 'absent', 'permitted'].includes(s.status))

const courseId = row => row?.course_code || row?.lesson || row?.course_name || 'course'

/** Courses that can be picked in the absence trend: every row that has at least one evaluated session. */
export function absenceCourseOptions(rows = []) {
  return (rows || [])
    .filter(row => sessionMarks(row).length > 0)
    .map(row => ({ id: courseId(row), label: row.course_name || row.lesson || row.course_code || 'Course', code: row.course_code || '' }))
}

/**
 * Weekly absence rate from real session marks. Weekly rate = absent sessions / evaluated sessions × 100.
 * Evaluated = present, absent or permitted (excused). Pending and upcoming hours are left out.
 * Overall view adds counts across courses; it never averages percentages.
 * A week with no evaluated sessions, or (in the overall view) where a course has too few marks,
 * is a gap, never a zero. Returns null when fewer than two weeks are reliable, so the chart is hidden.
 */
export function absenceTrend(rows = [], { period = '3w', courseId: selected = 'all', today = new Date() } = {}) {
  const chosen = (rows || []).filter(row => selected === 'all' || courseId(row) === selected)
  const marks = chosen.map(row => ({ id: courseId(row), marks: sessionMarks(row) })).filter(c => c.marks.length)
  const latestMark = marks.flatMap(c => c.marks.map(m => m.date)).sort().at(-1) || null
  const thisMonday = mondayOf(isoDay(today))
  const periodDef = ABSENCE_PERIODS.find(p => p.id === period) || ABSENCE_PERIODS[0]

  let starts
  if (periodDef.weeks) {
    starts = Array.from({ length: periodDef.weeks }, (_, i) => addDays(thisMonday, -7 * (periodDef.weeks - i)))
  } else {
    const earliest = marks.flatMap(c => c.marks.map(m => m.date)).sort()[0]
    if (!earliest) return null
    starts = []
    for (let start = mondayOf(earliest); start < thisMonday; start = addDays(start, 7)) starts.push(start)
  }

  const weeks = starts.map(start => {
    const end = addDays(start, 7)
    const perCourse = marks.map(c => {
      const inWeek = c.marks.filter(m => m.date >= start && m.date < end)
      return { id: c.id, evaluated: inWeek.length, absent: inWeek.filter(m => m.status === 'absent').length }
    })
    const evaluated = perCourse.reduce((sum, c) => sum + c.evaluated, 0)
    const absent = perCourse.reduce((sum, c) => sum + c.absent, 0)
    // Overall: every course with marks in the period needs enough marks in this week, otherwise the week is partial
    const partial = selected === 'all' && perCourse.some(c => c.evaluated < MIN_MARKED_PER_WEEK)
    const reliable = evaluated >= MIN_MARKED_PER_WEEK && !partial
    return {
      start, end, evaluated, absent,
      pct: reliable ? round1((absent / evaluated) * 100) : null,
      partial: partial && evaluated > 0,
    }
  })

  const reliableWeeks = weeks.filter(w => w.pct != null)
  if (reliableWeeks.length < 2) return null
  const first = reliableWeeks[0].pct
  const latest = reliableWeeks[reliableWeeks.length - 1].pct
  const change = round1(latest - first)
  const trend = change > TREND_MARGIN ? 'increasing' : change < -TREND_MARGIN ? 'improving' : 'stable'
  return {
    period: periodDef.id,
    weeks,
    first: { start: reliableWeeks[0].start, pct: first },
    latest: { start: reliableWeeks[reliableWeeks.length - 1].start, pct: latest },
    change,
    trend,
    latestMark,
  }
>>>>>>> theirs
}

/* ─── Deadline risk ──────────────────────────────────────────────── */

/**
 * The nearest upcoming Moodle deadline and every assignment that shares its exact time.
 * Submitted items are dropped. An unknown submission status is kept as 'unknown', never 'overdue'.
 */
export function nearestDeadlines(upcoming = [], now = Date.now()) {
  const items = (upcoming || [])
    .filter(d => d && d.due_at && d.submitted !== true && Number.isFinite(Date.parse(d.due_at)) && Date.parse(d.due_at) >= now)
    .sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at))
  if (!items.length) return { items: [], dueAt: null, later: 0 }
  const dueAt = items[0].due_at
  const group = items.filter(d => Date.parse(d.due_at) === Date.parse(dueAt))
  return {
    dueAt,
    later: items.length - group.length,
    items: group.map(d => ({ ...d, state: d.submitted === false ? 'not_submitted' : 'unknown' })),
  }
}

/** "3 d 4 h left", "5 h left", "40 min left". */
export function remainingLabel(dueAt, now = Date.now()) {
  const ms = Date.parse(dueAt) - now
  if (!Number.isFinite(ms)) return ''
  if (ms <= 0) return 'Due now'
  const mins = Math.floor(ms / 60000)
  if (mins < 60) return `${mins} min left`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} h left`
  const days = Math.floor(hours / 24)
  const rest = hours % 24
  return rest ? `${days} d ${rest} h left` : `${days} d left`
}

/** Concise priority for one deadline: due within 24 h is high, within 72 h is soon. */
export function deadlinePriority(dueAt, now = Date.now()) {
  const hours = (Date.parse(dueAt) - now) / 3600000
  if (hours <= 24) return { key: 'high', label: 'High priority', tone: 'danger' }
  if (hours <= 72) return { key: 'soon', label: 'Due soon', tone: 'warning' }
  return { key: 'later', label: 'Upcoming', tone: 'neutral' }
}

/* ─── Data freshness ─────────────────────────────────────────────── */

/** "5 min ago", "2 h ago", "3 days ago". Null when the timestamp is missing or invalid. */
export function agoLabel(iso, now = Date.now()) {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return null
  const mins = Math.max(0, Math.floor((now - t) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'} ago`
}

/** Newest valid timestamp among real values (e.g. each attendance row's own updated_at). */
export function latestTimestamp(values = []) {
  let best = null
  for (const value of values) {
    const t = Date.parse(value)
    if (Number.isFinite(t) && (best == null || t > best.t)) best = { t, iso: value }
  }
  return best ? best.iso : null
}

/** Only the timestamps that really exist; a missing one is left out, not invented. */
export function freshnessLines({ sduSyncedAt, attendanceUpdatedAt } = {}, now = Date.now()) {
  const lines = []
  const sync = agoLabel(sduSyncedAt, now)
  const updated = agoLabel(attendanceUpdatedAt, now)
  if (sync) lines.push({ label: 'Last SDU sync', value: sync })
  if (updated) lines.push({ label: 'Attendance marks updated', value: updated })
  return lines
}

/* ─── Factors: what needs attention and what is verified safe ────── */

export function gradeFactors(model) {
  const attention = []
  const safe = []
  const c = model.counts
  if (c.high) attention.push({ tone: 'danger', text: `${c.high} ${plural(c.high, 'course')} below the 50% passing grade` })
  if (c.belowTarget) attention.push({ tone: 'warning', text: `${c.belowTarget} ${plural(c.belowTarget, 'course')} below your target grade` })
  if (c.scholarship) attention.push({ tone: 'danger', text: `${c.scholarship} ${plural(c.scholarship, 'course')} below the 70% scholarship threshold` })
  if (c.increased) attention.push({ tone: 'warning', text: `${c.increased} ${plural(c.increased, 'course')} below the 90% increased threshold` })
<<<<<<< ours
  if (model.awaiting) attention.push({ tone: 'neutral', text: `${model.awaiting} ${plural(model.awaiting, 'course')} awaiting current grades` })
=======
>>>>>>> theirs
  if (c.atOrAboveIncreased) safe.push({ tone: 'success', text: `${c.atOrAboveIncreased} ${plural(c.atOrAboveIncreased, 'course')} at 90% or above` })
  if (c.meetingTarget) safe.push({ tone: 'success', text: `${c.meetingTarget} ${plural(c.meetingTarget, 'course')} meeting your target grade` })
  return { attention, safe }
}

export function attendanceFactors(model) {
  const attention = []
  const safe = []
  const c = model.counts
  if (c.fx) attention.push({ tone: 'danger', text: `${c.fx} ${plural(c.fx, 'course')} reached the 30% FX limit` })
  if (c.high) attention.push({ tone: 'warning', text: `${c.high} ${plural(c.high, 'course')} above the 23% warning level` })
  if (!c.fx) safe.push({ tone: 'success', text: 'No confirmed FX violations' })
  if (c.withinWatch) safe.push({ tone: 'success', text: `${c.withinWatch} ${plural(c.withinWatch, 'course')} within the 23% warning level` })
  return { attention, safe }
}

export function deadlineFactors(model, now = Date.now()) {
  const attention = []
  const safe = []
  const due = model.items || []
  const soon = due.filter(d => (Date.parse(d.due_at) - now) / 3600000 <= 24)
  if (soon.length) attention.push({ tone: 'danger', text: `${soon.length} ${plural(soon.length, 'assignment')} due within 24 hours` })
  const unknown = due.filter(d => d.state === 'unknown').length
  if (unknown) attention.push({ tone: 'neutral', text: `${unknown} ${plural(unknown, 'assignment')} with unknown submission status` })
  if (!soon.length) safe.push({ tone: 'success', text: 'No assignments due within 24 hours' })
  return { attention, safe }
}

function plural(n, word) {
  return n === 1 ? word : `${word}s`
}
