import asyncio
from datetime import datetime, timezone
import json
import time
from typing import Any
from uuid import UUID
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import StreamingResponse
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from app.config import get_settings
from app.db import get_conn
from app.events import subscribe_patient_events, unsubscribe_patient_events
from app.ratelimit import rate_limit
from app.security import AuthContext, get_auth_context, resolve_patient_scope
from app.services.face import analyze_single_face_frame, match_embeddings, measure_ms
from app.services.reminders import build_today_occurrences
from app.services.voice import (
    classify_intent_deterministic,
    classify_intent_with_groq,
    transcribe_audio_with_groq,
)
from app.storage import StorageError, storage_service

router = APIRouter(prefix="/patient", tags=["patient"])

_MAX_VOICE_CLIP_BYTES = 5 * 1024 * 1024


class ReminderEventRequest(BaseModel):
    scheduled_for: datetime
    event_type: str = Field(pattern="^(sent|acknowledged|dismissed)$")
    client_event_id: UUID | None = None


class HelpRequestPayload(BaseModel):
    trigger_source: str = Field(default="button", pattern="^(button|voice)$")
    status: str = Field(pattern="^(initiated|confirmed|cancelled)$")
    contact_id: UUID | None = None
    client_event_id: UUID | None = None


def _safe_signed_url(path: str | None) -> str | None:
    if not path:
        return None
    try:
        return storage_service.create_signed_url(path, expires_in_seconds=600)
    except StorageError:
        return None


def _load_patient_people_and_recordings(
    conn,
    target_patient_id: UUID,
) -> tuple[list[dict], list[dict]]:
    """Fetch active people (strictly excluding private_notes) and active recordings."""
    people = conn.execute(
        """
        SELECT id, display_name, relationship, introduction, conversation_prompt,
               phonetic_aliases, avatar_storage_path
        FROM person_profiles
        WHERE patient_id = %s AND is_active = true
        ORDER BY created_at ASC
        """,
        (target_patient_id,),
    ).fetchall()

    recordings = conn.execute(
        """
        SELECT r.id, r.person_profile_id, r.title, r.storage_path,
               r.mime_type, r.duration_seconds, r.is_reassurance, r.created_at,
               pp.display_name AS person_name, pp.relationship AS person_relationship
        FROM recordings r
        LEFT JOIN person_profiles pp ON pp.id = r.person_profile_id AND pp.is_active = true
        WHERE r.patient_id = %s AND r.is_active = true
        ORDER BY r.is_reassurance DESC, r.created_at DESC
        """,
        (target_patient_id,),
    ).fetchall()

    for rec in recordings:
        rec["label"] = "Recorded voice message"
        rec["playback_url"] = _safe_signed_url(rec.pop("storage_path", None))

    recs_by_person: dict[str, list[dict]] = {}
    for rec in recordings:
        pid = rec.get("person_profile_id")
        if pid is not None:
            recs_by_person.setdefault(str(pid), []).append(
                {
                    "id": str(rec["id"]),
                    "title": rec["title"],
                    "duration_seconds": rec["duration_seconds"],
                    "label": rec["label"],
                    "playback_url": rec["playback_url"],
                }
            )

    for person in people:
        # Defense-in-depth: private_notes is never selected or returned to patient endpoints.
        person.pop("private_notes", None)
        person["avatar_url"] = _safe_signed_url(person.pop("avatar_storage_path", None))
        person["recordings"] = recs_by_person.get(str(person["id"]), [])

    return people, recordings


def _load_today_reminders(conn, target_patient_id: UUID) -> tuple[list[dict], dict | None]:
    patient = conn.execute(
        "SELECT timezone FROM patients WHERE id = %s",
        (target_patient_id,),
    ).fetchone()
    default_tz = patient["timezone"] if patient else "Asia/Kolkata"

    reminders = conn.execute(
        """
        SELECT r.id, r.person_profile_id, r.title, r.instruction, r.time_of_day, r.timezone,
               r.recurrence_rule, r.days_of_week, r.start_date, r.status,
               pp.display_name AS person_name, pp.relationship AS person_relationship,
               pp.avatar_storage_path
        FROM reminders r
        LEFT JOIN person_profiles pp ON pp.id = r.person_profile_id AND pp.is_active = true
        WHERE r.patient_id = %s AND r.status = 'active'
        ORDER BY r.time_of_day ASC
        """,
        (target_patient_id,),
    ).fetchall()

    for rem in reminders:
        rem["person_avatar_url"] = _safe_signed_url(rem.pop("avatar_storage_path", None))

    events = conn.execute(
        """
        SELECT reminder_id, scheduled_for, event_type, occurred_at
        FROM reminder_events
        WHERE patient_id = %s AND occurred_at >= now() - interval '36 hours'
        ORDER BY occurred_at DESC
        """,
        (target_patient_id,),
    ).fetchall()

    return build_today_occurrences(reminders, events, default_timezone=default_tz)


@router.get("/profile")
def get_patient_profile(
    patient_id: UUID | None = Query(default=None),
    ctx: AuthContext = Depends(get_auth_context),
) -> dict:
    target_patient_id = resolve_patient_scope(ctx, patient_id)
    with get_conn() as conn:
        patient = conn.execute(
            """
            SELECT id, display_name, timezone, preferred_language, care_preferences
            FROM patients
            WHERE id = %s
            """,
            (target_patient_id,),
        ).fetchone()
        if not patient:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")

        primary_contact = conn.execute(
            """
            SELECT id, name, relationship, phone_number
            FROM trusted_contacts
            WHERE patient_id = %s AND is_active = true
            ORDER BY is_primary DESC, created_at ASC
            LIMIT 1
            """,
            (target_patient_id,),
        ).fetchone()

    return {
        "patient": patient,
        "primary_contact": primary_contact,
        "mode": ctx.role,
    }


@router.get("/stream")
async def stream_patient_updates(
    request: Request,
    patient_id: UUID | None = Query(default=None),
    ctx: AuthContext = Depends(get_auth_context),
):
    """Server-Sent Events stream notifying Patient Mode immediately of caregiver updates/drop-ins."""
    target_patient_id = resolve_patient_scope(ctx, patient_id)
    subscription = subscribe_patient_events(target_patient_id)

    async def event_generator():
        try:
            yield f"event: connected\ndata: {json.dumps({'patient_id': str(target_patient_id)})}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    event_name = await asyncio.wait_for(subscription[1].get(), timeout=25.0)
                    yield f"event: {event_name}\ndata: {json.dumps({'patient_id': str(target_patient_id)})}\n\n"
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            unsubscribe_patient_events(target_patient_id, subscription)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/people")
def list_patient_people(
    patient_id: UUID | None = Query(default=None),
    ctx: AuthContext = Depends(get_auth_context),
) -> dict:
    target_patient_id = resolve_patient_scope(ctx, patient_id)
    with get_conn() as conn:
        people, _ = _load_patient_people_and_recordings(conn, target_patient_id)
    return {"people": people}


@router.get("/recordings")
def list_patient_recordings(
    patient_id: UUID | None = Query(default=None),
    ctx: AuthContext = Depends(get_auth_context),
) -> dict:
    target_patient_id = resolve_patient_scope(ctx, patient_id)
    with get_conn() as conn:
        _, recordings = _load_patient_people_and_recordings(conn, target_patient_id)
        dropin_row = conn.execute(
            """
            SELECT ae.id, ae.resource_id, ae.change_summary, ae.created_at,
                   r.title, r.storage_path, pp.display_name AS person_name
            FROM audit_events ae
            JOIN recordings r ON r.id = ae.resource_id
            LEFT JOIN person_profiles pp ON pp.id = r.person_profile_id AND pp.is_active = true
            WHERE ae.patient_id = %s
              AND ae.action = 'dropin_sent'
              AND ae.resource_type = 'recording'
              AND ae.created_at >= now() - interval '15 minutes'
              AND r.is_active = true
            ORDER BY ae.created_at DESC
            LIMIT 1
            """,
            (target_patient_id,),
        ).fetchone()

    latest_dropin = None
    if dropin_row:
        summary = dropin_row.get("change_summary") or {}
        sender = summary.get("sender_name") or dropin_row.get("person_name") or "Caregiver"
        latest_dropin = {
            "id": str(dropin_row["id"]),
            "recording_id": str(dropin_row["resource_id"]),
            "title": dropin_row["title"],
            "sender_name": sender,
            "label": "Recorded voice message",
            "playback_url": _safe_signed_url(dropin_row["storage_path"]),
            "created_at": dropin_row["created_at"].isoformat(),
        }
    reassurance_recording = next((r for r in recordings if r.get("is_reassurance")), None)
    return {
        "recordings": recordings,
        "reassurance_recording": reassurance_recording,
        "latest_dropin": latest_dropin,
    }


@router.get("/moments")
def list_patient_moments(
    patient_id: UUID | None = Query(default=None),
    ctx: AuthContext = Depends(get_auth_context),
) -> dict:
    """Return caregiver-curated declarative Digital Life Story cards (never a quiz)."""
    target_patient_id = resolve_patient_scope(ctx, patient_id)
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT mm.id, mm.title, mm.story_text, mm.photo_storage_path,
                   mm.person_profile_id, mm.recording_id, mm.created_at,
                   pp.display_name AS person_name, pp.relationship AS person_relationship,
                   rec.title AS recording_title, rec.storage_path AS recording_storage_path
            FROM memory_moments mm
            LEFT JOIN person_profiles pp ON pp.id = mm.person_profile_id AND pp.is_active = true
            LEFT JOIN recordings rec ON rec.id = mm.recording_id AND rec.is_active = true
            WHERE mm.patient_id = %s AND mm.is_active = true
            ORDER BY mm.created_at DESC
            """,
            (target_patient_id,),
        ).fetchall()

    for row in rows:
        row["photo_url"] = _safe_signed_url(row.pop("photo_storage_path", None))
        rec_path = row.pop("recording_storage_path", None)
        row["playback_url"] = _safe_signed_url(rec_path) if rec_path else None
    return {"moments": rows}


@router.get("/reminders")
def get_patient_reminders(
    patient_id: UUID | None = Query(default=None),
    ctx: AuthContext = Depends(get_auth_context),
) -> dict:
    target_patient_id = resolve_patient_scope(ctx, patient_id)
    with get_conn() as conn:
        occurrences, next_due = _load_today_reminders(conn, target_patient_id)
    return {
        "today": occurrences,
        "next_due": next_due,
        "note": "Acknowledging a reminder confirms it was seen, not that medication was taken.",
    }


@router.post("/reminders/{reminder_id}/events", status_code=status.HTTP_201_CREATED)
def record_reminder_event(
    reminder_id: UUID,
    body: ReminderEventRequest,
    patient_id: UUID | None = Query(default=None),
    ctx: AuthContext = Depends(get_auth_context),
) -> dict:
    target_patient_id = resolve_patient_scope(ctx, patient_id)
    actor_type = "patient" if ctx.role == "patient" else "caregiver"

    with get_conn() as conn:
        rem = conn.execute(
            "SELECT id FROM reminders WHERE id = %s AND patient_id = %s AND status != 'archived'",
            (reminder_id, target_patient_id),
        ).fetchone()
        if not rem:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found.")

        if body.client_event_id is not None:
            existing = conn.execute(
                """
                SELECT id, reminder_id, patient_id, scheduled_for, event_type, actor_type, client_event_id, occurred_at
                FROM reminder_events
                WHERE client_event_id = %s
                """,
                (body.client_event_id,),
            ).fetchone()
            if existing:
                return {"event": existing, "idempotent_replay": True}

        scheduled_utc = (
            body.scheduled_for.astimezone(timezone.utc)
            if body.scheduled_for.tzinfo
            else body.scheduled_for.replace(tzinfo=timezone.utc)
        )
        event = conn.execute(
            """
            INSERT INTO reminder_events (
                reminder_id, patient_id, scheduled_for, event_type,
                actor_type, actor_id, client_event_id
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING id, reminder_id, patient_id, scheduled_for, event_type,
                      actor_type, client_event_id, occurred_at
            """,
            (
                reminder_id,
                target_patient_id,
                scheduled_utc,
                body.event_type,
                actor_type,
                ctx.user_id,
                body.client_event_id,
            ),
        ).fetchone()

    return {"event": event, "idempotent_replay": False}


@router.post("/help-request", status_code=status.HTTP_201_CREATED)
def log_help_request(
    body: HelpRequestPayload,
    patient_id: UUID | None = Query(default=None),
    ctx: AuthContext = Depends(get_auth_context),
) -> dict:
    target_patient_id = resolve_patient_scope(ctx, patient_id)
    with get_conn() as conn:
        contacts = conn.execute(
            """
            SELECT id, name, relationship, phone_number, is_primary
            FROM trusted_contacts
            WHERE patient_id = %s AND is_active = true
            ORDER BY is_primary DESC, created_at ASC
            """,
            (target_patient_id,),
        ).fetchall()
        primary_contact = contacts[0] if contacts else None

        chosen_contact_id = body.contact_id or (primary_contact["id"] if primary_contact else None)
        if chosen_contact_id is not None and not any(c["id"] == chosen_contact_id for c in contacts):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected contact is not active for this patient.",
            )

        if body.client_event_id is not None:
            existing = conn.execute(
                """
                SELECT id, patient_id, contact_id, trigger_source, status, client_event_id, created_at
                FROM help_requests
                WHERE client_event_id = %s
                """,
                (body.client_event_id,),
            ).fetchone()
            if existing:
                return {
                    "help_request": existing,
                    "primary_contact": primary_contact if body.status == "confirmed" else None,
                    "contacts": contacts if body.status == "confirmed" else [],
                    "idempotent_replay": True,
                }

        req = conn.execute(
            """
            INSERT INTO help_requests (patient_id, contact_id, trigger_source, status, client_event_id)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id, patient_id, contact_id, trigger_source, status, client_event_id, created_at
            """,
            (target_patient_id, chosen_contact_id, body.trigger_source, body.status, body.client_event_id),
        ).fetchone()

    return {
        "help_request": req,
        "primary_contact": primary_contact if body.status == "confirmed" else None,
        "contacts": contacts if body.status == "confirmed" else [],
        "idempotent_replay": False,
    }


@router.post("/voice", dependencies=[Depends(rate_limit("patient_voice", 30, 60))])
async def handle_patient_voice(
    text: str | None = Form(default=None),
    input_mode: str | None = Form(default=None),
    language: str | None = Form(default=None),
    audio: UploadFile | None = File(default=None),
    patient_id: UUID | None = Query(default=None),
    ctx: AuthContext = Depends(get_auth_context),
) -> dict:
    target_patient_id = resolve_patient_scope(ctx, patient_id)
    started = time.perf_counter()

    if audio is None and (text is None or not text.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either an audio clip or text command.",
        )

    resolved_mode = input_mode if input_mode in ("voice", "text", "quick_tap") else (
        "voice" if audio is not None else "text"
    )
    stt_provider = "none"
    detected_lang = language

    if audio is not None:
        audio_bytes = await audio.read()
        if not audio_bytes:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Audio clip is empty.")
        if len(audio_bytes) > _MAX_VOICE_CLIP_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Voice clip must be 5 MB or smaller.",
            )
        try:
            transcript, detected_lang, stt_provider = transcribe_audio_with_groq(
                audio_bytes,
                audio.filename or "voice.webm",
                audio.content_type or "audio/webm",
                language_hint=language,
            )
        except RuntimeError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc
        finally:
            # Privacy rule: explicitly drop raw audio buffer immediately after transcription
            del audio_bytes
    else:
        transcript = (text or "").strip()

    with get_conn() as conn:
        people, recordings = _load_patient_people_and_recordings(conn, target_patient_id)
        occurrences, next_due = _load_today_reminders(conn, target_patient_id)
        patient_prefs_row = conn.execute(
            "SELECT care_preferences FROM patients WHERE id = %s",
            (target_patient_id,),
        ).fetchone()
        safe_places = (patient_prefs_row or {}).get("care_preferences", {}).get("safe_places") or []
        primary_contact = conn.execute(
            """
            SELECT id, name, relationship, phone_number
            FROM trusted_contacts
            WHERE patient_id = %s AND is_active = true
            ORDER BY is_primary DESC, created_at ASC
            LIMIT 1
            """,
            (target_patient_id,),
        ).fetchone()

    llm_result = classify_intent_with_groq(
        transcript,
        people,
        recordings,
        next_due,
        occurrences,
        primary_contact,
    )
    det_intent, det_conf, matched_person, matched_rec = classify_intent_deterministic(
        transcript, people, recordings
    )

    if llm_result is not None:
        intent, confidence, llm_rec_id, llm_speech = llm_result
    else:
        intent, confidence, llm_rec_id, llm_speech = det_intent, det_conf, None, None

    selected_rec = matched_rec
    if llm_rec_id:
        for rec in recordings:
            if str(rec["id"]) == str(llm_rec_id):
                selected_rec = rec
                break
    if intent == "PLAY_RECORDING" and selected_rec is None and recordings:
        selected_rec = recordings[0]

    action: dict[str, Any] = {"type": intent}
    requires_confirmation = False
    fallback_speech = ""

    if intent == "IDENTIFY_PERSON":
        fallback_speech = "Opening the camera so we can check who is with you."
        action = {"type": "OPEN_SCAN"}
    elif intent == "PLAY_RECORDING":
        if selected_rec:
            who = selected_rec.get("person_name") or selected_rec["title"]
            fallback_speech = f"Here is a recorded voice message: {selected_rec['title']} from {who}."
            action = {
                "type": "PLAY_RECORDING",
                "recording_id": str(selected_rec["id"]),
                "title": selected_rec["title"],
                "playback_url": selected_rec.get("playback_url"),
            }
        else:
            fallback_speech = "There are no recorded family voice messages saved yet."
            action = {"type": "NO_RECORDINGS"}
    elif intent == "GET_NEXT_REMINDER":
        if next_due:
            inst = f" {next_due['instruction']}" if next_due.get("instruction") else ""
            fallback_speech = f"Your next reminder is {next_due['title']} at {next_due['time_of_day']}.{inst}"
            action = {"type": "SHOW_REMINDER", "reminder": next_due}
        else:
            fallback_speech = "You have no remaining reminders scheduled for today."
            action = {"type": "SHOW_REMINDERS"}
    elif intent == "GET_TODAY_ROUTINE":
        if occurrences:
            titles = ", ".join(f"{o['title']} at {o['time_of_day']}" for o in occurrences[:3])
            fallback_speech = f"Today you have {len(occurrences)} reminder(s): {titles}."
        else:
            fallback_speech = "You have no reminders scheduled for today."
        action = {"type": "SHOW_REMINDERS", "count": len(occurrences)}
    elif intent == "NAVIGATE_HOME":
        home_place = next((p for p in safe_places if p.get("is_home")), safe_places[0] if safe_places else None)
        if home_place:
            addr = f" at {home_place['address']}" if home_place.get("address") else ""
            fallback_speech = f"Opening directions to {home_place.get('label', 'Home')}{addr}."
        else:
            fallback_speech = "Opening GPS maps so we can guide you to a safe place."
        action = {"type": "OPEN_NAVIGATION", "home_place": home_place}
    elif intent == "REQUEST_HELP":
        requires_confirmation = True
        if primary_contact:
            fallback_speech = (
                f"Would you like me to help you call {primary_contact['name']}, "
                f"your {primary_contact['relationship']}?"
            )
            action = {"type": "CONFIRM_HELP", "primary_contact": primary_contact}
        else:
            fallback_speech = "Please confirm if you would like to reach a trusted contact."
            action = {"type": "CONFIRM_HELP", "primary_contact": None}
    else:
        fallback_speech = (
            "I can help identify someone, play a family voice message, "
            "check your reminders, or help call a trusted contact."
        )
        action = {"type": "UNKNOWN_INTENT"}

    speech_text = llm_speech or fallback_speech
    latency_ms = max(0, int((time.perf_counter() - started) * 1000))

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO voice_interactions (
                patient_id, input_mode, language, transcript_text,
                mapped_intent, confidence, stt_provider, latency_ms, was_resolved
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                target_patient_id,
                resolved_mode,
                detected_lang,
                transcript,
                intent,
                confidence,
                stt_provider,
                latency_ms,
                intent != "UNKNOWN_INTENT",
            ),
        )

    return {
        "intent": intent,
        "transcript": transcript,
        "speech_text": speech_text,
        "action": action,
        "requires_confirmation": requires_confirmation,
        "matched_person_id": str(matched_person["id"]) if matched_person else None,
    }


@router.post("/recognition", dependencies=[Depends(rate_limit("patient_recognition", 25, 60))])
async def recognize_person(
    file: UploadFile = File(...),
    patient_id: UUID | None = Query(default=None),
    ctx: AuthContext = Depends(get_auth_context),
) -> dict:
    """Single-frame 3-state face recognition. Never guesses identity and never persists raw frames."""
    target_patient_id = resolve_patient_scope(ctx, patient_id)
    started = time.perf_counter()
    settings = get_settings()

    frame_bytes = await file.read()
    if not frame_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Image frame is empty.")
    if len(frame_bytes) > _MAX_VOICE_CLIP_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image frame must be 5 MB or smaller.",
        )

    try:
        analysis = analyze_single_face_frame(frame_bytes, extract_avatar=False)
    finally:
        # Privacy rule: discard raw camera recognition frame immediately after inference
        del frame_bytes

    matched_person = None
    top_score = None
    second_score = None
    margin = None
    matched_profile_uuid = None

    if analysis.state != "OK" or analysis.embedding is None:
        result_state = analysis.state
        message = analysis.reason
    else:
        with get_conn() as conn:
            enrolled = conn.execute(
                """
                SELECT fe.person_profile_id, fe.embedding
                FROM face_enrolments fe
                JOIN person_profiles pp ON pp.id = fe.person_profile_id
                WHERE fe.patient_id = %s
                  AND fe.revoked_at IS NULL
                  AND fe.model_version = %s
                  AND pp.is_active = true
                """,
                (target_patient_id, settings.face_model_name),
            ).fetchall()

        match = match_embeddings(
            analysis.embedding,
            enrolled,
            t_match=settings.face_match_threshold,
            t_margin=settings.face_margin_threshold,
        )
        result_state = match["state"]
        top_score = match["top_score"]
        second_score = match["second_score"]
        margin = match["margin"]

        if result_state == "MATCH" and match["matched_profile_id"]:
            matched_profile_uuid = UUID(match["matched_profile_id"])
            with get_conn() as conn:
                people, _ = _load_patient_people_and_recordings(conn, target_patient_id)
            for p in people:
                if str(p["id"]) == str(matched_profile_uuid):
                    matched_person = p
                    break
            if matched_person is None:
                result_state = "UNKNOWN"
                matched_profile_uuid = None
                message = "I'm not sure who this is."
            else:
                message = f"This is {matched_person['display_name']}, your {matched_person['relationship'].lower()}."
        else:
            message = "I'm not sure who this is."

    latency_ms = measure_ms(started)
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO recognition_attempts (
                patient_id, matched_profile_id, result_state,
                top_score, second_score, margin, quality_metrics,
                model_version, threshold_used, latency_ms
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                target_patient_id,
                matched_profile_uuid,
                result_state,
                top_score,
                second_score,
                margin,
                Jsonb(analysis.quality_metrics),
                settings.face_model_name,
                settings.face_match_threshold,
                latency_ms,
            ),
        )

    return {
        "state": result_state,
        "message": message,
        "person": matched_person,
    }
