from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Literal
from uuid import UUID

from fastapi import HTTPException, Request, Response, status
import jwt

from app.config import get_settings

CAREGIVER_TOKEN_COOKIE = "mc_caregiver_token"
CAREGIVER_REFRESH_COOKIE = "mc_caregiver_refresh"
PATIENT_TOKEN_COOKIE = "mc_patient_token"
PATIENT_ID_COOKIE = "mc_patient_id"

TEN_YEARS_SECONDS = 60 * 60 * 24 * 365 * 10


def _cookie_attrs(request: Request) -> tuple[bool, Literal["lax", "none"]]:
    forwarded_proto = (request.headers.get("x-forwarded-proto") or "").lower()
    origin = (request.headers.get("origin") or "").lower()
    is_https = (
        request.url.scheme == "https"
        or forwarded_proto == "https"
        or origin.startswith("https://")
    )
    if is_https:
        return True, "none"
    return False, "lax"


def set_caregiver_cookies(
    response: Response,
    request: Request,
    *,
    access_token: str | None,
    refresh_token: str | None = None,
    patient_id: str | None = None,
) -> None:
    secure, samesite = _cookie_attrs(request)
    if access_token:
        response.set_cookie(
            key=CAREGIVER_TOKEN_COOKIE,
            value=access_token,
            max_age=TEN_YEARS_SECONDS,
            httponly=True,
            secure=secure,
            samesite=samesite,
            path="/",
        )
    if refresh_token:
        response.set_cookie(
            key=CAREGIVER_REFRESH_COOKIE,
            value=refresh_token,
            max_age=TEN_YEARS_SECONDS,
            httponly=True,
            secure=secure,
            samesite=samesite,
            path="/",
        )
    if patient_id:
        response.set_cookie(
            key=PATIENT_ID_COOKIE,
            value=str(patient_id),
            max_age=TEN_YEARS_SECONDS,
            httponly=True,
            secure=secure,
            samesite=samesite,
            path="/",
        )
    # Enforce hard Caregiver vs Patient isolation on shared cookies too
    response.delete_cookie(
        key=PATIENT_TOKEN_COOKIE,
        path="/",
        secure=secure,
        samesite=samesite,
    )


def set_patient_cookies(
    response: Response,
    request: Request,
    *,
    patient_token: str,
    patient_id: str,
) -> None:
    secure, samesite = _cookie_attrs(request)
    # Entering Patient Mode clears Caregiver cookies before setting patient token
    response.delete_cookie(
        key=CAREGIVER_TOKEN_COOKIE,
        path="/",
        secure=secure,
        samesite=samesite,
    )
    response.delete_cookie(
        key=CAREGIVER_REFRESH_COOKIE,
        path="/",
        secure=secure,
        samesite=samesite,
    )
    response.set_cookie(
        key=PATIENT_TOKEN_COOKIE,
        value=patient_token,
        max_age=TEN_YEARS_SECONDS,
        httponly=True,
        secure=secure,
        samesite=samesite,
        path="/",
    )
    response.set_cookie(
        key=PATIENT_ID_COOKIE,
        value=str(patient_id),
        max_age=TEN_YEARS_SECONDS,
        httponly=True,
        secure=secure,
        samesite=samesite,
        path="/",
    )


def clear_all_session_cookies(response: Response, request: Request) -> None:
    secure, samesite = _cookie_attrs(request)
    for cookie_name in (
        CAREGIVER_TOKEN_COOKIE,
        CAREGIVER_REFRESH_COOKIE,
        PATIENT_TOKEN_COOKIE,
        PATIENT_ID_COOKIE,
    ):
        response.delete_cookie(
            key=cookie_name,
            path="/",
            secure=secure,
            samesite=samesite,
        )


def issue_domain_handoff_token(
    *,
    mode: Literal["caregiver", "patient"],
    patient_id: UUID | str | None = None,
    access_token: str | None = None,
    refresh_token: str | None = None,
    patient_token: str | None = None,
) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "iss": "familiar-handoff",
        "mode": mode,
        "patient_id": str(patient_id) if patient_id else None,
        "access_token": access_token,
        "refresh_token": refresh_token,
        "patient_token": patient_token,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=15)).timestamp()),
    }
    return jwt.encode(payload, settings.app_secret_key, algorithm="HS256")


def decode_domain_handoff_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.app_secret_key,
            algorithms=["HS256"],
            issuer="familiar-handoff",
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Domain transfer link expired or invalid. Please generate a new one.",
        ) from exc

    mode = payload.get("mode")
    if mode not in ("caregiver", "patient"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid session transfer payload.",
        )
    return payload
