from datetime import datetime, time, timezone
from uuid import uuid4

from fastapi.testclient import TestClient

from app.main import app
from app.ratelimit import _BUCKETS
from app.security import AuthContext, get_auth_context, require_caregiver


class _FakeResult:
    def __init__(self, row=None, rows=None):
        self._row = row
        self._rows = rows or []

    def fetchone(self):
        return self._row

    def fetchall(self):
        return list(self._rows)


class _ScriptedConn:
    def __init__(self, responses):
        self._responses = list(responses)
        self.queries = []

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def execute(self, sql, params=None):
        self.queries.append((sql, params))
        if not self._responses:
            return _FakeResult()
        return self._responses.pop(0)


def test_patient_token_blocked_on_digest_and_sessions():
    patient_id = uuid4()
    app.dependency_overrides[get_auth_context] = lambda: AuthContext(
        role="patient",
        user_id=None,
        patient_id=patient_id,
    )
    try:
        with TestClient(app) as client:
            res_digest = client.get(f"/api/v1/caregiver/patients/{patient_id}/digest")
            res_sessions = client.get(f"/api/v1/caregiver/patients/{patient_id}/patient-sessions")
        assert res_digest.status_code == 403
        assert res_sessions.status_code == 403
    finally:
        app.dependency_overrides.clear()


def test_caregiver_digest_and_paired_sessions(monkeypatch):
    caregiver_id = uuid4()
    patient_id = uuid4()
    rem_id = uuid4()
    app.dependency_overrides[require_caregiver] = lambda: AuthContext(
        role="caregiver",
        user_id=caregiver_id,
        patient_id=None,
    )
    monkeypatch.setattr("app.routers.caregiver.verify_caregiver_patient_access", lambda ctx, pid: None)

    now = datetime.now(timezone.utc)
    digest_conn = _ScriptedConn(
        [
            _FakeResult(
                row={
                    "id": patient_id,
                    "display_name": "Nani",
                    "timezone": "UTC",
                    "preferred_language": "hi",
                }
            ),
            _FakeResult(
                rows=[
                    {
                        "id": rem_id,
                        "patient_id": patient_id,
                        "title": "Morning Medicine",
                        "instruction": "Take with warm water",
                        "time_of_day": time(0, 1),
                        "timezone": "UTC",
                        "recurrence_rule": "daily",
                        "days_of_week": [],
                        "start_date": now.date(),
                        "status": "active",
                    }
                ]
            ),
            _FakeResult(rows=[]),
            _FakeResult(
                rows=[
                    {
                        "id": uuid4(),
                        "trigger_source": "manual_button",
                        "status": "confirmed",
                        "created_at": now,
                    }
                ]
            ),
            _FakeResult(
                rows=[
                    {
                        "id": uuid4(),
                        "input_mode": "voice",
                        "language": "hi",
                        "transcript_text": "मेरी अगली दवा कब है",
                        "mapped_intent": "GET_NEXT_REMINDER",
                        "confidence": 0.9,
                        "was_resolved": True,
                        "latency_ms": 42,
                        "created_at": now,
                    }
                ]
            ),
        ]
    )

    monkeypatch.setattr("app.routers.caregiver.get_conn", lambda: digest_conn)
    try:
        with TestClient(app) as client:
            res = client.get(f"/api/v1/caregiver/patients/{patient_id}/digest")
        assert res.status_code == 200
        body = res.json()
        assert body["patient"]["preferred_language"] == "hi"
        assert body["reminders_summary"]["total_today"] == 1
        assert body["reminders_summary"]["pending_count"] == 1
        assert len(body["recent_help_requests"]) == 1
        assert len(body["recent_voice_interactions"]) == 1
    finally:
        app.dependency_overrides.clear()


def test_caregiver_sessions_list_and_people_enrolments(monkeypatch):
    caregiver_id = uuid4()
    patient_id = uuid4()
    person_id = uuid4()
    enrolment_id = uuid4()
    session_id = uuid4()
    now = datetime.now(timezone.utc)

    app.dependency_overrides[require_caregiver] = lambda: AuthContext(
        role="caregiver",
        user_id=caregiver_id,
        patient_id=None,
    )
    monkeypatch.setattr("app.routers.caregiver.verify_caregiver_patient_access", lambda ctx, pid: None)

    sess_conn = _ScriptedConn(
        [
            _FakeResult(
                rows=[
                    {
                        "id": session_id,
                        "patient_id": patient_id,
                        "device_label": "Living Room iPad",
                        "expires_at": now,
                        "created_at": now,
                    }
                ]
            )
        ]
    )
    monkeypatch.setattr("app.routers.caregiver.get_conn", lambda: sess_conn)
    with TestClient(app) as client:
        res_sess = client.get(f"/api/v1/caregiver/patients/{patient_id}/patient-sessions")
    assert res_sess.status_code == 200
    assert res_sess.json()["sessions"][0]["device_label"] == "Living Room iPad"

    ppl_conn = _ScriptedConn(
        [
            _FakeResult(
                rows=[
                    {
                        "id": person_id,
                        "patient_id": patient_id,
                        "display_name": "Asha",
                        "relationship": "Daughter",
                        "introduction": "Visits every Sunday",
                        "conversation_prompt": "Ask about Riya",
                        "private_notes": "Caregiver only",
                        "phonetic_aliases": [],
                        "avatar_storage_path": None,
                        "is_active": True,
                        "created_at": now,
                        "updated_at": now,
                        "enrolment_count": 1,
                    }
                ]
            ),
            _FakeResult(
                rows=[
                    {
                        "id": enrolment_id,
                        "person_profile_id": person_id,
                        "detector_score": 0.98,
                        "created_at": now,
                    }
                ]
            ),
        ]
    )
    monkeypatch.setattr("app.routers.caregiver.get_conn", lambda: ppl_conn)
    try:
        with TestClient(app) as client:
            res_ppl = client.get(f"/api/v1/caregiver/patients/{patient_id}/people")
        assert res_ppl.status_code == 200
        person = res_ppl.json()["people"][0]
        assert len(person["enrolments"]) == 1
        assert person["enrolments"][0]["id"] == str(enrolment_id)
    finally:
        app.dependency_overrides.clear()


def test_caregiver_refresh_requires_nonempty_token():
    with TestClient(app) as client:
        res = client.post("/api/v1/auth/caregiver/refresh", json={"refresh_token": ""})
    assert res.status_code == 422


def test_rate_limit_blocks_excessive_unlock_attempts(monkeypatch):
    _BUCKETS.clear()
    patient_id = uuid4()
    monkeypatch.setattr(
        "app.routers.auth.get_conn",
        lambda: _ScriptedConn([_FakeResult(rows=[]) for _ in range(20)]),
    )
    with TestClient(app) as client:
        statuses = [
            client.post(
                "/api/v1/auth/caregiver/unlock",
                json={"patient_id": str(patient_id), "pin": "1234"},
                headers={"X-Test-Rate-Limit": "1"},
            ).status_code
            for _ in range(13)
        ]
    _BUCKETS.clear()
    assert 429 in statuses
