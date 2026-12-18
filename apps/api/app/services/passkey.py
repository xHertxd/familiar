from datetime import datetime, timedelta, timezone
import json
from typing import Any
from urllib.parse import urlparse
from uuid import UUID

import jwt
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from app.config import get_settings


def resolve_rp_and_origin(origin_header: str | None) -> tuple[str, str]:
    """Resolve WebAuthn RP ID and expected origin from request Origin header."""
    settings = get_settings()
    allowed = [o.rstrip("/") for o in (settings.cors_origin_list or ["http://localhost:3000"])]
    chosen = allowed[0]
    if origin_header:
        clean_origin = origin_header.rstrip("/")
        parsed_req = urlparse(clean_origin)
        host = (parsed_req.hostname or "").lower()
        if clean_origin in allowed:
            chosen = clean_origin
        elif host == "localhost":
            chosen = clean_origin
        elif parsed_req.scheme == "https" and (
            host.endswith(".xhertxd.me")
            or host.endswith(".workers.dev")
            or host.endswith(".pages.dev")
            or host.endswith(".vercel.app")
        ):
            chosen = clean_origin
        elif settings.app_env == "development" and host in ("localhost", "127.0.0.1"):
            chosen = clean_origin
    parsed = urlparse(chosen)
    rp_id = parsed.hostname or "localhost"
    return rp_id, chosen


def issue_challenge_token(challenge_bytes: bytes, purpose: str, subject_id: UUID) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "iss": "familiar-webauthn",
        "purpose": purpose,
        "sub": str(subject_id),
        "challenge": bytes_to_base64url(challenge_bytes),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=5)).timestamp()),
    }
    return jwt.encode(payload, settings.app_secret_key, algorithm="HS256")


def verify_challenge_token(token: str, purpose: str, expected_subject_id: UUID) -> bytes:
    settings = get_settings()
    payload = jwt.decode(token, settings.app_secret_key, algorithms=["HS256"])
    if payload.get("iss") != "familiar-webauthn" or payload.get("purpose") != purpose:
        raise ValueError("Invalid WebAuthn challenge token.")
    if payload.get("sub") != str(expected_subject_id):
        raise ValueError("Challenge subject mismatch.")
    return base64url_to_bytes(payload["challenge"])


def build_registration_options(
    *,
    user_id: UUID,
    user_label: str,
    existing_credential_ids: list[str],
    origin_header: str | None,
) -> tuple[dict[str, Any], str]:
    rp_id, _ = resolve_rp_and_origin(origin_header)
    exclude = [
        PublicKeyCredentialDescriptor(id=base64url_to_bytes(cid))
        for cid in existing_credential_ids
    ]
    options = generate_registration_options(
        rp_id=rp_id,
        rp_name="MemoCare Caregiver",
        user_id=user_id.bytes,
        user_name=user_label,
        user_display_name=user_label,
        exclude_credentials=exclude,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.PREFERRED,
        ),
    )
    challenge_token = issue_challenge_token(options.challenge, "register", user_id)
    return json.loads(options_to_json(options)), challenge_token


def verify_registration_payload(
    *,
    credential: dict[str, Any],
    challenge_token: str,
    user_id: UUID,
    origin_header: str | None,
) -> dict[str, Any]:
    rp_id, expected_origin = resolve_rp_and_origin(origin_header)
    expected_challenge = verify_challenge_token(challenge_token, "register", user_id)
    verified = verify_registration_response(
        credential=credential,
        expected_challenge=expected_challenge,
        expected_rp_id=rp_id,
        expected_origin=expected_origin,
        require_user_verification=False,
    )
    return {
        "credential_id": bytes_to_base64url(verified.credential_id),
        "public_key": bytes_to_base64url(verified.credential_public_key),
        "sign_count": verified.sign_count,
    }


def build_unlock_options(
    *,
    patient_id: UUID,
    credential_ids: list[str],
    origin_header: str | None,
) -> tuple[dict[str, Any], str]:
    rp_id, _ = resolve_rp_and_origin(origin_header)
    allow = [
        PublicKeyCredentialDescriptor(id=base64url_to_bytes(cid))
        for cid in credential_ids
    ]
    options = generate_authentication_options(
        rp_id=rp_id,
        allow_credentials=allow,
        user_verification=UserVerificationRequirement.PREFERRED,
    )
    challenge_token = issue_challenge_token(options.challenge, "unlock", patient_id)
    return json.loads(options_to_json(options)), challenge_token


def verify_unlock_payload(
    *,
    credential: dict[str, Any],
    challenge_token: str,
    patient_id: UUID,
    stored_public_key_b64: str,
    current_sign_count: int,
    origin_header: str | None,
) -> int:
    rp_id, expected_origin = resolve_rp_and_origin(origin_header)
    expected_challenge = verify_challenge_token(challenge_token, "unlock", patient_id)
    verified = verify_authentication_response(
        credential=credential,
        expected_challenge=expected_challenge,
        expected_rp_id=rp_id,
        expected_origin=expected_origin,
        credential_public_key=base64url_to_bytes(stored_public_key_b64),
        credential_current_sign_count=current_sign_count,
        require_user_verification=False,
    )
    return verified.new_sign_count
