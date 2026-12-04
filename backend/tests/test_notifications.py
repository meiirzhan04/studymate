<<<<<<< ours
"""Notifications: read/unread/delete persistence, student ownership, preferences, advisor consent and e-mail switch."""
=======
"""Notifications: read/unread/delete persistence, student ownership, preferences and the e-mail switch."""
>>>>>>> theirs
import pytest
from fastapi.testclient import TestClient

from app import monitoring_api, notify
from app.main import app, repo

client = TestClient(app)
PASSWORD = "studymate2026"
STUDENT_ID = "240103118"


@pytest.fixture()
def student():
    login = client.post("/api/auth/login", json={"identifier": STUDENT_ID, "password": PASSWORD}).json()
    headers = {"Authorization": f"Bearer {login['access_token']}"}
    me = client.get("/api/me", headers=headers).json()
    # Start each test from a clean inbox for this student
    existing = [n["id"] for n in client.get("/api/student/notifications", headers=headers).json()["items"]]
    if existing:
        client.post("/api/student/notifications/bulk", headers=headers, json={"ids": existing, "action": "delete"})
    return {"headers": headers, "sid": me["student_id"], "uid": me["id"], "name": me.get("name") or "Student"}


def _items(headers):
    return client.get("/api/student/notifications", headers=headers).json()["items"]


def test_read_unread_and_unread_count_persist_across_requests(student):
    h, sid = student["headers"], student["sid"]
    repo.add_notification(sid, "goal", "Goal A", "Detail A", None)
    repo.add_notification(sid, "goal", "Goal B", "Detail B", None)
    ids = [n["id"] for n in _items(h)]
    assert client.get("/api/student/notifications", headers=h).json()["unread_count"] == 2

    r = client.post("/api/student/notifications/bulk", headers=h, json={"ids": ids, "action": "read"}).json()
    assert r["changed"] == 2 and r["unread_count"] == 0
    assert all(n["read"] for n in _items(h))            # persisted: a fresh GET sees it

    one = client.post(f"/api/student/notifications/{ids[0]}/unread", headers=h).json()
    assert one["unread_count"] == 1
    assert client.get("/api/student/notifications", headers=h).json()["unread_count"] == 1


def test_bulk_delete_removes_only_selected_and_persists(student):
    h, sid = student["headers"], student["sid"]
    for title in ("Keep", "Drop 1", "Drop 2"):
        repo.add_notification(sid, "goal", title, "x", None)
    items = {n["title"]: n["id"] for n in _items(h)}
    r = client.post("/api/student/notifications/bulk", headers=h,
                    json={"ids": [items["Drop 1"], items["Drop 2"]], "action": "delete"}).json()
    assert r["changed"] == 2
    titles = sorted(n["title"] for n in _items(h))
    assert titles == ["Keep"]


def test_single_delete_is_persistent(student):
    h, sid = student["headers"], student["sid"]
    repo.add_notification(sid, "goal", "Only", "x", None)
    nid = _items(h)[0]["id"]
    r = client.delete(f"/api/student/notifications/{nid}", headers=h).json()
    assert r["deleted"] == 1 and r["unread_count"] == 0
    assert _items(h) == []


def test_bulk_actions_never_touch_another_students_notifications(student):
    h, sid = student["headers"], student["sid"]
    other = next((s for s in repo.students if s != sid), None)
    assert other is not None
    repo.add_notification(other, "goal", "Someone else", "private", None)
    other_id = next(n["id"] for n in repo.get_notifications(other) if n["title"] == "Someone else")
    r = client.post("/api/student/notifications/bulk", headers=h, json={"ids": [other_id], "action": "delete"}).json()
    assert r["changed"] == 0
    assert any(n["id"] == other_id for n in repo.get_notifications(other))


def test_bulk_rejects_unknown_action(student):
    r = client.post("/api/student/notifications/bulk", headers=student["headers"],
                    json={"ids": [1], "action": "explode"})
    assert r.status_code == 422


def test_turning_a_category_off_stops_new_notifications_and_on_restores_them(student):
    h, sid = student["headers"], student["sid"]
    saved = client.put("/api/student/notification-preferences", headers=h, json={"deadlines": False}).json()
    assert saved["deadlines"] is False
    repo.add_notification(sid, "missed_deadline", "Missed", "x", None)
    assert not any(n["type"] == "missed_deadline" for n in _items(h))
    client.put("/api/student/notification-preferences", headers=h, json={"deadlines": True})
    repo.add_notification(sid, "missed_deadline", "Missed again", "x", None)
    assert any(n["type"] == "missed_deadline" for n in _items(h))


def test_categories_not_switchable_still_create_notifications(student):
    h, sid = student["headers"], student["sid"]
    client.put("/api/student/notification-preferences", headers=h, json={"goals": False, "grades": False})
    repo.add_notification(sid, "support_reply", "Support", "x", None)
    assert any(n["type"] == "support_reply" for n in _items(h))
    client.put("/api/student/notification-preferences", headers=h, json={"goals": True, "grades": True})


<<<<<<< ours
def test_preferences_default_to_on_and_consent_to_off(student):
    h = student["headers"]
    prefs = client.get("/api/student/notification-preferences", headers=h).json()
    assert prefs["email"] is True and prefs["attendance"] is True and prefs["advisor_consent"] is False


def test_advisor_email_needs_explicit_consent(student):
    h = student["headers"]
    client.delete("/api/monitoring/curator", headers=h)
    refused = client.put("/api/monitoring/curator", headers=h,
                         json={"email": "advisor@sdu.edu.kz", "name": "Advisor"})
    assert refused.status_code == 422
    assert client.get("/api/monitoring/curator", headers=h).json()["email"] is None

    ok = client.put("/api/monitoring/curator", headers=h,
                    json={"email": "advisor@sdu.edu.kz", "name": "Advisor", "consent": True})
    assert ok.status_code == 200
    info = client.get("/api/monitoring/curator", headers=h).json()
    assert info["email"] == "advisor@sdu.edu.kz" and info["consent"] is True

    client.delete("/api/monitoring/curator", headers=h)
    assert client.get("/api/monitoring/curator", headers=h).json()["consent"] is False


def test_turning_email_off_blocks_risk_email_with_a_reason(student, monkeypatch):
    h = student["headers"]
    failing = [{"code": "X1", "name": "Course X", "hours": 45, "present": 20, "absent": 0, "permitted": 0, "pending": 0, "remaining": 25}]
    monkeypatch.setattr(monitoring_api, "student_inputs", lambda uid, sid: {       # a grade under the benchmark: a real warning
        "courses": failing, "scores": [40], "graded": [{"code": "X1", "name": "Course X", "score": 40}], "trend": 0,
        "missed": 0, "has_data": True, "source": "test", "features": {}})
    client.put("/api/student/notification-preferences", headers=h, json={"email": False})
    try:
        result = monitoring_api.send_risk_alert(student["uid"], student["sid"], student["name"])
        assert result["sent"] is False
        assert "turned off" in result["reason"]
    finally:
        client.put("/api/student/notification-preferences", headers=h, json={"email": True})
=======
def test_preferences_default_to_on(student):
    h = student["headers"]
    prefs = client.get("/api/student/notification-preferences", headers=h).json()
    assert prefs == {"attendance": True, "grades": True, "deadlines": True, "goals": True, "email": True}


def test_advisor_copy_is_not_an_option_anymore(student):
    h = student["headers"]
    assert "application/json" not in client.get("/api/monitoring/curator", headers=h).headers.get("content-type", "")
    assert "advisor_consent" not in client.get("/api/student/notification-preferences", headers=h).json()
>>>>>>> theirs
