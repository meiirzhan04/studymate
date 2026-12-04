"""Per-semester analytics for the Analytics & Insights page, computed from the synced SDU transcript only.

Rules (kept here so they can be unit tested):
- A course is graded when it has a percent, or an SDU letter with a known floor. In-progress ("IP"),
  pass/fail ("P") and ungraded rows are never graded and never count as failed.
- Semester GPA is ECTS-weighted (academics.transcript_gpa). The average grade is an arithmetic mean.
- A semester with in-progress courses is provisional.
- Thresholds: pass 50, regular scholarship 70, increased scholarship 90. Scholarship figures are
  progress against those thresholds only; they are not an eligibility decision.
"""
from typing import Optional

from . import academics

PASS_THRESHOLD = 50
SCHOLARSHIP_THRESHOLD = 70
INCREASED_THRESHOLD = 90
BANDS = (
    ("90_100", "90–100", 90, 101),
    ("70_89", "70–<90", 70, 90),
    ("50_69", "50–<70", 50, 70),
    ("below_50", "<50", -1, 50),
)


def _num(value) -> Optional[float]:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number


def score_of(course: dict) -> Optional[float]:
    """Percent when SDU gives one, else the floor of the SDU letter. None when the course is ungraded."""
    for key in ("grade_percent", "grade"):
        value = _num(course.get(key))
        if value is not None:
            return value
    return academics.letter_floor(course.get("letter_grade"))


def _in_progress(course: dict) -> bool:
    return str(course.get("letter_grade") or "").strip().upper() in academics.IN_PROGRESS_LETTERS


def _passed(course: dict, score: Optional[float]) -> bool:
    if course.get("passed") is True:
        return True
    return score is not None and score >= PASS_THRESHOLD


def band_of(score: float) -> str:
    for key, _label, low, high in BANDS:
        if low <= score < high:
            return key
    return "below_50"


def semester_stats(courses: list[dict], term: int) -> dict:
    graded = []
    for c in courses:
        score = score_of(c)
        if score is not None:
            graded.append((c, score))
    scores = [s for _c, s in graded]
    distribution = {key: 0 for key, *_ in BANDS}
    for s in scores:
        distribution[band_of(s)] += 1
    passed_graded = sum(1 for c, s in graded if _passed(c, s))
    years = sorted({str(c["academic_year"]) for c in courses if c.get("academic_year")})
    total = len(courses)
    return {
        "term": term,
        "label": f"Semester {term}",
        "academic_year": years[-1] if years else None,
        "provisional": any(_in_progress(c) for c in courses),
        "total": total,
        "graded": len(graded),
        "ungraded": total - len(graded),
        "passed": sum(1 for c in courses if _passed(c, score_of(c))),
        "pass_rate": round(passed_graded / len(graded) * 100, 1) if graded else None,
        "average": round(sum(scores) / len(scores), 1) if scores else None,
        "gpa": academics.transcript_gpa(courses),
        "pct_ge_90": round(sum(1 for s in scores if s >= INCREASED_THRESHOLD) / len(scores) * 100, 1) if scores else None,
        "distribution": distribution,
    }


def analyse(courses: list[dict], term: Optional[int] = None) -> dict:
    """Everything the Analytics page needs for one semester, plus the list of semesters to choose from."""
    numbered = [c for c in courses if _num(c.get("semester")) is not None]
    terms = sorted({int(c["semester"]) for c in numbered})
    current = terms[-1] if terms else None
    selected = term if term in terms else current
    in_term = [c for c in numbered if int(c["semester"]) == selected] if selected is not None else []
    stats = semester_stats(in_term, selected) if selected is not None else None

    graded = []
    for c in in_term:
        score = score_of(c)
        if score is None:
            continue
        graded.append({
            "course": c.get("course_name") or c.get("course_code"), "code": c.get("course_code"),
            "score": score, "weak": score < PASS_THRESHOLD,
            "letter": str(c.get("letter_grade")).strip().upper() if _num(c.get("grade_percent")) is None else None,
            "passed": _passed(c, score),
        })
    graded.sort(key=lambda r: r["score"])
    ungraded = [{
        "course": c.get("course_name") or c.get("course_code"), "code": c.get("course_code"),
        "status": "in_progress" if _in_progress(c) else "no_grade",
    } for c in in_term if score_of(c) is None]

    scores = [r["score"] for r in graded]
    consistency = None
    if scores:
        consistency = {
            "lowest": min(scores), "highest": max(scores),
            "average": round(sum(scores) / len(scores), 1),
            "difference": round(max(scores) - min(scores), 1),
        }
    return {
        "selected_term": selected,
        "current_term": current,
        "semesters": [semester_stats([c for c in numbered if int(c["semester"]) == t], t) for t in terms],
        "stats": stats,
        "ranked": graded,
        "ungraded": ungraded,
        "consistency": consistency,
        "thresholds": {"pass": PASS_THRESHOLD, "regular": SCHOLARSHIP_THRESHOLD, "increased": INCREASED_THRESHOLD},
    }
