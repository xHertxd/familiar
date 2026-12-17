from typing import Any
from uuid import UUID
import psycopg
from psycopg.types.json import Jsonb


def record_audit_event(
    conn: psycopg.Connection,
    *,
    patient_id: UUID,
    actor_id: UUID,
    action: str,
    resource_type: str,
    resource_id: UUID | None = None,
    change_summary: dict[str, Any] | None = None,
) -> None:
    """Append a structured entry to the caregiver audit_events table."""
    conn.execute(
        """
        INSERT INTO audit_events (patient_id, actor_id, action, resource_type, resource_id, change_summary)
        VALUES (%s, %s, %s, %s, %s, %s)
        """,
        (
            patient_id,
            actor_id,
            action,
            resource_type,
            resource_id,
            Jsonb(change_summary or {}),
        ),
    )
