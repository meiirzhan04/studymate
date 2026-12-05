import secrets

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


_TOKENS: dict[tuple[str, str], str] = {}


def token(identifier="240103118", password="studymate2026"):
    # Logins are rate limited, so each account signs in once per test run
    key = (identifier, password)
    if key not in _TOKENS:
        response = client.post("/api/auth/login", json={"identifier": identifier, "password": password})
        assert response.status_code == 200, response.text
        _TOKENS[key] = response.json()["access_token"]
    return _TOKENS[key]


def auth(value):
    return {"Authorization": f"Bearer {value}"}


def new_id():
    return f"t{secrets.token_hex(5)}"


def listed(headers):
    response = client.get("/api/student/personal-tasks", headers=headers)
    assert response.status_code == 200
    return response.json()["tasks"]


def test_task_is_created_updated_completed_and_deleted():
    headers = auth(token())
    task = new_id()
    created = client.put(f"/api/student/personal-tasks/{task}", json={"title": "Read chapter 4"}, headers=headers)
    assert created.status_code == 200
    assert created.json()["task"]["title"] == "Read chapter 4"
    assert created.json()["task"]["done"] is False

    renamed = client.put(f"/api/student/personal-tasks/{task}", json={"title": "Read chapters 4-5"}, headers=headers)
    assert renamed.json()["task"]["title"] == "Read chapters 4-5"
    assert renamed.json()["task"]["done"] is False

    done = client.put(f"/api/student/personal-tasks/{task}", json={"done": True}, headers=headers)
    assert done.json()["task"]["done"] is True
    assert done.json()["task"]["title"] == "Read chapters 4-5"

    assert [t for t in listed(headers) if t["id"] == task][0]["done"] is True

    assert client.delete(f"/api/student/personal-tasks/{task}", headers=headers).status_code == 200
    assert all(t["id"] != task for t in listed(headers))
    assert client.delete(f"/api/student/personal-tasks/{task}", headers=headers).status_code == 404


def test_tasks_are_visible_from_any_session_of_the_same_account():
    first = auth(token())
    second = auth(token())
    task = new_id()
    client.put(f"/api/student/personal-tasks/{task}", json={"title": "Shared task"}, headers=first)
    assert any(t["id"] == task and t["title"] == "Shared task" for t in listed(second))


def test_users_cannot_read_or_change_each_others_tasks():
    alice = auth(token("240103118", "studymate2026"))
    bob = auth(token("240103120", "student123"))
    task = new_id()
    client.put(f"/api/student/personal-tasks/{task}", json={"title": "Private to Alice"}, headers=alice)

    assert all(t["id"] != task for t in listed(bob))
    # Bob writing the same id creates his own task and leaves Alice's untouched
    client.put(f"/api/student/personal-tasks/{task}", json={"title": "Bob's copy", "done": True}, headers=bob)
    assert [t["title"] for t in listed(alice) if t["id"] == task] == ["Private to Alice"]
    assert client.delete(f"/api/student/personal-tasks/{task}", headers=bob).status_code == 200
    assert [t["title"] for t in listed(alice) if t["id"] == task] == ["Private to Alice"]


def test_import_copies_local_tasks_once_without_duplicates():
    headers = auth(token())
    kept = new_id()
    local = [{"id": kept, "title": "From browser", "done": True}, {"id": new_id(), "title": "Also local", "done": False}]
    first = client.post("/api/student/personal-tasks/import", json={"tasks": local}, headers=headers)
    assert first.status_code == 200
    assert first.json()["imported"] == 2
    second = client.post("/api/student/personal-tasks/import", json={"tasks": local}, headers=headers)
    assert second.json()["imported"] == 0
    assert len([t for t in listed(headers) if t["id"] == kept]) == 1


def test_import_does_not_overwrite_a_task_changed_on_the_server():
    headers = auth(token())
    task = new_id()
    client.put(f"/api/student/personal-tasks/{task}", json={"title": "Server title"}, headers=headers)
    client.post("/api/student/personal-tasks/import", json={"tasks": [{"id": task, "title": "Old local", "done": False}]}, headers=headers)
    assert [t["title"] for t in listed(headers) if t["id"] == task] == ["Server title"]


def test_invalid_input_is_rejected():
    headers = auth(token())
    assert client.put(f"/api/student/personal-tasks/{new_id()}", json={"title": "   "}, headers=headers).status_code == 400
    assert client.put(f"/api/student/personal-tasks/{new_id()}", json={"done": True}, headers=headers).status_code == 400
    assert client.put(f"/api/student/personal-tasks/{'x' * 90}", json={"title": "Too long id"}, headers=headers).status_code == 400
    assert client.put(f"/api/student/personal-tasks/{new_id()}", json={"title": "x" * 121}, headers=headers).status_code == 400
    assert client.put(f"/api/student/personal-tasks/bad%20id", json={"title": "Bad"}, headers=headers).status_code == 400


def test_tasks_require_a_student_login():
    assert client.get("/api/student/personal-tasks").status_code in (401, 403)
    teacher = auth(token("teacher@univ.edu", "teacher123"))
    assert client.get("/api/student/personal-tasks", headers=teacher).status_code == 403
