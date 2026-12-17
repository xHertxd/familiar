from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.db import get_conn
from app.security import AuthContext, get_auth_context, resolve_patient_scope

router = APIRouter(prefix="/patient", tags=["patient"])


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
