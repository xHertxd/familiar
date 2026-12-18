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


def test_patient_blocked_from_caregiver_management_and_patient_delete():
    patient_id = uuid4()
    membership_id = uuid4()
    app.dependency_overrides[get_auth_context] = lambda: AuthContext(
        role="patient",
        user_id=None,
        patient_id=patient_id,
    )
    try:
        with TestClient(app) as client:
            assert client.get(f"/api/v1/caregiver/patients/{patient_id}/caregivers").status_code == 403
            assert (
                client.post(
                    f"/api/v1/caregiver/patients/{patient_id}/caregivers",
                    json={"email": "co@example.com"},
                ).status_code
                == 403
            )
            assert client.delete(f"/api/v1/caregiver/caregivers/{membership_id}").status_code == 403
            assert client.delete(f"/api/v1/caregiver/patients/{patient_id}").status_code == 403
    finally:
        app.dependency_overrides.clear()


def test_non_primary_caregiver_blocked_from_invite_and_delete(monkeypatch):
    caregiver_id = uuid4()
    patient_id = uuid4()
    app.dependency_overrides[require_caregiver] = lambda: AuthContext(
        role="caregiver",
        user_id=caregiver_id,
    )
    monkeypatch.setattr(
        "app.security.get_conn",
        lambda: _ScriptedConn([_FakeResult(row={"role": "caregiver"}) for _ in range(4)]),
    )
    try:
        with TestClient(app) as client:
            res_invite = client.post(
                f"/api/v1/caregiver/patients/{patient_id}/caregivers",
                json={"email": "second@example.com"},
            )
            res_delete = client.delete(f"/api/v1/caregiver/patients/{patient_id}")
        assert res_invite.status_code == 403
        assert res_delete.status_code == 403
    finally:
        app.dependency_overrides.clear()


def test_primary_caregiver_invite_and_delete_patient(monkeypatch):
    primary_id = uuid4()
    co_user_id = uuid4()
    patient_id = uuid4()
    membership_id = uuid4()
    now = datetime.now(timezone.utc)

    app.dependency_overrides[require_caregiver] = lambda: AuthContext(
        role="caregiver",
        user_id=primary_id,
    )
    monkeypatch.setattr(
        "app.routers.caregiver.verify_caregiver_patient_access",
        lambda ctx, pid, require_primary=False: None,
    )
    monkeypatch.setattr(
        "app.routers.caregiver._list_supabase_users",
        lambda: [{"id": str(co_user_id), "email": "helper@example.com"}],
    )

    invite_conn = _ScriptedConn(
        [
            _FakeResult(row=None),
            _FakeResult(
                row={
                    "id": membership_id,
                    "patient_id": patient_id,
                    "user_id": co_user_id,
                    "role": "caregiver",
                    "status": "active",
                    "created_at": now,
                }
            ),
            _FakeResult(),
        ]
    )
    monkeypatch.setattr("app.routers.caregiver.get_conn", lambda: invite_conn)
    with TestClient(app) as client:
        res_inv = client.post(
            f"/api/v1/caregiver/patients/{patient_id}/caregivers",
            json={"email": "helper@example.com", "role": "caregiver"},
        )
    assert res_inv.status_code == 201
    assert res_inv.json()["caregiver"]["email"] == "helper@example.com"

    deleted_paths = []
    monkeypatch.setattr("app.routers.caregiver.storage_service.delete_object", deleted_paths.append)
    del_conn = _ScriptedConn(
        [
            _FakeResult(rows=[{"storage_path": "patients/p/recordings/a.webm"}]),
            _FakeResult(rows=[{"avatar_storage_path": "patients/p/avatars/b.jpg"}]),
            _FakeResult(rows=[{"photo_storage_path": "patients/p/moments/c.jpg"}]),
            _FakeResult(row={"id": patient_id}),
        ]
    )
    monkeypatch.setattr("app.routers.caregiver.get_conn", lambda: del_conn)
    try:
        with TestClient(app) as client:
            res_del = client.delete(f"/api/v1/caregiver/patients/{patient_id}")
        assert res_del.status_code == 200
        assert res_del.json()["ok"] is True
        assert deleted_paths == [
            "patients/p/recordings/a.webm",
            "patients/p/avatars/b.jpg",
            "patients/p/moments/c.jpg",
        ]
    finally:
        app.dependency_overrides.clear()


def test_caregiver_recover_validates_email_and_sends_reset(monkeypatch):
    class _OkResp:
        status_code = 200

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, *args, **kwargs):
            return _OkResp()

    monkeypatch.setattr("app.routers.auth._require_supabase_auth_config", lambda: ("https://sb.local", "anon"))
    monkeypatch.setattr("app.routers.auth.httpx.Client", _FakeClient)
    with TestClient(app) as client:
        assert client.post("/api/v1/auth/caregiver/recover", json={"email": "bad-email"}).status_code == 422
        res = client.post("/api/v1/auth/caregiver/recover", json={"email": "caregiver@example.com"})
        assert res.status_code == 200
        assert res.json()["ok"] is True


def test_patient_blocked_from_moments_and_reassurance_routes():
    patient_id = uuid4()
    moment_id = uuid4()
    rec_id = uuid4()
    app.dependency_overrides[get_auth_context] = lambda: AuthContext(
        role="patient",
        user_id=None,
        patient_id=patient_id,
    )
    try:
        with TestClient(app) as client:
            assert client.get(f"/api/v1/caregiver/patients/{patient_id}/moments").status_code == 403
            assert (
                client.post(
                    f"/api/v1/caregiver/patients/{patient_id}/moments",
                    data={"title": "Picnic", "story_text": "Fun day"},
                ).status_code
                == 403
            )
            assert client.delete(f"/api/v1/caregiver/moments/{moment_id}").status_code == 403
            assert (
                client.patch(
                    f"/api/v1/caregiver/recordings/{rec_id}/reassurance",
                    json={"is_reassurance": True},
                ).status_code
                == 403
            )
    finally:
        app.dependency_overrides.clear()


def test_patient_moments_and_reassurance_recording_returned(monkeypatch):
    patient_id = uuid4()
    moment_id = uuid4()
    rec_id = uuid4()
    now = datetime.now(timezone.utc)

    app.dependency_overrides[get_auth_context] = lambda: AuthContext(
        role="patient",
        user_id=None,
        patient_id=patient_id,
    )
    monkeypatch.setattr("app.routers.patient._safe_signed_url", lambda p: f"https://signed.local/{p}" if p else None)

    moments_conn = _ScriptedConn(
        [
            _FakeResult(
                rows=[
                    {
                        "id": moment_id,
                        "title": "Sunday Cricket",
                        "story_text": "A joyful afternoon watching cricket with Rahul.",
                        "photo_storage_path": "patients/p/moments/c.jpg",
                        "person_profile_id": None,
                        "recording_id": rec_id,
                        "created_at": now,
                        "person_name": "Rahul",
                        "person_relationship": "Son",
                        "recording_title": "Calm message",
                        "recording_storage_path": "patients/p/recordings/c.webm",
                    }
                ]
            )
        ]
    )
    monkeypatch.setattr("app.routers.patient.get_conn", lambda: moments_conn)
    with TestClient(app) as client:
        res_m = client.get("/api/v1/patient/moments")
    assert res_m.status_code == 200
    m = res_m.json()["moments"][0]
    assert m["photo_url"] == "https://signed.local/patients/p/moments/c.jpg"
    assert m["playback_url"] == "https://signed.local/patients/p/recordings/c.webm"

    rec_conn = _ScriptedConn(
        [
            _FakeResult(rows=[]),
            _FakeResult(
                rows=[
                    {
                        "id": rec_id,
                        "person_profile_id": None,
                        "title": "You are safe at home",
                        "storage_path": "patients/p/recordings/calm.webm",
                        "mime_type": "audio/webm",
                        "duration_seconds": 12,
                        "is_reassurance": True,
                        "created_at": now,
                        "person_name": "Rahul",
                        "person_relationship": "Son",
                    }
                ]
            ),
            _FakeResult(row=None),
        ]
    )
    monkeypatch.setattr("app.routers.patient.get_conn", lambda: rec_conn)
    try:
        with TestClient(app) as client:
            res_r = client.get("/api/v1/patient/recordings")
        assert res_r.status_code == 200
        assert res_r.json()["reassurance_recording"]["id"] == str(rec_id)
    finally:
        app.dependency_overrides.clear()


def test_passkey_resolve_rp_and_origin():
    from app.services.passkey import resolve_rp_and_origin

    assert resolve_rp_and_origin("http://localhost:3000") == (
        "localhost",
        "http://localhost:3000",
    )
    assert resolve_rp_and_origin("https://familiar.xhertxd.me") == (
        "familiar.xhertxd.me",
        "https://familiar.xhertxd.me",
    )
    assert resolve_rp_and_origin("https://memocare.pages.dev/") == (
        "memocare.pages.dev",
        "https://memocare.pages.dev",
    )


def test_structured_error_codes_and_exceptions():
    from fastapi import APIRouter
    from app.exceptions import ErrorCode, NotFoundException, PinLockedException

    probe_router = APIRouter()

    @probe_router.get("/api/v1/_test/not-found")
    def _raise_not_found():
        raise NotFoundException("Safe place record not found.")

    @probe_router.get("/api/v1/_test/pin-locked")
    def _raise_pin_locked():
        raise PinLockedException("PIN locked for 5 minutes.", details={"retry_after_seconds": 300})

    @probe_router.get("/api/v1/_test/boom")
    def _raise_boom():
        raise RuntimeError("secret-db-password-never-leaks")

    app.include_router(probe_router)

    with TestClient(app, raise_server_exceptions=False) as client:
        res_404 = client.get("/api/v1/does-not-exist-anywhere")
        assert res_404.status_code == 404
        assert res_404.headers.get("X-Request-ID", "").startswith("req_")
        err_404 = res_404.json()["error"]
        assert err_404["code"] == ErrorCode.ROUTE_NOT_FOUND.value
        assert err_404["status"] == 404
        assert err_404["path"] == "/api/v1/does-not-exist-anywhere"

        res_nf = client.get("/api/v1/_test/not-found")
        assert res_nf.status_code == 404
        assert res_nf.json()["error"]["code"] == ErrorCode.NOT_FOUND.value

        res_pin = client.get("/api/v1/_test/pin-locked")
        assert res_pin.status_code == 423
        assert res_pin.json()["error"]["code"] == ErrorCode.AUTH_PIN_LOCKED.value
        assert res_pin.json()["error"]["details"]["retry_after_seconds"] == 300

        res_405 = client.delete("/api/v1/health")
        assert res_405.status_code == 405
        assert res_405.json()["error"]["code"] == ErrorCode.METHOD_NOT_ALLOWED.value

        res_500 = client.get("/api/v1/_test/boom")
        assert res_500.status_code == 500
        body_500 = res_500.json()["error"]
        assert body_500["code"] == ErrorCode.INTERNAL_SERVER_ERROR.value
        assert "secret-db-password-never-leaks" not in body_500["message"]


def test_cross_domain_session_bridge_handoff_and_cookies(monkeypatch):
    from app.security import issue_caregiver_unlock_jwt

    caregiver_id = uuid4()
    patient_id = uuid4()
    cg_jwt = issue_caregiver_unlock_jwt(caregiver_id, patient_id)

    with TestClient(app) as client:
        sync_res = client.post(
            "/api/v1/auth/session/sync",
            headers={"Authorization": f"Bearer {cg_jwt}"},
            json={"patient_id": str(patient_id)},
        )
        assert sync_res.status_code == 200
        assert sync_res.json()["synced"] is True
        assert sync_res.json()["mode"] == "caregiver"

        restore_res = client.get("/api/v1/auth/session/restore")
        assert restore_res.status_code == 200
        body = restore_res.json()
        assert body["authenticated"] is True
        assert body["mode"] == "caregiver"
        assert body["access_token"] == cg_jwt
        assert body["patient_id"] == str(patient_id)

        handoff_res = client.post(
            "/api/v1/auth/session/handoff",
            headers={"Authorization": f"Bearer {cg_jwt}"},
            json={"patient_id": str(patient_id)},
        )
        assert handoff_res.status_code == 200
        handoff_tok = handoff_res.json()["handoff_token"]

        with TestClient(app) as fresh_client:
            claim_res = fresh_client.post(
                "/api/v1/auth/session/claim",
                json={"token": handoff_tok},
            )
            assert claim_res.status_code == 200
            claimed = claim_res.json()
            assert claimed["authenticated"] is True
            assert claimed["mode"] == "caregiver"
            assert claimed["access_token"] == cg_jwt

        logout_res = client.post("/api/v1/auth/session/logout")
        assert logout_res.status_code == 200
        after_logout = client.get("/api/v1/auth/session/restore")
        assert after_logout.json()["authenticated"] is False


def test_caregiver_login_issues_long_lived_persistent_jwt(monkeypatch):
    import jwt as pyjwt
    from app.routers import auth as auth_router

    caregiver_id = uuid4()
    patient_id = uuid4()

    class _FakeResp:
        status_code = 200

        def json(self):
            return {
                "access_token": "short-lived-supabase-token",
                "refresh_token": "sb-refresh-tok",
                "user": {"id": str(caregiver_id), "email": "caregiver@example.com"},
            }

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, *args, **kwargs):
            return _FakeResp()

    monkeypatch.setattr(auth_router, "_require_supabase_auth_config", lambda: ("https://sb.local", "anon"))
    monkeypatch.setattr(auth_router.httpx, "Client", _FakeClient)
    monkeypatch.setattr(
        auth_router,
        "get_conn",
        lambda: _ScriptedConn([
            _FakeResult(
                rows=[
                    {
                        "id": patient_id,
                        "display_name": "Dadaji",
                        "timezone": "Asia/Kolkata",
                        "preferred_language": "en",
                        "role": "primary_caregiver",
                        "has_pin": True,
                    }
                ]
            )
        ]),
    )

    _BUCKETS.clear()
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/auth/caregiver/login",
            json={"email": "caregiver@example.com", "password": "secretpassword123"},
        )
        assert res.status_code == 200
        data = res.json()
        assert data["access_token"] != "short-lived-supabase-token"
        claims = pyjwt.decode(data["access_token"], options={"verify_signature": False})
        assert claims["iss"] == "familiar-api"
        assert claims["sub"] == str(caregiver_id)
        assert claims["role"] == "caregiver"
        assert claims["exp"] - claims["iat"] >= 60 * 60 * 24 * 365


def test_caregiver_delete_person_profile_and_patient_forbidden(monkeypatch) -> None:
    patient_id = uuid4()
    caregiver_id = uuid4()
    person_id = uuid4()

    class _FakeDeleteConn:
        def __init__(self) -> None:
            self.queries: list[str] = []

        def execute(self, sql: str, params=None):
            q = " ".join(sql.split())
            self.queries.append(q)
            if "FROM caregiver_memberships" in q:
                return _FakeResult(row={"role": "primary_caregiver"})
            if "SELECT patient_id, display_name, avatar_storage_path FROM person_profiles" in q:
                return _FakeResult(
                    row={
                        "patient_id": patient_id,
                        "display_name": "Rahul",
                        "avatar_storage_path": f"{patient_id}/avatar.jpg",
                    }
                )
            if "DELETE FROM person_profiles" in q:
                return _FakeResult(row={"id": person_id})
            return _FakeResult()

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

    deleted_storage: list[str] = []
    fake_conn = _FakeDeleteConn()
    monkeypatch.setattr("app.routers.caregiver.get_conn", lambda: fake_conn)
    monkeypatch.setattr("app.security.get_conn", lambda: fake_conn)
    monkeypatch.setattr(
        "app.routers.caregiver.storage_service.delete_object",
        lambda path: deleted_storage.append(path),
    )

    try:
        with TestClient(app) as client:
            app.dependency_overrides[get_auth_context] = lambda: AuthContext(
                role="caregiver",
                user_id=caregiver_id,
                patient_id=None,
            )
            res = client.delete(f"/api/v1/caregiver/people/{person_id}")
            assert res.status_code == 200
            assert res.json() == {"ok": True}
            assert deleted_storage == [f"{patient_id}/avatar.jpg"]
            assert any("DELETE FROM person_profiles" in q for q in fake_conn.queries)

            app.dependency_overrides[get_auth_context] = lambda: AuthContext(
                role="patient",
                user_id=None,
                patient_id=patient_id,
            )
            forbidden = client.delete(f"/api/v1/caregiver/people/{person_id}")
            assert forbidden.status_code == 403
    finally:
        app.dependency_overrides.clear()


