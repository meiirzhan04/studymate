"""Per-semester analytics: GPA vs average, grade bands, provisional semesters, default semester."""
from app import semester_insights as si


def c(sem, code, pct=None, letter=None, ects=5, gp=None, passed=None, year=None):
    row = {"semester": sem, "course_code": code, "course_name": code, "grade_percent": pct,
           "letter_grade": letter, "ects": ects, "passed": passed, "academic_year": year}
    if gp is not None:
        row["grade_point"] = gp
    return row


def test_gpa_is_ects_weighted_and_differs_from_the_plain_average():
    courses = [c(1, "A 1", pct=95, letter="A", ects=6, gp="4.0", passed=True),
               c(1, "B 2", pct=55, letter="D+", ects=2, gp="1.3", passed=True)]
    stats = si.semester_stats(courses, 1)
    assert stats["average"] == 75.0                  # arithmetic mean of percents
    assert stats["gpa"] == round((4.0 * 6 + 1.3 * 2) / 8, 2)   # ECTS-weighted, not 75 and not 2.9 from averaging
    assert stats["gpa"] != round(stats["average"] / 25, 2)


def test_grade_bands_and_pass_rate_only_count_graded_courses():
    courses = [c(2, "A", pct=92, letter="A", passed=True), c(2, "B", pct=75, letter="B", passed=True),
               c(2, "C", pct=60, letter="C", passed=True), c(2, "D", pct=40, letter="F", passed=False),
               c(2, "E", pct=None, letter="IP", passed=False), c(2, "F", pct=None, letter="P", passed=True)]
    stats = si.semester_stats(courses, 2)
    assert stats["graded"] == 4 and stats["ungraded"] == 2
    assert stats["distribution"] == {"90_100": 1, "70_89": 1, "50_69": 1, "below_50": 1}
    assert stats["pass_rate"] == 75.0
    assert stats["pct_ge_90"] == 25.0
    assert stats["provisional"] is True              # has an in-progress course
    assert stats["passed"] == 4                       # P counts as completed; IP does not


def test_letter_only_courses_are_graded_by_the_letter_floor_and_pass_fail_is_not_graded():
    courses = [c(3, "L 1", letter="B+", passed=True), c(3, "P 1", letter="P", passed=True)]
    stats = si.semester_stats(courses, 3)
    assert stats["graded"] == 1 and stats["average"] == 85.0   # B+ floor on the SDU scale
    assert stats["ungraded"] == 1


def test_default_semester_is_the_newest_and_a_selected_term_is_honoured():
    courses = [c(1, "OLD", pct=80, passed=True, year="2024-2025"),
               c(2, "NEW", pct=None, letter="IP", year="2025-2026")]
    current = si.analyse(courses)
    assert current["selected_term"] == 2 and current["current_term"] == 2
    assert current["ranked"] == [] and current["ungraded"][0]["status"] == "in_progress"
    past = si.analyse(courses, term=1)
    assert past["selected_term"] == 1 and past["ranked"][0]["course"] == "OLD"
    assert [s["term"] for s in current["semesters"]] == [1, 2]


def test_unknown_term_falls_back_to_current_and_consistency_is_real():
    courses = [c(4, "A", pct=40, passed=False), c(4, "B", pct=95, passed=True), c(4, "C", pct=70, passed=True)]
    result = si.analyse(courses, term=99)
    assert result["selected_term"] == 4
    assert result["consistency"] == {"lowest": 40.0, "highest": 95.0, "average": 68.3, "difference": 55.0}
    assert [r["weak"] for r in result["ranked"]] == [True, False, False]


def test_empty_transcript_has_no_semester():
    result = si.analyse([])
    assert result["selected_term"] is None and result["semesters"] == [] and result["stats"] is None
