from datetime import datetime, timedelta, timezone
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.config import get_settings
from app.db import get_conn
from app.security import (
    AuthContext,
    generate_opaque_token,
    hash_token,
    require_caregiver,
    verify_caregiver_patient_access,
)

router = APIRouter(prefix="/caregiver", tags=["caregiver"])


class CreatePatientRequest(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    timezone: str = "Asia/Kolkata"
    preferred_language: str = Field(default="en", pattern="^(en|hi)$")


class PatientSessionRequest(BaseModel):
    device_label: str = Field(default="Patient Web App", min_length=1, max_length=80)


@router.get("/patients")
def list_patients(ctx: AuthContext = Depends(require_caregiver)) -> dict:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT p.id, p.display_name, p.timezone, p.preferred_language,
                   p.care_preferences, cm.role, (cm.pin_hash IS NOT NULL) AS has_pin
            FROM patients p
            JOIN caregiver_memberships cm ON cm.patient_id = p.id
            WHERE cm.user_id = %s AND cm.status = 'active'
            ORDER BY p.created_at ASC
            """,
            (ctx.user_id,),
        ).fetchall()
    return {"patients": rows}


@router.post("/patients", status_code=status.HTTP_201_CREATED)
def create_patient(body: CreatePatientRequest, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    with get_conn() as conn:
        patient = conn.execute(
            """
            INSERT INTO patients (display_name, timezone, preferred_language)
            VALUES (%s, %s, %s)
            RETURNING id, display_name, timezone, preferred_language, care_preferences, created_at
            """,
            (body.display_name.strip(), body.timezone, body.preferred_language),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO caregiver_memberships (patient_id, user_id, role, status)
            VALUES (%s, %s, 'primary_caregiver', 'active')
            """,
            (patient["id"], ctx.user_id),
        )
        conn.execute(
            """
            INSERT INTO audit_events (patient_id, actor_id, action, resource_type, resource_id, change_summary)
            VALUES (%s, %s, 'created', 'patient', %s, %s::jsonb)
            """,
            (patient["id"], ctx.user_id, patient["id"], '{"display_name": "' + body.display_name.strip().replace('"', '') + '"}'),
        )
    return {"patient": patient}


@router.post("/patients/{patient_id}/patient-session", status_code=status.HTTP_201_CREATED)
def create_patient_session(
    patient_id: UUID,
    body: PatientSessionRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    settings = get_settings()
    raw_token = generate_opaque_token()
    token_digest = hash_token(raw_token)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.patient_session_ttl_hours)

    with get_conn() as conn:
        session = conn.execute(
            """
            INSERT INTO patient_sessions (patient_id, token_hash, device_label, created_by, expires_at)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id, patient_id, device_label, expires_at, created_at
            """,
            (patient_id, token_digest, body.device_label.strip(), ctx.user_id, expires_at),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO audit_events (patient_id, actor_id, action, resource_type, resource_id, change_summary)
            VALUES (%s, %s, 'patient_session_created', 'patient_session', %s, '{"role": "patient"}'::jsonb)
            """,
            (patient_id, ctx.user_id, session["id"]),
        )

    return {
        "session_id": str(session["id"]),
        "patient_id": str(patient_id),
        "patient_token": raw_token,
        "expires_at": session["expires_at"].isoformat(),
    }


@router.delete("/patient-sessions/{session_id}")
def revoke_patient_session(session_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    with get_conn() as conn:
        row = conn.execute("SELECT patient_id FROM patient_sessions WHERE id = %s", (session_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient session not found.")
        verify_caregiver_patient_access(ctx, row["patient_id"])
        conn.execute("UPDATE patient_sessions SET revoked_at = now() WHERE id = %s", (session_id,))
        conn.execute(
            """
            INSERT INTO audit_events (patient_id, actor_id, action, resource_type, resource_id)
            VALUES (%s, %s, 'patient_session_revoked', 'patient_session', %s)
            """,
            (row["patient_id"], ctx.user_id, session_id),
        )
    return {"ok": True}
