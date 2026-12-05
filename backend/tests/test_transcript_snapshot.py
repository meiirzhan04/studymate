"""The stored transcript keeps the SDU academic year and term, so the GPA Years view can use the real headers."""
import secrets


def test_stored_transcript_keeps_academic_year_and_term():
    from app.main import repo
    u = repo.create_user("Transcript Keys", f"7{secrets.randbelow(10**8):08d}", "password123")
    transcript = [
        {"semester": 3, "course_code": "CSS 216", "course_name": "Algorithms", "letter_grade": "B", "grade_point": "3.0",
         "ects": 6, "passed": True, "academic_year": "2024-2025", "term": 2},
        {"semester": 4, "course_code": "INF 220", "course_name": "Networks", "letter_grade": "IP", "ects": 5,
         "passed": False, "academic_year": "2025-2026", "term": 1},
    ]
    repo.sync_sdu_student_data(u["id"], {"student_id": u["student_id"]}, None, [], None,
                               transcript=transcript, replace_local_grades=True)
    stored = repo.get_snapshot(u["id"], "transcript")["courses"]
    by_code = {c["course_code"]: c for c in stored}
    assert by_code["CSS 216"]["academic_year"] == "2024-2025"
    assert by_code["CSS 216"]["term"] == 2
    assert by_code["INF 220"]["academic_year"] == "2025-2026"
