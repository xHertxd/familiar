from fastapi import APIRouter

from app.config import get_settings
from app.db import check_db_health
from app.storage import storage_service

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check() -> dict:
    settings = get_settings()
    db_ok, db_msg = check_db_health()
    return {
        "status": "ok" if db_ok else "degraded",
        "env": settings.app_env,
        "database": {"connected": db_ok, "detail": db_msg},
        "storage_backend": "local" if storage_service.use_local else "supabase",
        "ai": {
            "face_model": settings.face_model_name,
            "voice_stt_configured": bool(settings.groq_api_key),
        },
    }
