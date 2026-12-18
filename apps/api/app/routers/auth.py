from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field

from app.audit import record_audit_event
from app.config import get_settings
from app.db import get_conn
from app.ratelimit import rate_limit
from app.security import (
    AuthContext,
    hash_secret,
    issue_caregiver_unlock_jwt,
    require_caregiver,
    verify_caregiver_patient_access,
    verify_secret,
)
from app.services.passkey import (
    build_registration_options,
    build_unlock_options,
    verify_registration_payload,
    verify_unlock_payload,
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


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=512)


class RecoverRequest(BaseModel):
    email: EmailStr
    redirect_to: str | None = Field(default=None, max_length=300)


class SetPinRequest(BaseModel):
    patient_id: UUID
    pin: str = Field(pattern=r"^\d{4,6}$")


class PinUnlockRequest(BaseModel):
    patient_id: UUID
    pin: str = Field(pattern=r"^\d{4,6}$")


class WebAuthnRegisterOptionsRequest(BaseModel):
    device_name: str = Field(default="Caregiver Device", min_length=1, max_length=100)


class WebAuthnRegisterVerifyRequest(BaseModel):
    patient_id: UUID | None = None
    device_name: str = Field(default="Caregiver Device", min_length=1, max_length=100)
    challenge_token: str
    credential: dict[str, Any]


class WebAuthnUnlockOptionsRequest(BaseModel):
    patient_id: UUID


class WebAuthnUnlockVerifyRequest(BaseModel):
    patient_id: UUID
    challenge_token: str
    credential: dict[str, Any]


def _require_supabase_auth_config() -> tuple[str, str]:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth is not configured in .env yet.",
        )
    return settings.supabase_url.rstrip("/"), settings.supabase_anon_key


@router.post("/caregiver/signup", dependencies=[Depends(rate_limit("caregiver_signup", 10, 60))])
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


@router.post("/caregiver/login", dependencies=[Depends(rate_limit("caregiver_login", 15, 60))])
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


@router.post("/caregiver/refresh", dependencies=[Depends(rate_limit("caregiver_refresh", 20, 60))])
def caregiver_refresh(body: RefreshRequest) -> dict:
    """Exchange a Supabase refresh_token for a fresh access_token + refresh_token."""
    sb_url, sb_anon = _require_supabase_auth_config()
    with httpx.Client(timeout=15.0) as client:
        resp = client.post(
            f"{sb_url}/auth/v1/token?grant_type=refresh_token",
            headers={"apikey": sb_anon, "Content-Type": "application/json"},
            json={"refresh_token": body.refresh_token},
        )
    try:
        data = resp.json()
    except Exception:
        data = {}
    if resp.status_code >= 400 or not data.get("access_token"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=data.get("error_description") or data.get("msg") or "Session expired. Please sign in again.",
        )
    user = data.get("user") or {}
    return {
        "access_token": data["access_token"],
        "refresh_token": data.get("refresh_token") or body.refresh_token,
        "user": {"id": str(user.get("id", "")), "email": user.get("email")},
    }


@router.post("/caregiver/recover", dependencies=[Depends(rate_limit("caregiver_recover", 5, 60))])
def caregiver_recover_password(body: RecoverRequest) -> dict:
    """Trigger a password-reset email via Supabase Auth without revealing account existence."""
    sb_url, sb_anon = _require_supabase_auth_config()
    payload: dict[str, Any] = {"email": body.email}
    if body.redirect_to:
        payload["redirect_to"] = body.redirect_to
    try:
        with httpx.Client(timeout=15.0) as client:
            client.post(
                f"{sb_url}/auth/v1/recover",
                headers={"apikey": sb_anon, "Content-Type": "application/json"},
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach recovery service. Please try again.",
        ) from exc

    return {
        "ok": True,
        "message": "If an account exists for that email, a password reset link has been sent.",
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


@router.post("/caregiver/unlock", dependencies=[Depends(rate_limit("caregiver_unlock", 12, 60))])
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


@router.post("/webauthn/register/options")
def webauthn_register_options(
    request: Request,
    body: WebAuthnRegisterOptionsRequest | None = None,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT credential_id FROM webauthn_credentials WHERE user_id = %s",
            (ctx.user_id,),
        ).fetchall()
    options, challenge_token = build_registration_options(
        user_id=ctx.user_id,
        user_label=f"caregiver-{str(ctx.user_id)[:8]}",
        existing_credential_ids=[r["credential_id"] for r in existing],
        origin_header=request.headers.get("origin"),
    )
    return {
        "options": options,
        "challenge_token": challenge_token,
        "registered_count": len(existing),
    }


@router.post("/webauthn/register/verify", status_code=status.HTTP_201_CREATED)
def webauthn_register_verify(
    request: Request,
    body: WebAuthnRegisterVerifyRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    try:
        verified = verify_registration_payload(
            credential=body.credential,
            challenge_token=body.challenge_token,
            user_id=ctx.user_id,
            origin_header=request.headers.get("origin"),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Passkey registration verification failed: {exc}",
        ) from exc

    with get_conn() as conn:
        row = conn.execute(
            """
            INSERT INTO webauthn_credentials (user_id, credential_id, public_key, sign_count, device_name)
            VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (credential_id) DO UPDATE
            SET public_key = EXCLUDED.public_key, sign_count = EXCLUDED.sign_count, device_name = EXCLUDED.device_name
            RETURNING id, credential_id, device_name, created_at
            """,
            (
                ctx.user_id,
                verified["credential_id"],
                verified["public_key"],
                verified["sign_count"],
                body.device_name.strip(),
            ),
        ).fetchone()
        if body.patient_id is not None:
            verify_caregiver_patient_access(ctx, body.patient_id)
            record_audit_event(
                conn,
                patient_id=body.patient_id,
                actor_id=ctx.user_id,
                action="webauthn_registered",
                resource_type="webauthn_credential",
                resource_id=row["id"],
                change_summary={"device_name": body.device_name.strip()},
            )
    return {"credential": row}


@router.post("/webauthn/unlock/options")
def webauthn_unlock_options(
    request: Request,
    body: WebAuthnUnlockOptionsRequest,
) -> dict:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT wc.credential_id
            FROM webauthn_credentials wc
            JOIN caregiver_memberships cm ON cm.user_id = wc.user_id
            WHERE cm.patient_id = %s AND cm.status = 'active'
            """,
            (body.patient_id,),
        ).fetchall()

    if not rows:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No passkeys registered for this patient's caregivers yet. Use PIN or password, or add a Passkey in Caregiver Settings.",
        )

    options, challenge_token = build_unlock_options(
        patient_id=body.patient_id,
        credential_ids=[r["credential_id"] for r in rows],
        origin_header=request.headers.get("origin"),
    )
    return {"options": options, "challenge_token": challenge_token}


@router.post("/webauthn/unlock/verify")
def webauthn_unlock_verify(
    request: Request,
    body: WebAuthnUnlockVerifyRequest,
) -> dict:
    raw_id = body.credential.get("rawId")
    cred_id = body.credential.get("id")
    candidate_ids = list(
        dict.fromkeys(
            cid.rstrip("=")
            for cid in (raw_id, cred_id)
            if isinstance(cid, str) and cid
        )
    )
    if not candidate_ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing credential id.")

    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT wc.id, wc.user_id, wc.public_key, wc.sign_count
            FROM webauthn_credentials wc
            JOIN caregiver_memberships cm ON cm.user_id = wc.user_id
            WHERE wc.credential_id = ANY(%s) AND cm.patient_id = %s AND cm.status = 'active'
            LIMIT 1
            """,
            (candidate_ids, body.patient_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Passkey not recognized.")

        try:
            new_sign_count = verify_unlock_payload(
                credential=body.credential,
                challenge_token=body.challenge_token,
                patient_id=body.patient_id,
                stored_public_key_b64=row["public_key"],
                current_sign_count=row["sign_count"],
                origin_header=request.headers.get("origin"),
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Passkey verification failed: {exc}",
            ) from exc

        conn.execute(
            "UPDATE webauthn_credentials SET sign_count = %s, last_used_at = now() WHERE id = %s",
            (new_sign_count, row["id"]),
        )

    token = issue_caregiver_unlock_jwt(row["user_id"], body.patient_id)
    return {"access_token": token, "patient_id": str(body.patient_id), "unlock_method": "webauthn"}
