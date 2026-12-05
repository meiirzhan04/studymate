"""SDU transcript parsing: every term header starts a semester, nothing is dropped silently."""
from app.sdu_portal import parse_transcript, parse_transcript_report

ROW = "<tr><td>{code}</td><td>{name}</td><td>{cr}</td><td>{ects}</td><td>{grade}</td><td>{letter}</td><td>{point}</td></tr>"


def term(label):
    return f"<tr><td>{label}</td></tr>"


def page(*rows):
    return "<table>" + "".join(rows) + "</table>"


def test_three_terms_become_three_semesters_with_academic_years():
    html = page(
        term("2023 - 2024 . 1"), ROW.format(code="CSS 105", name="Programming", cr=6, ects=6, grade=94, letter="A", point=4.0),
        term("2023 - 2024 . 2"), ROW.format(code="MAT 102", name="Discrete", cr=6, ects=6, grade=74, letter="C+", point=2.33),
        term("2024 - 2025 . 1"), ROW.format(code="INF 231", name="Systems", cr=6, ects=6, grade=87, letter="B+", point=3.33),
    )
    courses, report = parse_transcript_report(html)
    assert [c["semester"] for c in courses] == [1, 2, 3]                       # Semester 3 is not skipped
    assert [c["academic_year"] for c in courses] == ["2023-2024", "2023-2024", "2024-2025"]
    assert [c["term"] for c in courses] == [1, 2, 1]
    assert report == {"semesters": 3, "courses": 3, "skipped_rows": 0}


def test_a_row_without_a_term_header_is_reported_not_attached_to_a_semester():
    html = page(ROW.format(code="CSS 105", name="Programming", cr=6, ects=6, grade=94, letter="A", point=4.0))
    courses, report = parse_transcript_report(html)
    assert courses == [] and report["skipped_rows"] == 1


def test_short_course_rows_are_reported():
    html = page(term("2024 - 2025 . 1"), "<tr><td>INF 231</td><td>Systems</td><td>6</td></tr>")
    courses, report = parse_transcript_report(html)
    assert courses == [] and report["skipped_rows"] == 1


def test_parse_transcript_still_returns_the_courses_only():
    html = page(term("2024 - 2025 . 1"), ROW.format(code="INF 231", name="Systems", cr=6, ects=6, grade=87, letter="B+", point=3.33))
    assert [c["course_code"] for c in parse_transcript(html)] == ["INF 231"]
