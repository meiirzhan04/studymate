"""The current semester comes from synchronized SDU rows, never from a constant; no sync means an empty state."""
import secrets

from test_api import auth, client, token
from app.main import current_semester_from_rows, repo


def test_current_term_is_the_newest_term_in_the_synced_rows():
    assert current_semester_from_rows([{"year": 2025, "term": 2}, {"year": 2026, "term": 1}]) == "spring-2026"
    assert current_semester_from_rows([{"year": 2025, "term": 2}]) == "fall-2025"
    assert current_semester_from_rows([{"lesson": "no term fields"}]) is None
    assert current_semester_from_rows(None) is None


def test_a_student_who_never_synced_gets_an_empty_goals_page_not_last_terms_grades():
    u = repo.create_user("Never Synced", f"8{secrets.randbelow(10**8):08d}", "password123")
    tok = token(u["student_id"], "password123")
    body = client.get("/api/student/goals", headers=auth(tok)).json()
    assert body["semester"] is None and body["tracking"]["courses"] == []
    assert client.put("/api/student/goals", headers=auth(tok), json={"target_gpa": 3.0}).status_code == 409
