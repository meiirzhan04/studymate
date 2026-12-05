import React, { useState } from 'react'
import { ALL_COURSES, courseOptions, filterDeadlines } from '../../study.js'
import { DeadlineTools, StudyChecklistCard } from '../../StudyTools.jsx'
import { latestSemester } from '../../utils/academics.js'
import { dueLabel, stripTeacher } from '../../utils/format.js'
import { Icons } from '../../components/ui/Icons.jsx'
import { EmptyState, Pill, Segmented, Status } from '../../components/ui/Primitives.jsx'

export function TasksPage({ userId, token, sduData, sduStatus, deadlines, onOpenMoodle, onConnectSdu }) {
  const [courseFilter, setCourseFilter] = useState(ALL_COURSES)
  const [deadlineFilter, setDeadlineFilter] = useState('upcoming') // 'upcoming' | 'overdue'

  const connected = !!sduStatus?.connected
  const transcript = sduData?.transcript || []
  const currentSem = latestSemester(transcript)
  const studentCourses = transcript
    .filter(c => Number(c.semester) === currentSem)
    .map(c => c.course_name)
    .filter(Boolean)

  const { data, err } = deadlines
  const upcoming = data?.upcoming || []
  const overdue = data?.overdue || []
  const deadlineCourse = d => (d.course ? stripTeacher(d.course) : d.type)
  const options = courseOptions(studentCourses, [...upcoming, ...overdue], stripTeacher)
  const activeFilter = courseFilter === ALL_COURSES || options.some(o => o.value === courseFilter)
    ? courseFilter
    : ALL_COURSES

  const filteredUpcoming = filterDeadlines(upcoming, activeFilter, stripTeacher)
  const filteredOverdue = filterDeadlines(overdue, activeFilter, stripTeacher)
  const shownList = deadlineFilter === 'overdue' ? filteredOverdue : filteredUpcoming

  const soonCutoff = Date.now() + 48 * 3600 * 1000
  const dueSoon = deadlineFilter === 'upcoming'
    ? filteredUpcoming.filter(d => new Date(d.due_at).getTime() <= soonCutoff)
    : []
  const dueLater = deadlineFilter === 'upcoming'
    ? filteredUpcoming.filter(d => new Date(d.due_at).getTime() > soonCutoff)
    : []
  const splitUpcoming = dueSoon.length > 0 && dueLater.length > 0

  const renderDeadlineRow = (d, urgent = false) => (
    <li key={d.id} className="deadline" style={{ padding: '12px 18px' }}>
      <span className={`deadline-dot ${deadlineFilter === 'overdue' || urgent ? 'deadline-dot-danger' : ''}`} />
      <div className="course-main">
        <b>{d.title}</b>
        <span>{deadlineCourse(d)}</span>
      </div>
      {deadlineFilter === 'overdue' ? (
        <Pill tone="danger">Overdue</Pill>
      ) : urgent ? (
        <Pill tone="warning">{dueLabel(d.due_at)}</Pill>
      ) : (
        <span className="deadline-when">{dueLabel(d.due_at)}</span>
      )}
    </li>
  )

  return (
    <div className="page page-fade">
      <section className="split">
        {/* Left: Moodle Deadlines Workspace */}
        <div className="section-open">
          <header className="section-head">
            <div>
              <h2>Moodle deadlines</h2>
              <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                {data?.available
                  ? `${upcoming.length} upcoming in the next 7 days · ${overdue.length} overdue`
                  : 'Connect Moodle to sync course assignment due dates'}
              </p>
            </div>
            {connected && (
              <button type="button" className="btn-ghost btn-sm" onClick={onOpenMoodle}>
                {data?.moodle_connected ? 'Moodle settings' : 'Connect Moodle'}
              </button>
            )}
          </header>

          {!connected ? (
            <div className="sheet">
              <EmptyState
                icon={<Icons.Book size={20} />}
                title="Connect SDU first"
                text="Link your SDU account to sync courses and connect Moodle deadlines."
                action={<button type="button" className="btn-primary btn-sm" onClick={onConnectSdu}>Connect SDU</button>}
              />
            </div>
          ) : err || (data && !data.available) ? (
            <div className="sheet">
              <EmptyState
                icon={<Icons.Clock size={20} />}
                title={data?.moodle_connected ? 'Moodle needs reconnection' : 'Moodle is not connected'}
                text={err || data?.reason || 'Sign in with your moodle.sdu.edu.kz account to pull upcoming and overdue deadlines.'}
                action={
                  <button type="button" className="btn-primary btn-sm" onClick={onOpenMoodle}>
                    {data?.moodle_connected ? 'Reconnect Moodle' : 'Connect Moodle'}
                  </button>
                }
              />
            </div>
          ) : !data ? (
            <div className="skeleton" style={{ height: 96 }} />
          ) : (
            <>
              <div className="toolbar" style={{ marginBottom: 12 }}>
                <Segmented
                  label="Deadline status"
                  value={deadlineFilter}
                  onChange={setDeadlineFilter}
                  options={[
                    { id: 'upcoming', label: `Upcoming (${filteredUpcoming.length})` },
                    { id: 'overdue', label: `Overdue (${filteredOverdue.length})` },
                  ]}
                />
                <DeadlineTools
                  options={options}
                  selected={activeFilter}
                  onSelect={setCourseFilter}
                  upcoming={filteredUpcoming}
                  courseLabel={deadlineCourse}
                  emptyId="tasks-deadlines-empty"
                />
              </div>

              <div className="sheet">
                {shownList.length ? (
                  splitUpcoming ? (
                    <>
                      <div className="deadline-group-head">Due within 48 hours ({dueSoon.length})</div>
                      <ul className="deadline-list">{dueSoon.map(d => renderDeadlineRow(d, true))}</ul>
                      <div className="deadline-group-head">Later this week ({dueLater.length})</div>
                      <ul className="deadline-list">{dueLater.map(d => renderDeadlineRow(d, false))}</ul>
                    </>
                  ) : (
                    <ul className="deadline-list">
                      {shownList.map(d => renderDeadlineRow(d, deadlineFilter === 'upcoming' && new Date(d.due_at).getTime() <= soonCutoff))}
                    </ul>
                  )
                ) : (
                  <p id="tasks-deadlines-empty" className="muted" style={{ padding: '24px 18px', fontSize: 13.5 }}>
                    {deadlineFilter === 'overdue'
                      ? 'No overdue assignments.'
                      : activeFilter === ALL_COURSES
                        ? 'Nothing due in the next 7 days.'
                        : `${options.find(o => o.value === activeFilter)?.label || 'This course'} has no upcoming deadlines.`}
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right: Matched Companion Personal Checklist */}
        <StudyChecklistCard userId={userId} token={token} />
      </section>
    </div>
  )
}
