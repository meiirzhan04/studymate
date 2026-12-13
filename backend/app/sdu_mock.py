"""
Demo SDU Platform dataset.

Used when a user explicitly chooses "Demo Student" mode (or in tests). Payload
shapes mirror the real /api/integrations/v1/{profile,schedule,transcript,
attendance,grades} responses so every feature in StudyMate renders and works
identically to a real SDU student account.

Every payload is tagged with source="demo_mock" so it can never be confused
with real university data.
"""
from __future__ import annotations

import hashlib
import os
from datetime import date, datetime, timedelta, timezone


def demo_enabled() -> bool:
    """Demo Student mode is enabled by default; set ENABLE_DEMO_MODE=0 to turn it off."""
    return os.getenv("ENABLE_DEMO_MODE", "1") != "0"


DEMO_ACCESS_TOKEN = "studymate-demo-mode"
DEMO_SCOPE = "demo"
DEMO_SOURCE = "demo_mock"

DEMO_PROFILE = {
    "student_id": "DEMO2026",
    "fullname": "Demo Student",
    "email": "demo.student@studymate.app",
    "faculty": "Engineering and Natural Sciences",
    "program": "Information Systems",
    "course_year": 3,
}

# (letter, grade_point, min_percent) — SDU 4.0 scale
_SCALE = [
    ("A", 4.00, 95), ("A-", 3.67, 90), ("B+", 3.33, 85), ("B", 3.00, 80),
    ("B-", 2.67, 75), ("C+", 2.33, 70), ("C", 2.00, 65), ("C-", 1.67, 60),
    ("D+", 1.33, 55), ("D", 1.00, 50), ("F", 0.00, 0),
]


def _letter(percent: float) -> tuple[str, float]:
    for letter, gp, minimum in _SCALE:
        if percent >= minimum:
            return letter, gp
    return "F", 0.0


# (semester, academic_year, code, name, ects, percent_or_None)
# Semesters 1-4 are completed; Semester 5 matches the current active term (including 1 IP course).
_TRANSCRIPT_ROWS = [
    (1, "2024-2025", "CSS 105", "Fundamentals of Programming", 6, 94),
    (1, "2024-2025", "MAT 101", "Calculus I", 6, 81),
    (1, "2024-2025", "INF 102", "Introduction to Information Systems", 5, 88),
    (1, "2024-2025", "HIS 101", "History of Kazakhstan", 5, 90),
    (2, "2024-2025", "CSS 106", "Object-Oriented Programming", 6, 86),
    (2, "2024-2025", "MAT 102", "Discrete Mathematics", 6, 74),
    (2, "2024-2025", "INF 201", "Database Management Systems", 6, 91),
    (2, "2024-2025", "ENG 102", "Academic English", 4, 96),
    (3, "2025-2026", "CSS 216", "Data Structures and Algorithms", 6, 79),
    (3, "2025-2026", "INF 231", "Systems Analysis and Design", 6, 87),
    (3, "2025-2026", "MAT 205", "Probability and Statistics", 5, 68),
    (3, "2025-2026", "INF 220", "Web Development", 5, 93),
    (4, "2025-2026", "INF 305", "Computer Networks", 6, 84),
    (4, "2025-2026", "INF 311", "Business Process Modeling", 5, 89),
    (4, "2025-2026", "CSS 301", "Operating Systems", 6, 46),
    # Semester 5 (current term: mix of strong, mid, at-risk <50%, and 1 in-progress IP course)
    (5, "2026-2027", "INF 381", "Project Management", 6, 88),
    (5, "2026-2027", "INF 352", "Information Security", 6, 81.5),
    (5, "2026-2027", "INF 340", "Data Analytics", 5, 48),
    (5, "2026-2027", "CSS 342", "Mobile Application Development", 6, 92),
    (5, "2026-2027", "INF 395", "Enterprise Architecture", 5, None),
]

# (code, name, weekday, start, end, building, room, teacher, lesson_type, online)
_SCHEDULE_ROWS = [
    ("INF 381", "Project Management", "Monday", "08:30:00", "09:20:00", "Block F", "F203", "Dr. Aigerim Bekova", "Lecture", False),
    ("INF 381", "Project Management", "Wednesday", "10:30:00", "12:20:00", "Block F", "F105", "Dr. Aigerim Bekova", "Practice", False),
    ("INF 352", "Information Security", "Tuesday", "09:30:00", "10:20:00", "Block A", "A301", "Prof. Daniyar Seitkali", "Lecture", False),
    ("INF 352", "Information Security", "Thursday", "13:30:00", "15:20:00", "Block A", "Lab 2", "Prof. Daniyar Seitkali", "Lab", False),
    ("INF 340", "Data Analytics", "Monday", "12:30:00", "13:20:00", None, None, "Dr. Madina Omarova", "Lecture", True),
    ("INF 340", "Data Analytics", "Friday", "10:30:00", "12:20:00", "Block E", "E210", "Dr. Madina Omarova", "Practice", False),
    ("CSS 342", "Mobile Application Development", "Tuesday", "14:30:00", "16:20:00", "Block D", "D108", "Mr. Arman Tulegenov", "Lab", False),
    ("INF 395", "Enterprise Architecture", "Thursday", "08:30:00", "10:20:00", "Block F", "F301", "Dr. Yerlan Kassymov", "Lecture", False),
]

# (code, lesson, scheduled hours, present, absent, permitted, pending, remaining, weekdays)
# Note: present + absent + permitted + pending + remaining == hours for every course.
# Total hours = 240, total confirmed absent = 28 -> max overall attendance = 88.3%.
# Data Analytics has 12/45 = 26.7% absence (above 23% watch & 25% warn, below 30% FX limit).
_ATTENDANCE_ROWS = [
    ("INF 381", "Project Management", 45, 28, 2, 0, 1, 14, (0, 2)),
    ("INF 352", "Information Security", 45, 25, 4, 1, 2, 13, (1, 3)),
    ("INF 340", "Data Analytics", 45, 19, 12, 1, 2, 11, (0, 4)),
    ("CSS 342", "Mobile Application Development", 60, 34, 7, 1, 2, 16, (0, 1, 3, 4)),
    ("INF 395", "Enterprise Architecture", 45, 28, 3, 0, 1, 13, (1, 2, 3)),
]

# (code, lesson, ects, current percent, assessment breakdown: (name, weight /100, score or None))
_CURRENT_GRADES = [
    ("INF 381", "Project Management", 6, 88.0, [("Quizzes", 20, 90), ("MT", 30, 86.7), ("FIN", 50, None)]),
    ("INF 352", "Information Security", 6, 81.5, [("Labs", 30, 83), ("MT", 30, 80), ("FIN", 40, None)]),
    ("INF 340", "Data Analytics", 5, 48.0, [("Assignments", 20, 45), ("MT", 30, 50), ("Project", 20, None), ("FIN", 30, None)]),
    ("CSS 342", "Mobile Application Development", 6, 92.0, [("Labs", 40, 92), ("MT", 20, 92), ("FIN", 40, None)]),
    ("INF 395", "Enterprise Architecture", 5, 85.0, [("Case studies", 20, 85), ("MT", 30, 85), ("FIN", 50, None)]),
]

_YEAR, _TERM = 2026, 1


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _build_sessions(
    present: int,
    absent: int,
    permitted: int,
    pending: int,
    remaining: int,
    weekdays: tuple[int, ...],
    today: date | None = None,
) -> list[dict]:
    """Generate realistic dated sessions relative to today with unique dates per course.

    Evaluated sessions (present/absent/permitted) span completed weeks strictly before this
    Monday so the Academic Risk weekly absence trend always has >= 2 marks/week across
    3 weeks, 1 month, and the whole semester. Absences are weighted slightly toward recent
    weeks for courses with higher absences so the trend curve is visibly dynamic.
    """
    today = today or datetime.now(timezone.utc).date()
    this_monday = today - timedelta(days=today.weekday())
    evaluated_total = present + absent + permitted
    per_week = len(weekdays)
    num_weeks = (evaluated_total + per_week - 1) // per_week

    past_dates: list[date] = []
    for w in range(num_weeks, 0, -1):
        week_mon = this_monday - timedelta(days=7 * w)
        for wd in weekdays:
            past_dates.append(week_mon + timedelta(days=wd))
    past_dates = past_dates[-evaluated_total:]

    # Place absences across the window (skewed slightly toward recent weeks for realism),
    # permitted in the middle, and present for all remaining evaluated dates.
    statuses = ["present"] * evaluated_total
    if absent > 0 and evaluated_total > 0:
        # Spread absences with higher density in the later half so trends are meaningful
        indices: list[int] = []
        for i in range(absent):
            frac = ((i + 1) / (absent + 0.5)) ** 0.72
            idx = min(evaluated_total - 1, max(0, int(round(frac * (evaluated_total - 1)))))
            while idx in indices and idx > 0:
                idx -= 1
            while idx in indices and idx < evaluated_total - 1:
                idx += 1
            indices.append(idx)
        for idx in indices:
            statuses[idx] = "absent"

    if permitted > 0:
        placed = 0
        mid = evaluated_total // 2
        for offset in range(evaluated_total):
            for cand in (mid - offset, mid + offset):
                if 0 <= cand < evaluated_total and statuses[cand] == "present":
                    statuses[cand] = "permitted"
                    placed += 1
                    break
            if placed >= permitted:
                break

    sessions = [{"date": d.isoformat(), "status": st} for d, st in zip(past_dates, statuses)]

    # Pending ("Unmarked") sessions: placed in the current week or most recent course days <= today
    used = set(past_dates)
    cursor = today
    pend_dates: list[date] = []
    while len(pend_dates) < pending:
        if cursor not in used and cursor.weekday() in weekdays:
            pend_dates.append(cursor)
            used.add(cursor)
        cursor -= timedelta(days=1)
    for d in sorted(pend_dates):
        sessions.append({"date": d.isoformat(), "status": "pending"})

    # Upcoming sessions: strictly after today on the course's weekdays
    up_dates: list[date] = []
    cursor = today + timedelta(days=1)
    while len(up_dates) < remaining:
        if cursor.weekday() in weekdays and cursor not in used:
            up_dates.append(cursor)
            used.add(cursor)
        cursor += timedelta(days=1)
    for d in up_dates:
        sessions.append({"date": d.isoformat(), "status": "upcoming"})

    return sessions


def is_demo_connection(conn: dict | None) -> bool:
    if not conn:
        return False
    tok = str(conn.get("access_token", ""))
    scope = str(conn.get("scope", ""))
    return (
        tok == DEMO_ACCESS_TOKEN
        or "demo" in tok.lower()
        or scope == DEMO_SCOPE
        or "demo" in scope.lower()
    )


def profile() -> dict:
    return {"source": DEMO_SOURCE, "fetched_at": _now(), **DEMO_PROFILE}


def schedule() -> dict:
    items = []
    for code, name, day, start, end, building, room, teacher, kind, online in _SCHEDULE_ROWS:
        items.append({
            "course_code": code, "course_name": name, "section": "01", "lesson_type": kind,
            "weekday": day, "start_time": start, "end_time": end,
            "building": building, "room": room, "teacher": teacher, "is_online": online,
            "year": _YEAR, "term": _TERM,
        })
    return {"source": DEMO_SOURCE, "fetched_at": _now(), "schedule": items}


def transcript(semester: int | None = None, passed: bool | None = None) -> dict:
    courses = []
    for sem, academic_year, code, name, ects, pct in _TRANSCRIPT_ROWS:
        if pct is None:
            row = {
                "semester": sem, "academic_year": academic_year,
                "course_code": code, "course_name": name,
                "credits": ects, "ects": ects,
                "grade": None, "grade_percent": None,
                "letter_grade": "IP", "grade_point": None, "passed": False,
            }
        else:
            letter, gp = _letter(pct)
            row = {
                "semester": sem, "academic_year": academic_year,
                "course_code": code, "course_name": name,
                "credits": ects, "ects": ects,
                "grade": float(pct), "grade_percent": float(pct),
                "letter_grade": letter, "grade_point": gp, "passed": pct >= 50,
            }
        if semester is not None and sem != semester:
            continue
        if passed is not None and row["passed"] != passed:
            continue
        courses.append(row)
    return {"source": DEMO_SOURCE, "fetched_at": _now(), "courses": courses}


def attendance(terms_back: int = 0) -> dict:
    if terms_back <= 0:
        now = _now()
        items = [
            {
                "course_code": code,
                "lesson": lesson,
                "year": _YEAR,
                "term": _TERM,
                "hours": hours,
                "present": present,
                "absent": absent,
                "permitted": excused,
                "pending": pending,
                "remaining": remaining,
                "absence_percent": round(absent / hours * 100, 1),
                "sessions": _build_sessions(present, absent, excused, pending, remaining, weekdays),
                "updated_at": now,
            }
            for code, lesson, hours, present, absent, excused, pending, remaining, weekdays in _ATTENDANCE_ROWS
        ]
    else:
        # Past term: Semester (latest - terms_back) with stable attendance rates
        semester = max(row[0] for row in _TRANSCRIPT_ROWS) - terms_back
        index = _YEAR * 2 + (_TERM - 1) - terms_back
        items = [
            {
                "course_code": code,
                "lesson": name,
                "year": index // 2,
                "term": index % 2 + 1,
                "absence_percent": float(int(hashlib.sha1(code.encode()).hexdigest(), 16) % 16),
                "updated_at": _now(),
            }
            for sem, _ay, code, name, _ects, _pct in _TRANSCRIPT_ROWS if sem == semester
        ]
    return {"source": DEMO_SOURCE, "fetched_at": _now(), "attendance": items}


def grades() -> dict:
    items = []
    for code, lesson, ects, pct, parts in _CURRENT_GRADES:
        letter, _gp = _letter(pct)
        items.append({
            "course_code": code, "lesson": lesson, "year": _YEAR, "term": _TERM, "grade": pct,
            "letter_grade": letter, "credits": ects, "ects": ects, "updated_at": _now(),
            "components": [{"name": name, "weight": weight, "score": score} for name, weight, score in parts],
        })
    return {"source": DEMO_SOURCE, "fetched_at": _now(), "grades": items}


def deadlines() -> dict:
    """Demo Moodle deadlines anchored to stable day boundaries so times never drift on refresh."""
    now_dt = datetime.now(timezone.utc)
    tomorrow_noon = (now_dt + timedelta(days=1)).replace(hour=12, minute=0, second=0, microsecond=0)
    base = tomorrow_noon.timestamp()
    day = 86400
    rows = [
        ("demo-dl-1", "Lab 4: REST API endpoints", "Mobile Application Development", "assignment", base, False),
        ("demo-dl-2", "Sprint 3 review report", "Project Management", "assignment", base + 2 * day, False),
        ("demo-dl-3", "Midterm exam", "Information Security", "exam", base + 4 * day, None),
        ("demo-dl-4", "Dashboard prototype", "Data Analytics", "assignment", base + 11 * day, False),
        ("demo-dl-5", "Case study: TOGAF", "Enterprise Architecture", "assignment", base - 3 * day, False),
        ("demo-dl-6", "Quiz 2", "Project Management", "quiz", base - 5 * day, True),
    ]
    items = [
        {"id": i, "title": t, "course": c, "type": k, "due": int(due), "submitted": sub}
        for i, t, c, k, due, sub in rows
    ]
    return {"source": DEMO_SOURCE, "fetched_at": _now(), "deadlines": items}


def demo_seed_goals() -> dict:
    """Starter academic targets for the Demo Student account (all achievable)."""
    return {
        "target_gpa": 3.05,
        "target_attendance": 85.0,
        "course_targets": {
            "INF 381": 86.0,
            "INF 352": 85.0,
            "INF 340": 70.0,
            "CSS 342": 92.0,
        },
    }


def demo_seed_personal_tasks() -> list[dict]:
    """Starter personal checklist tasks for the Demo Student account."""
    return [
        {"id": "demo-task-1", "title": "Review Data Analytics regression lecture slides", "done": False},
        {"id": "demo-task-2", "title": "Finish Lab 4 REST API endpoints for Mobile Dev", "done": False},
        {"id": "demo-task-3", "title": "Prepare Sprint 3 review slides for Project Management", "done": True},
    ]


def demo_seed_progress_history(current_point: dict, now: datetime | None = None) -> list[dict]:
    """Earlier progress snapshots so weekly and monthly Progress Reports render real period comparisons."""
    now = now or datetime.now(timezone.utc)
    courses_now = current_point.get("courses") or {}
    grades_now = current_point.get("grades") or {}
    gpa_now = current_point.get("gpa") or 3.10
    att_now = current_point.get("attendance") or 88.3

    def _shifted_courses(att_delta: int, abs_delta: int) -> dict:
        out = {}
        for k, c in courses_now.items():
            pres = max(0, (c.get("present") or 0) - att_delta)
            ab = max(0, (c.get("absent") or 0) - abs_delta)
            hrs = c.get("hours") or 45
            out[k] = {
                "course": c.get("course"),
                "hours": hrs,
                "present": pres,
                "absent": ab,
                "permitted": c.get("permitted") or 0,
                "absence_percent": round(ab / hrs * 100, 1) if hrs else 0.0,
            }
        return out

    def _without_midterms(drop_all: bool = False) -> dict:
        out = {}
        for k, g in grades_now.items():
            parts = []
            for a in g.get("assessments") or []:
                score = a.get("score")
                if drop_all or (a.get("name") == "MT" and k in ("INF381", "INF352")):
                    score = None
                parts.append({"name": a.get("name"), "weight": a.get("weight"), "score": score})
            out[k] = {"course": g.get("course"), "assessments": parts}
        return out

    p_62d = {
        "at": (now - timedelta(days=62)).isoformat(),
        "attendance": round(min(100.0, att_now + 3.5), 1),
        "gpa": round(max(0.0, gpa_now - 0.14), 2),
        "courses": _shifted_courses(18, 4),
        "grades": _without_midterms(drop_all=True),
    }
    p_32d = {
        "at": (now - timedelta(days=32)).isoformat(),
        "attendance": round(min(100.0, att_now + 2.1), 1),
        "gpa": round(max(0.0, gpa_now - 0.08), 2),
        "courses": _shifted_courses(10, 2),
        "grades": _without_midterms(drop_all=False),
    }
    p_15d = {
        "at": (now - timedelta(days=15)).isoformat(),
        "attendance": round(min(100.0, att_now + 1.2), 1),
        "gpa": round(max(0.0, gpa_now - 0.05), 2),
        "courses": _shifted_courses(6, 2),
        "grades": _without_midterms(drop_all=False),
    }
    p_8d = {
        "at": (now - timedelta(days=8)).isoformat(),
        "attendance": round(min(100.0, att_now + 0.5), 1),
        "gpa": round(max(0.0, gpa_now - 0.03), 2),
        "courses": _shifted_courses(3, 1),
        "grades": _without_midterms(drop_all=False),
    }
    return [p_62d, p_32d, p_15d, p_8d, current_point]


def demo_seed_monthly_archive(now: datetime | None = None) -> dict:
    """One previous-month archived report so the Monthly archive selector is active immediately."""
    now = now or datetime.now(timezone.utc)
    first_this_month = now.replace(day=1, hour=12, minute=0, second=0, microsecond=0)
    prev_end = first_this_month - timedelta(days=1)
    prev_start = prev_end - timedelta(days=30)
    prev_key = prev_end.strftime("%Y-%m")
    return {
        prev_key: {
            "period": "month",
            "days": 30,
            "from": prev_start.isoformat(),
            "to": prev_end.isoformat(),
            "tracked_since": (prev_start - timedelta(days=15)).isoformat(),
            "has_baseline": True,
            "attendance": {
                "current": 90.4,
                "change": -1.2,
                "this_period": {
                    "status": "ok",
                    "attended": 36,
                    "missed": 4,
                    "pct": 90.0,
                    "courses": [
                        {"course": "Project Management", "attended": 9, "missed": 0, "pct": 100.0},
                        {"course": "Information Security", "attended": 8, "missed": 1, "pct": 88.9},
                        {"course": "Data Analytics", "attended": 6, "missed": 2, "pct": 75.0},
                        {"course": "Mobile Application Development", "attended": 13, "missed": 1, "pct": 92.9},
                    ],
                },
                "previous_period": {"status": "ok", "attended": 34, "missed": 3, "pct": 91.9, "courses": []},
                "period_change": -1.9,
                "below_requirement": False,
                "requirement": 70.0,
            },
            "gpa": {"current": 3.12, "change": 0.04},
            "new_marks": [
                {"course": "Project Management", "name": "Quizzes", "score": 90, "weight": 0.2},
                {"course": "Mobile Application Development", "name": "Labs", "score": 92, "weight": 0.4},
            ],
            "grade_updates": [],
            "deadlines": {"available": True, "reason": None, "upcoming": [], "missed": []},
            "goals": {
                "items": [
                    {"goal": "Cumulative GPA 3.05", "status": "on_track"},
                    {"goal": "Attendance 85%", "status": "ahead"},
                ],
                "counts": {"on_track": 1, "ahead": 1},
                "events": [],
            },
            "milestones": [
                "Quizzes graded in Project Management: 90",
                "Labs graded in Mobile Application Development: 92",
            ],
            "headline": "This month: 90% of classes attended, 2 new marks.",
        }
    }


def demo_seed_notifications() -> list[tuple[str, str, str, str | None, int]]:
    """Starter notifications covering grades so every inbox filter tab has realistic entries."""
    return [
        (
            "low_grade",
            "Low Grade Warning",
            "Data Analytics: 48.0% (F). This is below the 50% pass mark — review the course material and priority study plan.",
            "Data Analytics",
            0,
        ),
        (
            "grade_posted",
            "New grade posted",
            "Mobile Application Development: 92.0% (A-) — Lab and Midterm scores posted.",
            "Mobile Application Development",
            1,
        ),
    ]


def fetch(endpoint: str, params: dict | None = None) -> tuple[int, dict]:
    """Drop-in replacement for sdu_client.fetch_sdu_data in demo mode."""
    params = params or {}
    endpoint = endpoint.strip("/")
    if endpoint == "profile":
        return 200, profile()
    if endpoint == "schedule":
        return 200, schedule()
    if endpoint == "transcript":
        sem = params.get("semester")
        passed_raw = params.get("passed")
        passed = None if passed_raw is None else str(passed_raw).lower() == "true"
        return 200, transcript(int(sem) if sem is not None else None, passed)
    if endpoint == "attendance":
        return 200, attendance()
    if endpoint == "grades":
        return 200, grades()
    if endpoint == "moodle/deadlines":
        return 200, deadlines()
    return 404, {"detail": f"Unknown demo endpoint: {endpoint}"}
