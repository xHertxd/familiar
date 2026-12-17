from fastapi.testclient import TestClient
from app.main import app
from app.security import hash_secret, issue_caregiver_unlock_jwt, verify_secret
from uuid import uuid4

client = TestClient(app)


def test_health_endpoint() -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert "status" in body
    assert "database" in body
    assert "ai" in body


def test_unauthenticated_caregiver_route_rejected() -> None:
    resp = client.get("/api/v1/caregiver/patients")
    assert resp.status_code == 401


def test_unauthenticated_patient_route_rejected() -> None:
    resp = client.get("/api/v1/patient/profile")
    assert resp.status_code == 401


def test_pin_hash_and_caregiver_jwt() -> None:
    digest = hash_secret("2580")
    assert verify_secret(digest, "2580") is True
    assert verify_secret(digest, "0000") is False

    token = issue_caregiver_unlock_jwt(uuid4(), uuid4())
    assert isinstance(token, str) and len(token) > 20
