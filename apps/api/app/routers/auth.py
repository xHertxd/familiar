from datetime import datetime, timedelta, timezone
from uuid import UUID
import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field

from app.config import get_settings
from app.db import get_conn
from app.security import (
    AuthContext,
    hash_secret,
    issue_caregiver_unlock_jwt,
    require_caregiver,
    verify_caregiver_patient_access,
    verify_secret,
)

router = APIRouter(prefix="/auth", tags=["auth"])


class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    patient_name: str = Field(default="My Loved One", min_length=1, max_length=120)
    timezone: str = "Asia/Kolkata"
    preferred_language: str = Field(default="en", pattern="^(en|hi)$")


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class SetPinRequest(BaseModel):
    patient_id: UUID
    pin: str = Field(pattern=r"^\d{4,6}$")


class PinUnlockRequest(BaseModel):
    patient_id: UUID
    pin: str = Field(pattern=r"^\d{4,6}$")


def _require_supabase_auth_config() -> tuple[str, str]:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth is not configured in .env yet.",
        )
    return settings.supabase_url.rstrip("/"), settings.supabase_anon_key


@router.post("/caregiver/signup")
def caregiver_signup(body: SignupRequest) -> dict:
    sb_url, sb_anon = _require_supabase_auth_config()
    with httpx.Client(timeout=15.0) as client:
        resp = client.post(
            f"{sb_url}/auth/v1/signup",
            headers={"apikey": sb_anon, "Content-Type": "application/json"},
            json={"email": body.email, "password": body.password},
        )
    data = resp.json()
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=data.get("msg") or data.get("error_description") or "Signup failed.",
        )

    user = data.get("user") or data
    user_id_raw = user.get("id")
    session = data.get("session")
    patient_id = None

    if user_id_raw:
        user_id = UUID(user_id_raw)
        with get_conn() as conn:
            patient = conn.execute(
                """
                INSERT INTO patients (display_name, timezone, preferred_language)
                VALUES (%s, %s, %s)
                RETURNING id, display_name, timezone, preferred_language
                """,
                (body.patient_name.strip(), body.timezone, body.preferred_language),
            ).fetchone()
            patient_id = str(patient["id"])
            conn.execute(
                """
                INSERT INTO caregiver_memberships (patient_id, user_id, role, status)
                VALUES (%s, %s, 'primary_caregiver', 'active')
                """,
                (patient["id"], user_id),
            )

    return {
        "user": {"id": user_id_raw, "email": user.get("email")},
        "access_token": session.get("access_token") if session else None,
        "refresh_token": session.get("refresh_token") if session else None,
        "patient_id": patient_id,
        "email_confirmation_required": session is None,
    }


@router.post("/caregiver/login")
def caregiver_login(body: LoginRequest) -> dict:
    sb_url, sb_anon = _require_supabase_auth_config()
    with httpx.Client(timeout=15.0) as client:
        resp = client.post(
            f"{sb_url}/auth/v1/token?grant_type=password",
            headers={"apikey": sb_anon, "Content-Type": "application/json"},
            json={"email": body.email, "password": body.password},
        )
    data = resp.json()
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=data.get("error_description") or data.get("msg") or "Invalid credentials.",
        )

    user = data.get("user") or {}
    user_id = UUID(user["id"])
    with get_conn() as conn:
        patients = conn.execute(
            """
            SELECT p.id, p.display_name, p.timezone, p.preferred_language,
                   cm.role, (cm.pin_hash IS NOT NULL) AS has_pin
            FROM patients p
            JOIN caregiver_memberships cm ON cm.patient_id = p.id
            WHERE cm.user_id = %s AND cm.status = 'active'
            ORDER BY p.created_at ASC
            """,
            (user_id,),
        ).fetchall()

    return {
        "access_token": data["access_token"],
        "refresh_token": data.get("refresh_token"),
        "user": {"id": str(user_id), "email": user.get("email")},
        "patients": patients,
    }


@router.post("/caregiver/pin")
def set_caregiver_pin(body: SetPinRequest, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    verify_caregiver_patient_access(ctx, body.patient_id)
    pin_digest = hash_secret(body.pin)
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE caregiver_memberships
            SET pin_hash = %s, pin_failed_attempts = 0, pin_locked_until = NULL, updated_at = now()
            WHERE patient_id = %s AND user_id = %s AND status = 'active'
            """,
            (pin_digest, body.patient_id, ctx.user_id),
        )
        conn.execute(
            """
            INSERT INTO audit_events (patient_id, actor_id, action, resource_type, change_summary)
            VALUES (%s, %s, 'pin_updated', 'caregiver_membership', '{"pin_configured": true}'::jsonb)
            """,
            (body.patient_id, ctx.user_id),
        )
    return {"ok": True}


@router.post("/caregiver/unlock")
def unlock_caregiver_with_pin(body: PinUnlockRequest) -> dict:
    now = datetime.now(timezone.utc)
    with get_conn() as conn:
        memberships = conn.execute(
            """
            SELECT id, user_id, pin_hash, pin_failed_attempts, pin_locked_until
            FROM caregiver_memberships
            WHERE patient_id = %s AND status = 'active' AND pin_hash IS NOT NULL
            """,
            (body.patient_id,),
        ).fetchall()

        if not memberships:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No quick-unlock PIN is configured. Please sign in with email and password.",
            )

        locked = [m for m in memberships if m["pin_locked_until"] and m["pin_locked_until"] > now]
        if len(locked) == len(memberships):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed PIN attempts. Try again in a few minutes or sign in with password.",
            )

        matched = None
        for m in memberships:
            if m["pin_locked_until"] and m["pin_locked_until"] > now:
                continue
            if verify_secret(m["pin_hash"], body.pin):
                matched = m
                break

        if matched is None:
            for m in memberships:
                if m["pin_locked_until"] and m["pin_locked_until"] > now:
                    continue
                attempts = m["pin_failed_attempts"] + 1
                lock_until = now + timedelta(minutes=5) if attempts >= 5 else None
                conn.execute(
                    """
                    UPDATE caregiver_memberships
                    SET pin_failed_attempts = %s, pin_locked_until = %s, updated_at = now()
                    WHERE id = %s
                    """,
                    (attempts, lock_until, m["id"]),
                )
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect PIN.")

        conn.execute(
            """
            UPDATE caregiver_memberships
            SET pin_failed_attempts = 0, pin_locked_until = NULL, updated_at = now()
            WHERE id = %s
            """,
            (matched["id"],),
        )

    token = issue_caregiver_unlock_jwt(matched["user_id"], body.patient_id)
    return {"access_token": token, "patient_id": str(body.patient_id), "unlock_method": "pin"}
