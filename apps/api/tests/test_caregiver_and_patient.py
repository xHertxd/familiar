from contextlib import contextmanager
from datetime import date, datetime, time, timezone
from uuid import uuid4

from fastapi.testclient import TestClient

from app.main import app
from app.security import AuthContext, get_auth_context
from app.services.face import match_embeddings
from app.services.reminders import build_today_occurrences, reminder_occurs_on_date
from app.services.voice import classify_intent_deterministic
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
