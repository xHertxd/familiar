from contextlib import contextmanager
from datetime import date, datetime, time, timezone
from uuid import uuid4

from fastapi.testclient import TestClient

from app.main import app
from app.security import AuthContext, get_auth_context
from app.services.face import FaceAnalysisResult, match_embeddings
from app.services.reminders import build_today_occurrences, reminder_occurs_on_date
from app.services.voice import classify_intent_deterministic
import app.routers.auth as auth_router
import app.routers.patient as patient_router

client = TestClient(app)


def test_patient_token_forbidden_on_all_caregiver_routes() -> None:
    patient_id = uuid4()
    person_id = uuid4()
    reminder_id = uuid4()
    contact_id = uuid4()
    recording_id = uuid4()

    app.dependency_overrides[get_auth_context] = lambda: AuthContext(
        role="patient",
        patient_id=patient_id,
        session_id=uuid4(),
    )
    try:
        routes = [
            ("GET", "/api/v1/caregiver/patients"),
            ("POST", "/api/v1/caregiver/patients"),
            ("PATCH", f"/api/v1/caregiver/patients/{patient_id}"),
            ("GET", f"/api/v1/caregiver/patients/{patient_id}/people"),
            ("POST", f"/api/v1/caregiver/patients/{patient_id}/people"),
            ("PATCH", f"/api/v1/caregiver/people/{person_id}"),
            ("DELETE", f"/api/v1/caregiver/people/{person_id}"),
            ("GET", f"/api/v1/caregiver/patients/{patient_id}/recordings"),
            ("DELETE", f"/api/v1/caregiver/recordings/{recording_id}"),
            ("GET", f"/api/v1/caregiver/patients/{patient_id}/reminders"),
            ("POST", f"/api/v1/caregiver/patients/{patient_id}/reminders"),
            ("PATCH", f"/api/v1/caregiver/reminders/{reminder_id}"),
            ("DELETE", f"/api/v1/caregiver/reminders/{reminder_id}"),
            ("GET", f"/api/v1/caregiver/patients/{patient_id}/contacts"),
            ("POST", f"/api/v1/caregiver/patients/{patient_id}/contacts"),
            ("PATCH", f"/api/v1/caregiver/contacts/{contact_id}"),
            ("GET", f"/api/v1/caregiver/patients/{patient_id}/audit"),
            ("GET", f"/api/v1/caregiver/patients/{patient_id}/telemetry/recognition"),
        ]
        for method, path in routes:
            resp = client.request(method, path, json={})
            assert resp.status_code == 403, f"Expected 403 on {method} {path}, got {resp.status_code}"
    finally:
        app.dependency_overrides.clear()


def test_patient_people_never_exposes_private_notes(monkeypatch) -> None:
    patient_id = uuid4()
    person_id = uuid4()

    class FakeCursor:
        def __init__(self, rows):
            self._rows = rows

        def fetchall(self):
            return self._rows

    class FakeConn:
        def execute(self, sql, _params=()):
            if "FROM person_profiles" in sql:
                assert "private_notes" not in sql
                return FakeCursor(
                    [
                        {
                            "id": person_id,
                            "display_name": "Rahul",
                            "relationship": "Son",
                            "introduction": "Visits every Sunday.",
                            "conversation_prompt": "Ask about cricket.",
                            "phonetic_aliases": ["Raahul"],
                            "avatar_storage_path": None,
                        }
                    ]
                )
            return FakeCursor([])

    @contextmanager
    def fake_get_conn():
        yield FakeConn()

    monkeypatch.setattr(patient_router, "get_conn", fake_get_conn)
    app.dependency_overrides[get_auth_context] = lambda: AuthContext(
        role="patient",
        patient_id=patient_id,
        session_id=uuid4(),
    )
    try:
        resp = client.get("/api/v1/patient/people")
        assert resp.status_code == 200
        body = resp.json()
        assert len(body["people"]) == 1
        assert "private_notes" not in body["people"][0]
        assert body["people"][0]["display_name"] == "Rahul"
    finally:
        app.dependency_overrides.clear()


def test_reminder_recurrence_and_occurrences() -> None:
    monday = date(2026, 12, 14)
    saturday = date(2026, 12, 19)

    assert reminder_occurs_on_date(
        recurrence_rule="weekdays",
        days_of_week=[],
        start_date=monday,
        target_date=monday,
    )
    assert not reminder_occurs_on_date(
        recurrence_rule="weekdays",
        days_of_week=[],
        start_date=monday,
        target_date=saturday,
    )
    assert reminder_occurs_on_date(
        recurrence_rule="weekly",
        days_of_week=[5],  # Saturday
        start_date=monday,
        target_date=saturday,
    )

    rem_id = uuid4()
    now_utc = datetime(2026, 12, 14, 4, 0, tzinfo=timezone.utc)  # 09:30 IST
    occurrences, next_due = build_today_occurrences(
        reminders=[
            {
                "id": rem_id,
                "title": "Morning Tea",
                "instruction": "Have warm tea",
                "time_of_day": time(9, 0),
                "timezone": "Asia/Kolkata",
                "recurrence_rule": "daily",
                "days_of_week": [],
                "start_date": monday,
                "status": "active",
            }
        ],
        events=[],
        now_utc=now_utc,
    )
    assert len(occurrences) == 1
    assert occurrences[0]["status"] == "scheduled"
    assert occurrences[0]["is_due"] is True
    assert next_due is not None and next_due["title"] == "Morning Tea"


def test_voice_deterministic_fallback_intents() -> None:
    people = [
        {"id": uuid4(), "display_name": "Rahul", "phonetic_aliases": ["Raahul", "राहुल"], "relationship": "Son"}
    ]
    recordings = [
        {"id": uuid4(), "person_profile_id": people[0]["id"], "title": "Sunday Hello"}
    ]

    intent, _, person, rec = classify_intent_deterministic("Play Raahul voice message", people, recordings)
    assert intent == "PLAY_RECORDING"
    assert person is not None and person["display_name"] == "Rahul"
    assert rec is not None and rec["title"] == "Sunday Hello"

    intent_help, _, _, _ = classify_intent_deterministic("I need help please call someone", people, recordings)
    assert intent_help == "REQUEST_HELP"

    intent_who, _, _, _ = classify_intent_deterministic("Who is this person?", people, recordings)
    assert intent_who == "IDENTIFY_PERSON"

    intent_nav, _, _, _ = classify_intent_deterministic("Take me home please", people, recordings)
    assert intent_nav == "NAVIGATE_HOME"


def test_face_three_state_matching() -> None:
    p1 = str(uuid4())
    p2 = str(uuid4())
    probe = [1.0, 0.0, 0.0]

    # Clear MATCH above threshold and margin
    res_match = match_embeddings(
        probe,
        [
            {"person_profile_id": p1, "embedding": [0.9, 0.1, 0.0]},
            {"person_profile_id": p2, "embedding": [0.1, 0.9, 0.0]},
        ],
        t_match=0.45,
        t_margin=0.08,
    )
    assert res_match["state"] == "MATCH"
    assert res_match["matched_profile_id"] == p1

    # Too close between top-1 and top-2 -> UNCERTAIN (never guess!)
    res_uncertain = match_embeddings(
        probe,
        [
            {"person_profile_id": p1, "embedding": [0.8, 0.6, 0.0]},
            {"person_profile_id": p2, "embedding": [0.78, 0.62, 0.0]},
        ],
        t_match=0.45,
        t_margin=0.08,
    )
    assert res_uncertain["state"] == "UNCERTAIN"
    assert res_uncertain["matched_profile_id"] is None

    # Below threshold -> UNKNOWN
    res_unknown = match_embeddings(
        probe,
        [{"person_profile_id": p1, "embedding": [0.1, 0.95, 0.0]}],
        t_match=0.45,
        t_margin=0.08,
    )
    assert res_unknown["state"] == "UNKNOWN"
    assert res_unknown["matched_profile_id"] is None


def test_reminder_event_client_idempotency(monkeypatch) -> None:
    patient_id = uuid4()
    reminder_id = uuid4()
    event_uuid = uuid4()
    stored_event = {
        "id": uuid4(),
        "reminder_id": reminder_id,
        "patient_id": patient_id,
        "scheduled_for": datetime(2026, 12, 17, 9, 0, tzinfo=timezone.utc),
        "event_type": "acknowledged",
        "actor_type": "patient",
        "client_event_id": event_uuid,
        "occurred_at": datetime(2026, 12, 17, 9, 5, tzinfo=timezone.utc),
    }
    state = {"inserted": False}

    class FakeCursor:
        def __init__(self, row):
            self._row = row

        def fetchone(self):
            return self._row

    class FakeConn:
        def execute(self, sql, _params=()):
            if "FROM reminders" in sql:
                return FakeCursor({"id": reminder_id})
            if "WHERE client_event_id = %s" in sql:
                return FakeCursor(stored_event if state["inserted"] else None)
            if "INSERT INTO reminder_events" in sql:
                state["inserted"] = True
                return FakeCursor(stored_event)
            return FakeCursor(None)

    @contextmanager
    def fake_get_conn():
        yield FakeConn()

    monkeypatch.setattr(patient_router, "get_conn", fake_get_conn)
    app.dependency_overrides[get_auth_context] = lambda: AuthContext(
        role="patient",
        patient_id=patient_id,
        session_id=uuid4(),
    )
    try:
        payload = {
            "scheduled_for": "2026-12-17T09:00:00Z",
            "event_type": "acknowledged",
            "client_event_id": str(event_uuid),
        }
        first = client.post(f"/api/v1/patient/reminders/{reminder_id}/events", json=payload)
        assert first.status_code == 201
        assert first.json()["idempotent_replay"] is False

        second = client.post(f"/api/v1/patient/reminders/{reminder_id}/events", json=payload)
        assert second.status_code == 201
        assert second.json()["idempotent_replay"] is True
    finally:
        app.dependency_overrides.clear()


def test_deactivated_profile_never_matches_in_recognition(monkeypatch) -> None:
    patient_id = uuid4()
    logged_states: list[str] = []

    def fake_analyze(_bytes, extract_avatar=False):
        return FaceAnalysisResult(
            state="OK",
            reason="ok",
            embedding=[1.0] + [0.0] * 511,
            detector_score=0.99,
            quality_metrics={"face_count": 1},
        )

    class FakeCursor:
        def __init__(self, rows=None):
            self._rows = rows or []

        def fetchall(self):
            return self._rows

    class FakeConn:
        def execute(self, sql, params=()):
            if "FROM face_enrolments" in sql:
                # Contract check: deactivated profiles and revoked enrolments are filtered in SQL
                assert "pp.is_active = true" in sql
                assert "fe.revoked_at IS NULL" in sql
                return FakeCursor([])
            if "INSERT INTO recognition_attempts" in sql:
                logged_states.append(params[2])
            return FakeCursor([])

    @contextmanager
    def fake_get_conn():
        yield FakeConn()

    monkeypatch.setattr(patient_router, "analyze_single_face_frame", fake_analyze)
    monkeypatch.setattr(patient_router, "get_conn", fake_get_conn)
    app.dependency_overrides[get_auth_context] = lambda: AuthContext(
        role="patient",
        patient_id=patient_id,
        session_id=uuid4(),
    )
    try:
        resp = client.post(
            "/api/v1/patient/recognition",
            files={"file": ("probe.jpg", b"fake-jpeg-bytes", "image/jpeg")},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["state"] == "UNKNOWN"
        assert body["person"] is None
        assert logged_states == ["UNKNOWN"]
    finally:
        app.dependency_overrides.clear()


def test_webauthn_options_and_rbac(monkeypatch) -> None:
    patient_id = uuid4()
    user_id = uuid4()

    # Patient token must be blocked from caregiver WebAuthn registration
    app.dependency_overrides[get_auth_context] = lambda: AuthContext(
        role="patient",
        patient_id=patient_id,
        session_id=uuid4(),
    )
    try:
        forbidden = client.post("/api/v1/auth/webauthn/register/options", json={})
        assert forbidden.status_code == 403
    finally:
        app.dependency_overrides.clear()

    class FakeCursor:
        def __init__(self, rows):
            self._rows = rows

        def fetchall(self):
            return self._rows

    class FakeConn:
        def execute(self, sql, _params=()):
            if "FROM webauthn_credentials" in sql:
                return FakeCursor([{"credential_id": "dGVzdC1jcmVk"}])
            return FakeCursor([])

    @contextmanager
    def fake_get_conn():
        yield FakeConn()

    monkeypatch.setattr(auth_router, "get_conn", fake_get_conn)
    app.dependency_overrides[get_auth_context] = lambda: AuthContext(
        role="caregiver",
        user_id=user_id,
    )
    try:
        reg_opts = client.post(
            "/api/v1/auth/webauthn/register/options",
            headers={"Origin": "http://localhost:3000"},
            json={"device_name": "Laptop"},
        )
        assert reg_opts.status_code == 200
        assert "challenge" in reg_opts.json()["options"]
        assert "challenge_token" in reg_opts.json()
    finally:
        app.dependency_overrides.clear()

    unlock_opts = client.post(
        "/api/v1/auth/webauthn/unlock/options",
        headers={"Origin": "http://localhost:3000"},
        json={"patient_id": str(patient_id)},
    )
    assert unlock_opts.status_code == 200
    assert "challenge" in unlock_opts.json()["options"]
