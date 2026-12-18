from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from typing import Literal
from uuid import UUID

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from jwt import PyJWKClient

from app.config import get_settings
from app.db import get_conn

_ph = PasswordHasher()
_bearer = HTTPBearer(auto_error=False)
_jwk_client: PyJWKClient | None = None


@dataclass(frozen=True)
class AuthContext:
    role: Literal["caregiver", "patient"]
    user_id: UUID | None = None
    patient_id: UUID | None = None
    session_id: UUID | None = None


def hash_secret(raw: str) -> str:
    return _ph.hash(raw)


def verify_secret(hashed: str, raw: str) -> bool:
    try:
        return _ph.verify(hashed, raw)
    except VerifyMismatchError:
        return False


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_opaque_token() -> str:
    return f"pat_{secrets.token_urlsafe(32)}"


def issue_caregiver_unlock_jwt(user_id: UUID, patient_id: UUID | None = None) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "iss": "familiar-api",
        "sub": str(user_id),
        "role": "caregiver",
        "patient_id": str(patient_id) if patient_id else None,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.caregiver_unlock_ttl_minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.app_secret_key, algorithm="HS256")


def _get_supabase_jwk_client() -> PyJWKClient | None:
    global _jwk_client
    settings = get_settings()
    if not settings.supabase_url:
        return None
    if _jwk_client is None:
        jwks_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
        _jwk_client = PyJWKClient(jwks_url)
    return _jwk_client


def _decode_supabase_jwt(token: str) -> dict:
    settings = get_settings()
    header = jwt.get_unverified_header(token)
    alg = header.get("alg", "HS256")

    if alg == "HS256":
        if not settings.supabase_jwt_secret:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="SUPABASE_JWT_SECRET not configured.",
            )
        return jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
        )

    jwk_client = _get_supabase_jwk_client()
    if jwk_client is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        )
    signing_key = jwk_client.get_signing_key_from_jwt(token)
    return jwt.decode(
        token,
        signing_key.key,
        algorithms=[alg],
        audience="authenticated",
    )


def get_auth_context(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> AuthContext:
    if creds is None or not creds.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    token = creds.credentials
    settings = get_settings()

    # 1. Patient opaque session token
    if token.startswith("pat_"):
        token_digest = hash_token(token)
        with get_conn() as conn:
            row = conn.execute(
                """
                SELECT id, patient_id, expires_at, revoked_at
                FROM patient_sessions
                WHERE token_hash = %s
                """,
                (token_digest,),
            ).fetchone()
        if not row or row["revoked_at"] is not None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid patient session.")
        if row["expires_at"] <= datetime.now(timezone.utc):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Patient session expired.")
        return AuthContext(
            role="patient",
            patient_id=row["patient_id"],
            session_id=row["id"],
        )

    # 2. Internal Caregiver Unlock JWT
    try:
        unverified = jwt.decode(token, options={"verify_signature": False})
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed token.") from exc

    if unverified.get("iss") == "familiar-api":
        try:
            payload = jwt.decode(token, settings.app_secret_key, algorithms=["HS256"])
        except jwt.PyJWTError as exc:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or invalid.") from exc
        if payload.get("role") != "caregiver":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Caregiver role required.")
        return AuthContext(
            role="caregiver",
            user_id=UUID(payload["sub"]),
            patient_id=UUID(payload["patient_id"]) if payload.get("patient_id") else None,
        )

    # 3. Supabase Caregiver JWT
    try:
        payload = _decode_supabase_jwt(token)
        return AuthContext(role="caregiver", user_id=UUID(payload["sub"]))
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid caregiver token.") from exc


def require_caregiver(ctx: AuthContext = Depends(get_auth_context)) -> AuthContext:
    if ctx.role != "caregiver" or ctx.user_id is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This action requires an authorised caregiver.",
        )
    return ctx


def verify_caregiver_patient_access(
    ctx: AuthContext,
    patient_id: UUID,
    *,
    require_primary: bool = False,
) -> None:
    if ctx.role != "caregiver" or ctx.user_id is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This action requires an authorised caregiver.",
        )
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT role FROM caregiver_memberships
            WHERE patient_id = %s AND user_id = %s AND status = 'active'
            """,
            (patient_id, ctx.user_id),
        ).fetchone()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have caregiver access to this patient.",
        )
    if require_primary and row["role"] != "primary_caregiver":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the primary caregiver can perform this action.",
        )


def resolve_patient_scope(ctx: AuthContext, patient_id: UUID | None = None) -> UUID:
    """Resolve active patient_id for patient or caregiver test calls."""
    if ctx.role == "patient":
        if ctx.patient_id is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid patient session.")
        if patient_id is not None and patient_id != ctx.patient_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-patient access denied.")
        return ctx.patient_id

    target = patient_id or ctx.patient_id
    if target is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="patient_id is required.")
    verify_caregiver_patient_access(ctx, target)
    return target
