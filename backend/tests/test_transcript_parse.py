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


def test_a_row_with_empty_letter_and_point_cells_is_kept():
    html = page(
        term("2024 - 2025 . 1"),
        "<tr><td>INF 231</td><td>Systems</td><td>6</td><td>6</td><td>87</td><td></td><td></td></tr>",
        "<tr><td>MAT 205</td><td>Statistics</td><td>5</td><td>5</td><td>68</td></tr>",
    )
    courses, report = parse_transcript_report(html)
    assert [c["course_code"] for c in courses] == ["INF 231", "MAT 205"]
    assert report["skipped_rows"] == 0


def test_a_percentage_without_letter_or_point_uses_the_sdu_scale():
    html = page(
        term("2024 - 2025 . 1"),
        "<tr><td>INF 231</td><td>Systems</td><td>6</td><td>6</td><td>87</td><td></td><td></td></tr>",
        "<tr><td>MAT 205</td><td>Statistics</td><td>5</td><td>5</td><td>68</td></tr>",
    )
    courses, _ = parse_transcript_report(html)
    assert (courses[0]["letter_grade"], courses[0]["grade_point"]) == ("B+", 3.33)
    assert (courses[1]["letter_grade"], courses[1]["grade_point"]) == ("C", 2.0)  # 68% is in the 65–69 band


def test_a_row_with_only_a_letter_keeps_its_published_point_empty_not_zero():
    html = page(term("2024 - 2025 . 1"),
                "<tr><td>ENG 102</td><td>English</td><td>4</td><td>4</td><td></td><td>P</td><td></td></tr>")
    courses, _ = parse_transcript_report(html)
    assert courses[0]["letter_grade"] == "P" and courses[0]["grade_point"] is None
