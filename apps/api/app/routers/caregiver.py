from datetime import datetime, time, timedelta, timezone
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4
import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile, status
from psycopg.types.json import Jsonb
from pydantic import BaseModel, EmailStr, Field

from app.audit import record_audit_event
from app.config import get_settings
from app.db import get_conn
from app.events import notify_patient_update
from app.security import (
    AuthContext,
    generate_opaque_token,
    hash_token,
    require_caregiver,
    verify_caregiver_patient_access,
)
from app.services.face import analyze_single_face_frame
from app.services.reminders import build_today_occurrences
from app.services.session_bridge import set_patient_cookies
from app.storage import StorageError, storage_service

router = APIRouter(prefix="/caregiver", tags=["caregiver"])

_MAX_RECORDING_BYTES = 15 * 1024 * 1024
_ALLOWED_AUDIO_TYPES = {
    "audio/webm",
    "audio/wav",
    "audio/x-wav",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/m4a",
    "audio/ogg",
}


class CreatePatientRequest(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    timezone: str = "Asia/Kolkata"
    preferred_language: str = Field(default="en", pattern="^(en|hi)$")


class UpdatePatientRequest(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=120)
    timezone: str | None = None
    preferred_language: str | None = Field(default=None, pattern="^(en|hi)$")
    care_preferences: dict[str, Any] | None = None


class PatientSessionRequest(BaseModel):
    device_label: str = Field(default="Patient Web App", min_length=1, max_length=80)


class InviteCaregiverRequest(BaseModel):
    email: EmailStr
    role: str = Field(default="caregiver", pattern="^(caregiver|primary_caregiver)$")


class CreatePersonRequest(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    relationship: str = Field(min_length=1, max_length=80)
    introduction: str | None = Field(default=None, max_length=500)
    conversation_prompt: str | None = Field(default=None, max_length=500)
    private_notes: str | None = Field(default=None, max_length=1000)
    phonetic_aliases: list[str] = Field(default_factory=list)


class UpdatePersonRequest(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=120)
    relationship: str | None = Field(default=None, min_length=1, max_length=80)
    introduction: str | None = Field(default=None, max_length=500)
    conversation_prompt: str | None = Field(default=None, max_length=500)
    private_notes: str | None = Field(default=None, max_length=1000)
    phonetic_aliases: list[str] | None = None
    is_active: bool | None = None


class CreateReminderRequest(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    instruction: str | None = Field(default=None, max_length=500)
    person_profile_id: UUID | None = None
    time_of_day: time
    timezone: str = "Asia/Kolkata"
    recurrence_rule: str = Field(
        default="daily",
        pattern="^(once|daily|weekdays|weekends|weekly)$",
    )
    days_of_week: list[int] = Field(default_factory=list)


class UpdateReminderRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    instruction: str | None = Field(default=None, max_length=500)
    person_profile_id: UUID | None = None
    time_of_day: time | None = None
    timezone: str | None = None
    recurrence_rule: str | None = Field(
        default=None,
        pattern="^(once|daily|weekdays|weekends|weekly)$",
    )
    days_of_week: list[int] | None = None
    status: str | None = Field(default=None, pattern="^(active|paused|archived)$")


class ReassuranceToggleRequest(BaseModel):
    is_reassurance: bool


class CreateContactRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    relationship: str = Field(min_length=1, max_length=80)
    phone_number: str = Field(min_length=3, max_length=40)
    is_primary: bool = False


class UpdateContactRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    relationship: str | None = Field(default=None, min_length=1, max_length=80)
    phone_number: str | None = Field(default=None, min_length=3, max_length=40)
    is_primary: bool | None = None
    is_active: bool | None = None


def _clean_aliases(aliases: list[str]) -> list[str]:
    return [a.strip() for a in aliases if a and a.strip()]


def _validate_days_of_week(days: list[int]) -> list[int]:
    cleaned = sorted(set(days))
    if any(d < 0 or d > 6 for d in cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="days_of_week values must be between 0 (Mon) and 6 (Sun).",
        )
    return cleaned


def _safe_signed_url(path: str | None) -> str | None:
    if not path:
        return None
    try:
        return storage_service.create_signed_url(path, expires_in_seconds=600)
    except StorageError:
        return None


def _serialize_reminder(row: dict) -> dict:
    tod = row.get("time_of_day")
    if isinstance(tod, time):
        row = {**row, "time_of_day": tod.strftime("%H:%M")}
    return row


@router.get("/patients")
def list_patients(ctx: AuthContext = Depends(require_caregiver)) -> dict:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT p.id, p.display_name, p.timezone, p.preferred_language,
                   p.care_preferences, cm.role, (cm.pin_hash IS NOT NULL) AS has_pin,
                   (SELECT COUNT(*) FROM webauthn_credentials wc WHERE wc.user_id = cm.user_id) AS passkey_count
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
    clean_name = body.display_name.strip()
    with get_conn() as conn:
        patient = conn.execute(
            """
            INSERT INTO patients (display_name, timezone, preferred_language)
            VALUES (%s, %s, %s)
            RETURNING id, display_name, timezone, preferred_language, care_preferences, created_at
            """,
            (clean_name, body.timezone, body.preferred_language),
        ).fetchone()
        conn.execute(
            """
            INSERT INTO caregiver_memberships (patient_id, user_id, role, status)
            VALUES (%s, %s, 'primary_caregiver', 'active')
            """,
            (patient["id"], ctx.user_id),
        )
        record_audit_event(
            conn,
            patient_id=patient["id"],
            actor_id=ctx.user_id,
            action="created",
            resource_type="patient",
            resource_id=patient["id"],
            change_summary={"display_name": clean_name},
        )
    return {"patient": patient}


@router.patch("/patients/{patient_id}")
def update_patient(
    patient_id: UUID,
    body: UpdatePatientRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    updates: list[str] = []
    params: list[Any] = []
    summary: dict[str, Any] = {}

    if body.display_name is not None:
        updates.append("display_name = %s")
        params.append(body.display_name.strip())
        summary["display_name"] = body.display_name.strip()
    if body.timezone is not None:
        updates.append("timezone = %s")
        params.append(body.timezone.strip())
        summary["timezone"] = body.timezone.strip()
    if body.preferred_language is not None:
        updates.append("preferred_language = %s")
        params.append(body.preferred_language)
        summary["preferred_language"] = body.preferred_language
    if body.care_preferences is not None:
        updates.append("care_preferences = care_preferences || %s")
        params.append(Jsonb(body.care_preferences))
        summary["care_preferences"] = body.care_preferences

    if not updates:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields to update.")

    updates.append("updated_at = now()")
    params.append(patient_id)

    with get_conn() as conn:
        patient = conn.execute(
            f"""
            UPDATE patients
            SET {', '.join(updates)}
            WHERE id = %s
            RETURNING id, display_name, timezone, preferred_language, care_preferences, updated_at
            """,
            tuple(params),
        ).fetchone()
        if not patient:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")
        record_audit_event(
            conn,
            patient_id=patient_id,
            actor_id=ctx.user_id,
            action="updated",
            resource_type="patient",
            resource_id=patient_id,
            change_summary=summary,
        )
    notify_patient_update(patient_id, "sync")
    return {"patient": patient}


@router.delete("/patients/{patient_id}")
def delete_patient(patient_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    """Permanently delete a patient account, all cascaded DB rows, and private media."""
    verify_caregiver_patient_access(ctx, patient_id, require_primary=True)
    with get_conn() as conn:
        rec_rows = conn.execute(
            "SELECT storage_path FROM recordings WHERE patient_id = %s",
            (patient_id,),
        ).fetchall()
        avatar_rows = conn.execute(
            "SELECT avatar_storage_path FROM person_profiles WHERE patient_id = %s AND avatar_storage_path IS NOT NULL",
            (patient_id,),
        ).fetchall()
        moment_rows = conn.execute(
            "SELECT photo_storage_path FROM memory_moments WHERE patient_id = %s AND photo_storage_path IS NOT NULL",
            (patient_id,),
        ).fetchall()
        deleted = conn.execute(
            "DELETE FROM patients WHERE id = %s RETURNING id",
            (patient_id,),
        ).fetchone()
        if not deleted:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")

    all_paths = (
        [r["storage_path"] for r in rec_rows]
        + [a["avatar_storage_path"] for a in avatar_rows]
        + [m["photo_storage_path"] for m in moment_rows]
    )
    for path in all_paths:
        if path:
            try:
                storage_service.delete_object(path)
            except StorageError:
                pass

    notify_patient_update(patient_id, "sync")
    return {"ok": True}


def _list_supabase_users() -> list[dict[str, Any]]:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_role_key:
        return []
    url = f"{settings.supabase_url.rstrip('/')}/auth/v1/admin/users?page=1&per_page=200"
    headers = {
        "apikey": settings.supabase_service_role_key,
        "Authorization": f"Bearer {settings.supabase_service_role_key}",
    }
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(url, headers=headers)
        if resp.status_code >= 400:
            return []
        return resp.json().get("users") or []
    except httpx.HTTPError:
        return []


@router.get("/patients/{patient_id}/caregivers")
def list_caregivers(patient_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT id, patient_id, user_id, role, status, created_at
            FROM caregiver_memberships
            WHERE patient_id = %s AND status = 'active'
            ORDER BY (role = 'primary_caregiver') DESC, created_at ASC
            """,
            (patient_id,),
        ).fetchall()

    users = _list_supabase_users()
    email_by_id = {str(u.get("id")): u.get("email") for u in users}
    caregivers = [
        {
            **row,
            "email": email_by_id.get(str(row["user_id"])),
            "is_self": str(row["user_id"]) == str(ctx.user_id),
        }
        for row in rows
    ]
    return {"caregivers": caregivers}


@router.post("/patients/{patient_id}/caregivers", status_code=status.HTTP_201_CREATED)
def invite_caregiver(
    patient_id: UUID,
    body: InviteCaregiverRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    verify_caregiver_patient_access(ctx, patient_id, require_primary=True)
    target_email = body.email.strip().lower()
    users = _list_supabase_users()
    match_user = next(
        (u for u in users if (u.get("email") or "").strip().lower() == target_email),
        None,
    )
    if not match_user or not match_user.get("id"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No caregiver account found for that email. Ask them to sign up first.",
        )

    target_user_id = UUID(match_user["id"])
    with get_conn() as conn:
        existing = conn.execute(
            """
            SELECT id, status FROM caregiver_memberships
            WHERE patient_id = %s AND user_id = %s
            """,
            (patient_id, target_user_id),
        ).fetchone()
        if existing and existing["status"] == "active":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This caregiver already has active access to this patient.",
            )
        if existing:
            membership = conn.execute(
                """
                UPDATE caregiver_memberships
                SET role = %s, status = 'active', updated_at = now()
                WHERE id = %s
                RETURNING id, patient_id, user_id, role, status, created_at
                """,
                (body.role, existing["id"]),
            ).fetchone()
        else:
            membership = conn.execute(
                """
                INSERT INTO caregiver_memberships (patient_id, user_id, role, status)
                VALUES (%s, %s, %s, 'active')
                RETURNING id, patient_id, user_id, role, status, created_at
                """,
                (patient_id, target_user_id, body.role),
            ).fetchone()

        record_audit_event(
            conn,
            patient_id=patient_id,
            actor_id=ctx.user_id,
            action="caregiver_invited",
            resource_type="caregiver_membership",
            resource_id=membership["id"],
            change_summary={"email": target_email, "role": body.role},
        )
    return {"caregiver": {**membership, "email": match_user.get("email"), "is_self": False}}


@router.delete("/caregivers/{membership_id}")
def revoke_caregiver(membership_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    with get_conn() as conn:
        target = conn.execute(
            """
            SELECT id, patient_id, user_id, role, status
            FROM caregiver_memberships
            WHERE id = %s AND status = 'active'
            """,
            (membership_id,),
        ).fetchone()
        if not target:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caregiver membership not found.")

        verify_caregiver_patient_access(ctx, target["patient_id"], require_primary=True)
        if str(target["user_id"]) == str(ctx.user_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot revoke your own caregiver access.",
            )

        conn.execute(
            "UPDATE caregiver_memberships SET status = 'revoked', updated_at = now() WHERE id = %s",
            (membership_id,),
        )
        record_audit_event(
            conn,
            patient_id=target["patient_id"],
            actor_id=ctx.user_id,
            action="caregiver_revoked",
            resource_type="caregiver_membership",
            resource_id=membership_id,
            change_summary={"revoked_user_id": str(target["user_id"])},
        )
    return {"ok": True}


@router.get("/patients/{patient_id}/patient-sessions")
def list_patient_sessions(patient_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        sessions = conn.execute(
            """
            SELECT id, patient_id, device_label, expires_at, created_at
            FROM patient_sessions
            WHERE patient_id = %s AND revoked_at IS NULL AND expires_at > now()
            ORDER BY created_at DESC
            """,
            (patient_id,),
        ).fetchall()
    return {"sessions": sessions}


@router.post("/patients/{patient_id}/patient-session", status_code=status.HTTP_201_CREATED)
def create_patient_session(
    patient_id: UUID,
    body: PatientSessionRequest,
    request: Request,
    response: Response,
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
        record_audit_event(
            conn,
            patient_id=patient_id,
            actor_id=ctx.user_id,
            action="patient_session_created",
            resource_type="patient_session",
            resource_id=session["id"],
            change_summary={"device_label": body.device_label.strip()},
        )

    set_patient_cookies(
        response,
        request,
        patient_token=raw_token,
        patient_id=str(patient_id),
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
        record_audit_event(
            conn,
            patient_id=row["patient_id"],
            actor_id=ctx.user_id,
            action="patient_session_revoked",
            resource_type="patient_session",
            resource_id=session_id,
        )
    return {"ok": True}


# ----------------------------------------------------------------------------
# Trusted People (person_profiles)
# ----------------------------------------------------------------------------

@router.get("/patients/{patient_id}/people")
def list_people(patient_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT pp.id, pp.patient_id, pp.display_name, pp.relationship,
                   pp.introduction, pp.conversation_prompt, pp.private_notes,
                   pp.phonetic_aliases, pp.avatar_storage_path, pp.is_active,
                   pp.created_at, pp.updated_at,
                   COUNT(fe.id) FILTER (WHERE fe.revoked_at IS NULL) AS enrolment_count
            FROM person_profiles pp
            LEFT JOIN face_enrolments fe ON fe.person_profile_id = pp.id
            WHERE pp.patient_id = %s
            GROUP BY pp.id
            ORDER BY pp.is_active DESC, pp.created_at ASC
            """,
            (patient_id,),
        ).fetchall()
        enrolment_rows = conn.execute(
            """
            SELECT id, person_profile_id, detector_score, created_at
            FROM face_enrolments
            WHERE patient_id = %s AND revoked_at IS NULL
            ORDER BY created_at ASC
            """,
            (patient_id,),
        ).fetchall()

    enrolments_by_person: dict[str, list[dict[str, Any]]] = {}
    for erow in enrolment_rows:
        key = str(erow["person_profile_id"])
        enrolments_by_person.setdefault(key, []).append(
            {
                "id": erow["id"],
                "detector_score": erow.get("detector_score"),
                "created_at": erow["created_at"],
            }
        )

    for row in rows:
        row["avatar_url"] = _safe_signed_url(row.get("avatar_storage_path"))
        row["enrolments"] = enrolments_by_person.get(str(row["id"]), [])
    return {"people": rows}


@router.post("/patients/{patient_id}/people", status_code=status.HTTP_201_CREATED)
def create_person(
    patient_id: UUID,
    body: CreatePersonRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    aliases = _clean_aliases(body.phonetic_aliases)
    with get_conn() as conn:
        person = conn.execute(
            """
            INSERT INTO person_profiles (
                patient_id, display_name, relationship, introduction,
                conversation_prompt, private_notes, phonetic_aliases, created_by
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id, patient_id, display_name, relationship, introduction,
                      conversation_prompt, private_notes, phonetic_aliases,
                      avatar_storage_path, is_active, created_at, updated_at
            """,
            (
                patient_id,
                body.display_name.strip(),
                body.relationship.strip(),
                body.introduction.strip() if body.introduction else None,
                body.conversation_prompt.strip() if body.conversation_prompt else None,
                body.private_notes.strip() if body.private_notes else None,
                aliases,
                ctx.user_id,
            ),
        ).fetchone()
        record_audit_event(
            conn,
            patient_id=patient_id,
            actor_id=ctx.user_id,
            action="created",
            resource_type="person_profile",
            resource_id=person["id"],
            change_summary={"display_name": person["display_name"], "relationship": person["relationship"]},
        )
    person["enrolment_count"] = 0
    person["enrolments"] = []
    person["avatar_url"] = None
    notify_patient_update(patient_id, "sync")
    return {"person": person}


@router.patch("/people/{person_id}")
def update_person(
    person_id: UUID,
    body: UpdatePersonRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT patient_id FROM person_profiles WHERE id = %s",
            (person_id,),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Person profile not found.")
        verify_caregiver_patient_access(ctx, existing["patient_id"])

        updates: list[str] = []
        params: list[Any] = []
        summary: dict[str, Any] = {}

        if body.display_name is not None:
            updates.append("display_name = %s")
            params.append(body.display_name.strip())
            summary["display_name"] = body.display_name.strip()
        if body.relationship is not None:
            updates.append("relationship = %s")
            params.append(body.relationship.strip())
            summary["relationship"] = body.relationship.strip()
        if body.introduction is not None:
            val = body.introduction.strip() or None
            updates.append("introduction = %s")
            params.append(val)
            summary["introduction_updated"] = True
        if body.conversation_prompt is not None:
            val = body.conversation_prompt.strip() or None
            updates.append("conversation_prompt = %s")
            params.append(val)
            summary["conversation_prompt_updated"] = True
        if body.private_notes is not None:
            val = body.private_notes.strip() or None
            updates.append("private_notes = %s")
            params.append(val)
            summary["private_notes_updated"] = True
        if body.phonetic_aliases is not None:
            cleaned = _clean_aliases(body.phonetic_aliases)
            updates.append("phonetic_aliases = %s")
            params.append(cleaned)
            summary["phonetic_aliases"] = cleaned
        if body.is_active is not None:
            updates.append("is_active = %s")
            params.append(body.is_active)
            summary["is_active"] = body.is_active

        if not updates:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields to update.")

        updates.append("updated_at = now()")
        params.append(person_id)

        person = conn.execute(
            f"""
            UPDATE person_profiles
            SET {', '.join(updates)}
            WHERE id = %s
            RETURNING id, patient_id, display_name, relationship, introduction,
                      conversation_prompt, private_notes, phonetic_aliases,
                      avatar_storage_path, is_active, created_at, updated_at
            """,
            tuple(params),
        ).fetchone()
        if body.is_active is False:
            conn.execute(
                "UPDATE face_enrolments SET revoked_at = now() WHERE person_profile_id = %s AND revoked_at IS NULL",
                (person_id,),
            )
        record_audit_event(
            conn,
            patient_id=existing["patient_id"],
            actor_id=ctx.user_id,
            action="updated",
            resource_type="person_profile",
            resource_id=person_id,
            change_summary=summary,
        )
    person["avatar_url"] = _safe_signed_url(person.get("avatar_storage_path"))
    notify_patient_update(existing["patient_id"], "sync")
    return {"person": person}


@router.delete("/people/{person_id}")
def deactivate_person(person_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT patient_id, display_name FROM person_profiles WHERE id = %s",
            (person_id,),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Person profile not found.")
        verify_caregiver_patient_access(ctx, existing["patient_id"])

        conn.execute(
            "UPDATE person_profiles SET is_active = false, updated_at = now() WHERE id = %s",
            (person_id,),
        )
        conn.execute(
            "UPDATE face_enrolments SET revoked_at = now() WHERE person_profile_id = %s AND revoked_at IS NULL",
            (person_id,),
        )
        record_audit_event(
            conn,
            patient_id=existing["patient_id"],
            actor_id=ctx.user_id,
            action="deactivated",
            resource_type="person_profile",
            resource_id=person_id,
            change_summary={"display_name": existing["display_name"]},
        )
    notify_patient_update(existing["patient_id"], "sync")
    return {"ok": True}


@router.post("/people/{person_id}/enrolment", status_code=status.HTTP_201_CREATED)
async def enrol_person_faces(
    person_id: UUID,
    save_avatar: bool = Form(default=True),
    files: list[UploadFile] = File(...),
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    if not files or len(files) > 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Upload between 1 and 3 face photos.",
        )

    with get_conn() as conn:
        person = conn.execute(
            "SELECT id, patient_id, display_name, avatar_storage_path FROM person_profiles WHERE id = %s",
            (person_id,),
        ).fetchone()
        if not person:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Person profile not found.")
        verify_caregiver_patient_access(ctx, person["patient_id"])

    settings = get_settings()
    enrolled_ids: list[str] = []
    rejected: list[dict[str, str]] = []
    avatar_path = person.get("avatar_storage_path")

    for idx, upload in enumerate(files):
        raw_bytes = await upload.read()
        try:
            if not raw_bytes or len(raw_bytes) > 5 * 1024 * 1024:
                rejected.append({"file": upload.filename or f"photo_{idx+1}", "reason": "Photo must be non-empty and under 5 MB."})
                continue
            analysis = analyze_single_face_frame(
                raw_bytes,
                extract_avatar=bool(save_avatar and avatar_path is None),
            )
        finally:
            # Privacy rule: never retain raw enrolment frames
            del raw_bytes

        if analysis.state != "OK" or analysis.embedding is None:
            rejected.append({"file": upload.filename or f"photo_{idx+1}", "reason": analysis.reason})
            continue

        if save_avatar and avatar_path is None and analysis.avatar_jpeg:
            try:
                avatar_path = storage_service.upload_bytes(
                    f"patients/{person['patient_id']}/avatars/{person_id}.jpg",
                    analysis.avatar_jpeg,
                    "image/jpeg",
                )
            except StorageError:
                pass

        with get_conn() as conn:
            row = conn.execute(
                """
                INSERT INTO face_enrolments (
                    person_profile_id, patient_id, embedding, model_version,
                    detector_score, quality_metrics, created_by
                )
                VALUES (%s, %s, %s::double precision[], %s, %s, %s, %s)
                RETURNING id
                """,
                (
                    person_id,
                    person["patient_id"],
                    analysis.embedding,
                    settings.face_model_name,
                    analysis.detector_score,
                    Jsonb(analysis.quality_metrics),
                    ctx.user_id,
                ),
            ).fetchone()
            enrolled_ids.append(str(row["id"]))

    if not enrolled_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=rejected[0]["reason"] if rejected else "No usable face found in uploaded photos.",
        )

    with get_conn() as conn:
        if avatar_path and avatar_path != person.get("avatar_storage_path"):
            conn.execute(
                "UPDATE person_profiles SET avatar_storage_path = %s, updated_at = now() WHERE id = %s",
                (avatar_path, person_id),
            )
        record_audit_event(
            conn,
            patient_id=person["patient_id"],
            actor_id=ctx.user_id,
            action="face_enrolled",
            resource_type="person_profile",
            resource_id=person_id,
            change_summary={"enrolled_count": len(enrolled_ids), "rejected_count": len(rejected)},
        )

    notify_patient_update(person["patient_id"], "sync")
    return {
        "enrolled_ids": enrolled_ids,
        "rejected": rejected,
        "avatar_url": _safe_signed_url(avatar_path),
    }


@router.delete("/enrolments/{enrolment_id}")
def revoke_face_enrolment(enrolment_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT patient_id, person_profile_id FROM face_enrolments WHERE id = %s",
            (enrolment_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enrolment not found.")
        verify_caregiver_patient_access(ctx, row["patient_id"])
        conn.execute("UPDATE face_enrolments SET revoked_at = now() WHERE id = %s", (enrolment_id,))
        record_audit_event(
            conn,
            patient_id=row["patient_id"],
            actor_id=ctx.user_id,
            action="face_enrolment_revoked",
            resource_type="face_enrolment",
            resource_id=enrolment_id,
        )
    notify_patient_update(row["patient_id"], "sync")
    return {"ok": True}


# ----------------------------------------------------------------------------
# Familiar Voices (recordings)
# ----------------------------------------------------------------------------

@router.get("/patients/{patient_id}/recordings")
def list_recordings(patient_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT r.id, r.patient_id, r.person_profile_id, r.title, r.storage_path,
                   r.mime_type, r.duration_seconds, r.is_reassurance, r.is_active, r.created_at,
                   pp.display_name AS person_name
            FROM recordings r
            LEFT JOIN person_profiles pp ON pp.id = r.person_profile_id
            WHERE r.patient_id = %s AND r.is_active = true
            ORDER BY r.is_reassurance DESC, r.created_at DESC
            """,
            (patient_id,),
        ).fetchall()

    for row in rows:
        row["playback_url"] = _safe_signed_url(row["storage_path"])
    return {"recordings": rows}


@router.post("/patients/{patient_id}/recordings", status_code=status.HTTP_201_CREATED)
async def upload_recording(
    patient_id: UUID,
    title: str = Form(..., min_length=1, max_length=160),
    person_profile_id: UUID | None = Form(default=None),
    duration_seconds: int | None = Form(default=None, ge=0, le=600),
    is_dropin: bool = Form(default=False),
    is_reassurance: bool = Form(default=False),
    sender_name: str | None = Form(default=None, max_length=120),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    mime = (file.content_type or "audio/webm").split(";")[0].strip().lower()
    if mime not in _ALLOWED_AUDIO_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported audio format '{mime}'. Use WebM, WAV, MP3, MP4/M4A, or OGG.",
        )

    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Audio file is empty.")
    if len(audio_bytes) > _MAX_RECORDING_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Audio recording must be 15 MB or smaller.",
        )

    linked_person_name: str | None = None
    if person_profile_id is not None:
        with get_conn() as conn:
            owner_check = conn.execute(
                "SELECT display_name FROM person_profiles WHERE id = %s AND patient_id = %s",
                (person_profile_id, patient_id),
            ).fetchone()
            if not owner_check:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Linked person profile does not belong to this patient.",
                )
            linked_person_name = owner_check["display_name"]

    ext = Path(file.filename or "").suffix.lower() or {
        "audio/webm": ".webm",
        "audio/wav": ".wav",
        "audio/x-wav": ".wav",
        "audio/mpeg": ".mp3",
        "audio/mp3": ".mp3",
        "audio/mp4": ".m4a",
        "audio/m4a": ".m4a",
        "audio/ogg": ".ogg",
    }.get(mime, ".webm")

    object_path = f"patients/{patient_id}/recordings/{uuid4()}{ext}"
    try:
        stored_path = storage_service.upload_bytes(object_path, audio_bytes, mime)
    except StorageError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    resolved_sender = (sender_name or "").strip() or linked_person_name or "Caregiver"

    with get_conn() as conn:
        if is_reassurance:
            conn.execute(
                "UPDATE recordings SET is_reassurance = false WHERE patient_id = %s",
                (patient_id,),
            )
        rec = conn.execute(
            """
            INSERT INTO recordings (
                patient_id, person_profile_id, title, storage_path,
                mime_type, duration_seconds, is_reassurance, created_by
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id, patient_id, person_profile_id, title, storage_path,
                      mime_type, duration_seconds, is_reassurance, is_active, created_at
            """,
            (
                patient_id,
                person_profile_id,
                title.strip(),
                stored_path,
                mime,
                duration_seconds,
                is_reassurance,
                ctx.user_id,
            ),
        ).fetchone()
        record_audit_event(
            conn,
            patient_id=patient_id,
            actor_id=ctx.user_id,
            action="uploaded",
            resource_type="recording",
            resource_id=rec["id"],
            change_summary={"title": rec["title"], "mime_type": mime},
        )
        if is_dropin:
            record_audit_event(
                conn,
                patient_id=patient_id,
                actor_id=ctx.user_id,
                action="dropin_sent",
                resource_type="recording",
                resource_id=rec["id"],
                change_summary={"title": rec["title"], "sender_name": resolved_sender},
            )

    rec["playback_url"] = _safe_signed_url(rec["storage_path"])
    notify_patient_update(patient_id, "dropin" if is_dropin else "sync")
    return {"recording": rec}


@router.post("/recordings/{recording_id}/dropin")
def send_recording_dropin(
    recording_id: UUID,
    sender_name: str | None = Form(default=None, max_length=120),
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    """Broadcast an existing recording as an immediate full-screen drop-in on the patient device."""
    with get_conn() as conn:
        rec = conn.execute(
            """
            SELECT r.id, r.patient_id, r.title, pp.display_name AS person_name
            FROM recordings r
            LEFT JOIN person_profiles pp ON pp.id = r.person_profile_id
            WHERE r.id = %s AND r.is_active = true
            """,
            (recording_id,),
        ).fetchone()
        if not rec:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recording not found.")
        verify_caregiver_patient_access(ctx, rec["patient_id"])
        resolved_sender = (sender_name or "").strip() or rec.get("person_name") or "Caregiver"
        record_audit_event(
            conn,
            patient_id=rec["patient_id"],
            actor_id=ctx.user_id,
            action="dropin_sent",
            resource_type="recording",
            resource_id=rec["id"],
            change_summary={"title": rec["title"], "sender_name": resolved_sender},
        )
    notify_patient_update(rec["patient_id"], "dropin")
    return {"ok": True, "sender_name": resolved_sender}


@router.patch("/recordings/{recording_id}/reassurance")
def toggle_recording_reassurance(
    recording_id: UUID,
    body: ReassuranceToggleRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    """Pin or unpin a recording as the 1-tap Calm / Reassurance message in Patient Mode."""
    with get_conn() as conn:
        rec = conn.execute(
            "SELECT id, patient_id, title FROM recordings WHERE id = %s AND is_active = true",
            (recording_id,),
        ).fetchone()
        if not rec:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recording not found.")
        verify_caregiver_patient_access(ctx, rec["patient_id"])
        if body.is_reassurance:
            conn.execute(
                "UPDATE recordings SET is_reassurance = false WHERE patient_id = %s",
                (rec["patient_id"],),
            )
        conn.execute(
            "UPDATE recordings SET is_reassurance = %s WHERE id = %s",
            (body.is_reassurance, recording_id),
        )
        record_audit_event(
            conn,
            patient_id=rec["patient_id"],
            actor_id=ctx.user_id,
            action="reassurance_updated",
            resource_type="recording",
            resource_id=recording_id,
            change_summary={"title": rec["title"], "is_reassurance": body.is_reassurance},
        )
    notify_patient_update(rec["patient_id"], "sync")
    return {"ok": True, "is_reassurance": body.is_reassurance}


@router.delete("/recordings/{recording_id}")
def delete_recording(recording_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    with get_conn() as conn:
        rec = conn.execute(
            "SELECT patient_id, title, storage_path FROM recordings WHERE id = %s",
            (recording_id,),
        ).fetchone()
        if not rec:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recording not found.")
        verify_caregiver_patient_access(ctx, rec["patient_id"])

        conn.execute("UPDATE recordings SET is_active = false WHERE id = %s", (recording_id,))
        record_audit_event(
            conn,
            patient_id=rec["patient_id"],
            actor_id=ctx.user_id,
            action="deleted",
            resource_type="recording",
            resource_id=recording_id,
            change_summary={"title": rec["title"]},
        )

    try:
        storage_service.delete_object(rec["storage_path"])
    except StorageError:
        pass
    notify_patient_update(rec["patient_id"], "sync")
    return {"ok": True}


# ----------------------------------------------------------------------------
# Reminders
# ----------------------------------------------------------------------------

@router.get("/patients/{patient_id}/reminders")
def list_reminders(patient_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        reminders = conn.execute(
            """
            SELECT r.id, r.patient_id, r.person_profile_id, r.title, r.instruction,
                   r.time_of_day, r.timezone, r.recurrence_rule, r.days_of_week,
                   r.start_date, r.status, r.created_at, r.updated_at,
                   pp.display_name AS person_name, pp.avatar_storage_path
            FROM reminders r
            LEFT JOIN person_profiles pp ON pp.id = r.person_profile_id AND pp.is_active = true
            WHERE r.patient_id = %s AND r.status != 'archived'
            ORDER BY r.time_of_day ASC, r.created_at ASC
            """,
            (patient_id,),
        ).fetchall()
        events = conn.execute(
            """
            SELECT id, reminder_id, scheduled_for, event_type, actor_type, occurred_at
            FROM reminder_events
            WHERE patient_id = %s
            ORDER BY occurred_at DESC
            LIMIT 40
            """,
            (patient_id,),
        ).fetchall()

    serialized = []
    for r in reminders:
        item = _serialize_reminder(r)
        item["person_avatar_url"] = _safe_signed_url(item.pop("avatar_storage_path", None))
        serialized.append(item)

    return {
        "reminders": serialized,
        "recent_events": events,
    }


@router.post("/patients/{patient_id}/reminders", status_code=status.HTTP_201_CREATED)
def create_reminder(
    patient_id: UUID,
    body: CreateReminderRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    days = _validate_days_of_week(body.days_of_week)
    with get_conn() as conn:
        if body.person_profile_id is not None:
            owner_check = conn.execute(
                "SELECT 1 FROM person_profiles WHERE id = %s AND patient_id = %s AND is_active = true",
                (body.person_profile_id, patient_id),
            ).fetchone()
            if not owner_check:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Linked person profile does not belong to this patient.",
                )
        reminder = conn.execute(
            """
            INSERT INTO reminders (
                patient_id, person_profile_id, title, instruction, time_of_day, timezone,
                recurrence_rule, days_of_week, created_by, updated_by
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s::smallint[], %s, %s)
            RETURNING id, patient_id, person_profile_id, title, instruction, time_of_day, timezone,
                      recurrence_rule, days_of_week, start_date, status, created_at, updated_at
            """,
            (
                patient_id,
                body.person_profile_id,
                body.title.strip(),
                body.instruction.strip() if body.instruction else None,
                body.time_of_day,
                body.timezone,
                body.recurrence_rule,
                days,
                ctx.user_id,
                ctx.user_id,
            ),
        ).fetchone()
        record_audit_event(
            conn,
            patient_id=patient_id,
            actor_id=ctx.user_id,
            action="created",
            resource_type="reminder",
            resource_id=reminder["id"],
            change_summary={"title": reminder["title"], "time_of_day": body.time_of_day.strftime("%H:%M")},
        )
    notify_patient_update(patient_id, "sync")
    return {"reminder": _serialize_reminder(reminder)}


@router.patch("/reminders/{reminder_id}")
def update_reminder(
    reminder_id: UUID,
    body: UpdateReminderRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT patient_id FROM reminders WHERE id = %s",
            (reminder_id,),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found.")
        verify_caregiver_patient_access(ctx, existing["patient_id"])

        updates: list[str] = []
        params: list[Any] = []
        summary: dict[str, Any] = {}

        if body.title is not None:
            updates.append("title = %s")
            params.append(body.title.strip())
            summary["title"] = body.title.strip()
        if body.instruction is not None:
            updates.append("instruction = %s")
            params.append(body.instruction.strip() or None)
            summary["instruction_updated"] = True
        if body.time_of_day is not None:
            updates.append("time_of_day = %s")
            params.append(body.time_of_day)
            summary["time_of_day"] = body.time_of_day.strftime("%H:%M")
        if body.timezone is not None:
            updates.append("timezone = %s")
            params.append(body.timezone)
            summary["timezone"] = body.timezone
        if body.recurrence_rule is not None:
            updates.append("recurrence_rule = %s")
            params.append(body.recurrence_rule)
            summary["recurrence_rule"] = body.recurrence_rule
        if body.days_of_week is not None:
            days = _validate_days_of_week(body.days_of_week)
            updates.append("days_of_week = %s::smallint[]")
            params.append(days)
            summary["days_of_week"] = days
        if body.status is not None:
            updates.append("status = %s")
            params.append(body.status)
            summary["status"] = body.status
        if "person_profile_id" in body.model_fields_set:
            if body.person_profile_id is not None:
                owner_check = conn.execute(
                    "SELECT 1 FROM person_profiles WHERE id = %s AND patient_id = %s AND is_active = true",
                    (body.person_profile_id, existing["patient_id"]),
                ).fetchone()
                if not owner_check:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Linked person profile does not belong to this patient.",
                    )
            updates.append("person_profile_id = %s")
            params.append(body.person_profile_id)
            summary["person_profile_id"] = str(body.person_profile_id) if body.person_profile_id else None

        if not updates:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields to update.")

        updates.extend(["updated_by = %s", "updated_at = now()"])
        params.extend([ctx.user_id, reminder_id])

        reminder = conn.execute(
            f"""
            UPDATE reminders
            SET {', '.join(updates)}
            WHERE id = %s
            RETURNING id, patient_id, person_profile_id, title, instruction, time_of_day, timezone,
                      recurrence_rule, days_of_week, start_date, status, created_at, updated_at
            """,
            tuple(params),
        ).fetchone()
        record_audit_event(
            conn,
            patient_id=existing["patient_id"],
            actor_id=ctx.user_id,
            action="updated",
            resource_type="reminder",
            resource_id=reminder_id,
            change_summary=summary,
        )
    notify_patient_update(existing["patient_id"], "sync")
    return {"reminder": _serialize_reminder(reminder)}


@router.delete("/reminders/{reminder_id}")
def delete_reminder(reminder_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT patient_id, title FROM reminders WHERE id = %s",
            (reminder_id,),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found.")
        verify_caregiver_patient_access(ctx, existing["patient_id"])

        conn.execute(
            "UPDATE reminders SET status = 'archived', updated_by = %s, updated_at = now() WHERE id = %s",
            (ctx.user_id, reminder_id),
        )
        record_audit_event(
            conn,
            patient_id=existing["patient_id"],
            actor_id=ctx.user_id,
            action="archived",
            resource_type="reminder",
            resource_id=reminder_id,
            change_summary={"title": existing["title"]},
        )
    notify_patient_update(existing["patient_id"], "sync")
    return {"ok": True}


# ----------------------------------------------------------------------------
# Trusted Contacts
# ----------------------------------------------------------------------------

@router.get("/patients/{patient_id}/contacts")
def list_contacts(patient_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        contacts = conn.execute(
            """
            SELECT id, patient_id, name, relationship, phone_number,
                   is_primary, is_active, created_at, updated_at
            FROM trusted_contacts
            WHERE patient_id = %s
            ORDER BY is_active DESC, is_primary DESC, created_at ASC
            """,
            (patient_id,),
        ).fetchall()
    return {"contacts": contacts}


@router.post("/patients/{patient_id}/contacts", status_code=status.HTTP_201_CREATED)
def create_contact(
    patient_id: UUID,
    body: CreateContactRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        if body.is_primary:
            conn.execute(
                "UPDATE trusted_contacts SET is_primary = false WHERE patient_id = %s AND is_primary = true",
                (patient_id,),
            )
        contact = conn.execute(
            """
            INSERT INTO trusted_contacts (patient_id, name, relationship, phone_number, is_primary, created_by)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id, patient_id, name, relationship, phone_number,
                      is_primary, is_active, created_at, updated_at
            """,
            (
                patient_id,
                body.name.strip(),
                body.relationship.strip(),
                body.phone_number.strip(),
                body.is_primary,
                ctx.user_id,
            ),
        ).fetchone()
        record_audit_event(
            conn,
            patient_id=patient_id,
            actor_id=ctx.user_id,
            action="created",
            resource_type="trusted_contact",
            resource_id=contact["id"],
            change_summary={"name": contact["name"], "is_primary": contact["is_primary"]},
        )
    notify_patient_update(patient_id, "sync")
    return {"contact": contact}


@router.patch("/contacts/{contact_id}")
def update_contact(
    contact_id: UUID,
    body: UpdateContactRequest,
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT patient_id FROM trusted_contacts WHERE id = %s",
            (contact_id,),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trusted contact not found.")
        verify_caregiver_patient_access(ctx, existing["patient_id"])

        if body.is_primary:
            conn.execute(
                "UPDATE trusted_contacts SET is_primary = false WHERE patient_id = %s AND id != %s",
                (existing["patient_id"], contact_id),
            )

        updates: list[str] = []
        params: list[Any] = []
        summary: dict[str, Any] = {}

        if body.name is not None:
            updates.append("name = %s")
            params.append(body.name.strip())
            summary["name"] = body.name.strip()
        if body.relationship is not None:
            updates.append("relationship = %s")
            params.append(body.relationship.strip())
            summary["relationship"] = body.relationship.strip()
        if body.phone_number is not None:
            updates.append("phone_number = %s")
            params.append(body.phone_number.strip())
            summary["phone_updated"] = True
        if body.is_primary is not None:
            updates.append("is_primary = %s")
            params.append(body.is_primary)
            summary["is_primary"] = body.is_primary
        if body.is_active is not None:
            updates.append("is_active = %s")
            params.append(body.is_active)
            summary["is_active"] = body.is_active

        if not updates:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields to update.")

        updates.append("updated_at = now()")
        params.append(contact_id)

        contact = conn.execute(
            f"""
            UPDATE trusted_contacts
            SET {', '.join(updates)}
            WHERE id = %s
            RETURNING id, patient_id, name, relationship, phone_number,
                      is_primary, is_active, created_at, updated_at
            """,
            tuple(params),
        ).fetchone()
        record_audit_event(
            conn,
            patient_id=existing["patient_id"],
            actor_id=ctx.user_id,
            action="updated",
            resource_type="trusted_contact",
            resource_id=contact_id,
            change_summary=summary,
        )
    notify_patient_update(existing["patient_id"], "sync")
    return {"contact": contact}


# ----------------------------------------------------------------------------
# Audit Log & Recognition Telemetry
# ----------------------------------------------------------------------------

@router.get("/patients/{patient_id}/audit")
def list_audit_events(
    patient_id: UUID,
    limit: int = Query(default=50, ge=1, le=200),
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        events = conn.execute(
            """
            SELECT id, patient_id, actor_id, action, resource_type, resource_id, change_summary, created_at
            FROM audit_events
            WHERE patient_id = %s
            ORDER BY created_at DESC
            LIMIT %s
            """,
            (patient_id, limit),
        ).fetchall()
    return {"events": events}


@router.get("/patients/{patient_id}/telemetry/recognition")
def get_recognition_telemetry(patient_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT result_state, COUNT(*) AS count, ROUND(AVG(latency_ms))::int AS avg_latency_ms
            FROM recognition_attempts
            WHERE patient_id = %s
            GROUP BY result_state
            """,
            (patient_id,),
        ).fetchall()
    by_state = {r["result_state"]: r["count"] for r in rows}
    total = sum(r["count"] for r in rows)
    avg_latency = (
        round(sum((r["avg_latency_ms"] or 0) * r["count"] for r in rows) / total)
        if total
        else 0
    )
    return {
        "total_attempts": total,
        "by_state": by_state,
        "avg_latency_ms": avg_latency,
    }


@router.get("/patients/{patient_id}/digest")
def get_caregiver_digest(patient_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    """Return a concise daily summary of today's reminders, help requests, and voice assistant usage."""
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        patient = conn.execute(
            """
            SELECT id, display_name, timezone, preferred_language
            FROM patients
            WHERE id = %s
            """,
            (patient_id,),
        ).fetchone()
        if not patient:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")

        reminders = conn.execute(
            """
            SELECT id, patient_id, title, instruction, time_of_day, timezone,
                   recurrence_rule, days_of_week, start_date, status
            FROM reminders
            WHERE patient_id = %s AND status != 'archived'
            ORDER BY time_of_day ASC
            """,
            (patient_id,),
        ).fetchall()
        events = conn.execute(
            """
            SELECT id, reminder_id, scheduled_for, event_type, actor_type, occurred_at
            FROM reminder_events
            WHERE patient_id = %s AND occurred_at >= now() - interval '36 hours'
            ORDER BY occurred_at ASC
            """,
            (patient_id,),
        ).fetchall()
        help_requests = conn.execute(
            """
            SELECT id, trigger_source, status, created_at
            FROM help_requests
            WHERE patient_id = %s AND created_at >= now() - interval '24 hours'
            ORDER BY created_at DESC
            LIMIT 10
            """,
            (patient_id,),
        ).fetchall()
        voice_interactions = conn.execute(
            """
            SELECT id, input_mode, language, transcript_text, mapped_intent,
                   confidence, was_resolved, latency_ms, created_at
            FROM voice_interactions
            WHERE patient_id = %s AND created_at >= now() - interval '24 hours'
            ORDER BY created_at DESC
            LIMIT 10
            """,
            (patient_id,),
        ).fetchall()

    occurrences, _ = build_today_occurrences(
        reminders,
        events,
        default_timezone=patient.get("timezone") or "Asia/Kolkata",
    )
    acknowledged_count = sum(1 for o in occurrences if o["status"] == "acknowledged")
    pending_count = sum(
        1 for o in occurrences if o["status"] not in ("acknowledged", "dismissed", "cancelled")
    )
    overdue_count = sum(
        1
        for o in occurrences
        if o.get("is_due") and o["status"] not in ("acknowledged", "dismissed", "cancelled")
    )

    return {
        "patient": patient,
        "reminders_summary": {
            "total_today": len(occurrences),
            "acknowledged_count": acknowledged_count,
            "pending_count": pending_count,
            "overdue_count": overdue_count,
            "occurrences": occurrences,
        },
        "recent_help_requests": help_requests,
        "recent_voice_interactions": voice_interactions,
    }


# ----------------------------------------------------------------------------
# Digital Life Story / Memory Moments (Reminiscence Therapy)
# ----------------------------------------------------------------------------

_ALLOWED_MOMENT_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


@router.get("/patients/{patient_id}/moments")
def list_moments(patient_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT mm.id, mm.patient_id, mm.person_profile_id, mm.recording_id,
                   mm.title, mm.story_text, mm.photo_storage_path, mm.created_at,
                   pp.display_name AS person_name, pp.relationship AS person_relationship,
                   rec.title AS recording_title
            FROM memory_moments mm
            LEFT JOIN person_profiles pp ON pp.id = mm.person_profile_id AND pp.is_active = true
            LEFT JOIN recordings rec ON rec.id = mm.recording_id AND rec.is_active = true
            WHERE mm.patient_id = %s AND mm.is_active = true
            ORDER BY mm.created_at DESC
            """,
            (patient_id,),
        ).fetchall()

    for row in rows:
        row["photo_url"] = _safe_signed_url(row.pop("photo_storage_path", None))
    return {"moments": rows}


@router.post("/patients/{patient_id}/moments", status_code=status.HTTP_201_CREATED)
async def create_moment(
    patient_id: UUID,
    title: str = Form(..., min_length=1, max_length=140),
    story_text: str = Form(..., min_length=1, max_length=600),
    person_profile_id: UUID | None = Form(default=None),
    recording_id: UUID | None = Form(default=None),
    file: UploadFile | None = File(default=None),
    ctx: AuthContext = Depends(require_caregiver),
) -> dict:
    verify_caregiver_patient_access(ctx, patient_id)

    photo_path: str | None = None
    if file is not None and file.filename:
        mime = (file.content_type or "image/jpeg").split(";")[0].strip().lower()
        if mime not in _ALLOWED_MOMENT_IMAGE_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Memory moment photo must be JPEG, PNG, or WebP.",
            )
        img_bytes = await file.read()
        if not img_bytes or len(img_bytes) > 5 * 1024 * 1024:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Memory moment photo must be non-empty and 5 MB or smaller.",
            )
        ext = _ALLOWED_MOMENT_IMAGE_TYPES[mime]
        try:
            photo_path = storage_service.upload_bytes(
                f"patients/{patient_id}/moments/{uuid4()}{ext}",
                img_bytes,
                mime,
            )
        except StorageError as exc:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    with get_conn() as conn:
        if person_profile_id is not None:
            if not conn.execute(
                "SELECT 1 FROM person_profiles WHERE id = %s AND patient_id = %s AND is_active = true",
                (person_profile_id, patient_id),
            ).fetchone():
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid person profile.")
        if recording_id is not None:
            if not conn.execute(
                "SELECT 1 FROM recordings WHERE id = %s AND patient_id = %s AND is_active = true",
                (recording_id, patient_id),
            ).fetchone():
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid recording.")

        moment = conn.execute(
            """
            INSERT INTO memory_moments (
                patient_id, person_profile_id, recording_id, title,
                story_text, photo_storage_path, created_by
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING id, patient_id, person_profile_id, recording_id,
                      title, story_text, photo_storage_path, created_at
            """,
            (
                patient_id,
                person_profile_id,
                recording_id,
                title.strip(),
                story_text.strip(),
                photo_path,
                ctx.user_id,
            ),
        ).fetchone()
        record_audit_event(
            conn,
            patient_id=patient_id,
            actor_id=ctx.user_id,
            action="created",
            resource_type="memory_moment",
            resource_id=moment["id"],
            change_summary={"title": moment["title"]},
        )

    moment["photo_url"] = _safe_signed_url(moment.pop("photo_storage_path", None))
    notify_patient_update(patient_id, "sync")
    return {"moment": moment}


@router.delete("/moments/{moment_id}")
def delete_moment(moment_id: UUID, ctx: AuthContext = Depends(require_caregiver)) -> dict:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id, patient_id, title, photo_storage_path FROM memory_moments WHERE id = %s AND is_active = true",
            (moment_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory moment not found.")
        verify_caregiver_patient_access(ctx, row["patient_id"])
        conn.execute("UPDATE memory_moments SET is_active = false WHERE id = %s", (moment_id,))
        record_audit_event(
            conn,
            patient_id=row["patient_id"],
            actor_id=ctx.user_id,
            action="deleted",
            resource_type="memory_moment",
            resource_id=moment_id,
            change_summary={"title": row["title"]},
        )
    if row.get("photo_storage_path"):
        try:
            storage_service.delete_object(row["photo_storage_path"])
        except StorageError:
            pass
    notify_patient_update(row["patient_id"], "sync")
    return {"ok": True}
