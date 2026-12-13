import React, { useState } from 'react'
import { UNKNOWN_DAY, classLocation, classTimes, findNextClass, getDayOrder, mergeBlocks, sortSchedule } from '../../schedule.js'
import { DAY_NAMES, DAY_SHORT, courseTitle, lessonType, teacherName } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { EmptyState, PageLoader, Segmented } from '../../components/ui/Primitives.jsx'
import { SduOnboardCard } from '../auth/SduOnboardCard.jsx'

function ScheduleIssue({ issue, onRetry }) {
  const since = issue.since
    ? new Date(issue.since).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : null
  return (
    <div className="alert-box alert-warning" role="status">
      <Icons.AlertTriangle size={16} />
      <span>
        {issue.stale
          ? `Couldn't refresh from SDU, showing the schedule from ${since || 'your last sync'}.`
          : "Couldn't refresh from SDU, showing the schedule loaded earlier."}
        {issue.message ? ` ${issue.message}` : ''}
      </span>
      <button type="button" className="link-btn" onClick={onRetry}>Try again</button>
    </div>
  )
}

export function SchedulePage({ sduData, sduLoading, sduStatus, onConnect, onRetry }) {
  const [selectedDay, setSelectedDay] = useState(null)
  const [viewMode, setViewMode] = useState('day') // 'day' | 'week'

  if (!sduStatus?.connected) return <SduOnboardCard onConnect={onConnect} />

  const schedule = sduData.schedule || []
  const issue = sduData.scheduleIssue
  if (sduLoading && !schedule.length) return <PageLoader label="Loading schedule…" />

  if (!schedule.length && issue) {
    return (
      <div className="page page-fade">
        <article className="card">
          <EmptyState
            icon={<Icons.Calendar size={20} />}
            title="Couldn't load your schedule"
            text={`SDU did not return your classes this time. ${issue.message || ''}`.trim()}
            action={<button type="button" className="btn-primary" onClick={onRetry}>Try again</button>}
          />
        </article>
      </div>
    )
  }

  const sorted = sortSchedule(schedule)
  const unscheduled = sorted.filter(s => getDayOrder(s) === UNKNOWN_DAY)
  const nextInfo = findNextClass(schedule)
  const now = new Date()
  const today = now.getDay() || 7
  const nowMins = now.getHours() * 60 + now.getMinutes()
  const toMins = str => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(str || ''))
    return m ? Number(m[1]) * 60 + Number(m[2]) : null
  }
  const isLiveBlock = (d, s) => {
    if (d !== today) return false
    const start = toMins(s._start)
    const end = toMins(s._end)
    return start != null && end != null && nowMins >= start && nowMins <= end
  }

  const counts = {}
  const blocksByDay = {}
  ;[1, 2, 3, 4, 5, 6, 7].forEach(d => {
    const b = mergeBlocks(sorted.filter(s => getDayOrder(s) === d))
    blocksByDay[d] = b
    counts[d] = b.length
  })

  const days = counts[7]
    ? [1, 2, 3, 4, 5, 6, 7]
    : counts[6]
      ? [1, 2, 3, 4, 5, 6]
      : [1, 2, 3, 4, 5]
  const dayTabDays = counts[7] || today === 7 ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6]
  const defaultDay = counts[today] ? today : (nextInfo?.course ? getDayOrder(nextInfo.course) : 1)
  const day = selectedDay ?? defaultDay
  const blocks = blocksByDay[day] || []
  const countLabel = n => (n ? `${n} class${n > 1 ? 'es' : ''}` : 'Free')
  const weekClass = days.length === 5 ? 'week-board-5' : days.length === 7 ? 'week-board-7' : ''

  return (
    <div className="page page-fade">
      {issue && <ScheduleIssue issue={issue} onRetry={onRetry} />}

      <div className="toolbar">
        <Segmented
          label="Schedule view"
          options={[{ id: 'day', label: 'Day view' }, { id: 'week', label: 'Week overview' }]}
          value={viewMode}
          onChange={setViewMode}
        />
        {viewMode === 'day' && day !== today && (
          <button type="button" className="btn-ghost btn-sm" onClick={() => setSelectedDay(today)}>
            Jump to Today ({DAY_SHORT[today]})
          </button>
        )}
      </div>

      {viewMode === 'day' ? (
        <>
          <div className="day-strip" role="tablist" aria-label="Day of week">
            {dayTabDays.map(d => (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={day === d}
                className={`day-tab ${day === d ? 'active' : ''}`}
                onClick={() => setSelectedDay(d)}
              >
                <span>{DAY_SHORT[d]}{d === today && <i className="today-dot" title="Today" />}</span>
                <small>{d === today ? `Today · ${countLabel(counts[d]).toLowerCase()}` : countLabel(counts[d])}</small>
              </button>
            ))}
          </div>

          <section className="section-open">
            <header className="section-head">
              <h2>{DAY_NAMES[day]}{day === today ? ' · Today' : ''}</h2>
              <span className="section-head-meta">{countLabel(blocks.length)}</span>
            </header>
            <div className="sheet">
              {blocks.length ? (
                <ol className="timeline">
                  {blocks.map((s, idx) => {
                    const isNow = isLiveBlock(day, s)
                    const isNext = !isNow && s._parts.includes(nextInfo?.course)
                    return (
                      <li key={idx} className={`timeline-row ${isNow || isNext ? 'is-next' : ''}`}>
                        <div className="timeline-time">
                          <b>{s._start || 'TBD'}</b>
                          {s._end && <span>{s._end}</span>}
                        </div>
                        <div className="timeline-spine" aria-hidden="true">
                          <span className="timeline-node" />
                        </div>
                        <div className="timeline-body">
                          <h3>
                            {courseTitle(s.course_name, s.course_code)}
                            {isNow && <span className="tag tag-success">In progress</span>}
                            {isNext && <span className="tag tag-accent">Next</span>}
                            {s.is_online && <span className="tag">Online</span>}
                          </h3>
                          <p>
                            {!s.is_online || classLocation(s) !== 'Online' ? `${classLocation(s)} · ` : ''}{lessonType(s.lesson_type)}
                            {s._parts.length > 1 ? ` · ${s._parts.length} periods` : ''}
                            {s.teacher ? ` · ${teacherName(s.teacher)}` : ''}
                          </p>
                        </div>
                        <code className="course-code">{s.course_code}</code>
                      </li>
                    )
                  })}
                </ol>
              ) : (
                <EmptyState icon={<Icons.Calendar size={20} />} title={`No classes on ${DAY_NAMES[day]}`} text="Enjoy the free time." />
              )}
            </div>
          </section>
        </>
      ) : (
        <section className={`week-board ${weekClass}`} aria-label="Weekly class timetable">
          {days.map(d => {
            const dayBlocks = blocksByDay[d] || []
            return (
              <div key={d} className="week-col">
                <header className={`week-day-head ${d === today ? 'is-today' : ''}`}>
                  <span>{DAY_SHORT[d]}{d === today ? ' · Today' : ''}</span>
                  <span className="muted tabular" style={{ fontWeight: 500, fontSize: 11.5 }}>{dayBlocks.length || '—'}</span>
                </header>
                {dayBlocks.length ? (
                  <ul className="week-day-list">
                    {dayBlocks.map((s, idx) => {
                      const isNow = isLiveBlock(d, s)
                      const isNext = !isNow && s._parts.includes(nextInfo?.course)
                      return (
                        <li key={idx} className={`week-day-item ${isNow ? 'is-now' : isNext ? 'is-next' : ''}`}>
                          <div className="week-day-time">
                            <span>{s._start || 'TBD'}{s._end ? `–${s._end}` : ''}</span>
                            {isNow && <span className="tag tag-success">Now</span>}
                            {isNext && <span className="tag tag-accent">Next</span>}
                          </div>
                          <b>{courseTitle(s.course_name, s.course_code)}</b>
                          <span>{classLocation(s)} · {lessonType(s.lesson_type)}</span>
                          {s.teacher && <span>{teacherName(s.teacher)}</span>}
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="week-day-free">Free</p>
                )}
              </div>
            )
          })}
        </section>
      )}

      {unscheduled.length > 0 && (
        <section className="section-open">
          <header className="section-head"><h2>Day not set by SDU</h2></header>
          <div className="sheet">
            <ol className="timeline">
              {unscheduled.map((s, idx) => (
                <li key={idx} className="timeline-row">
                  <div className="timeline-time"><b>{classTimes(s)[0] || 'TBD'}</b></div>
                  <div className="timeline-spine" aria-hidden="true"><span className="timeline-node" /></div>
                  <div className="timeline-body">
                    <h3>{courseTitle(s.course_name, s.course_code)}</h3>
                    <p>
                      {classLocation(s)}
                      {s.lesson_type ? ` · ${lessonType(s.lesson_type)}` : ''}
                      {s.teacher ? ` · ${teacherName(s.teacher)}` : ''}
                    </p>
                  </div>
                  <code className="course-code">{s.course_code}</code>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}
    </div>
  )
}
