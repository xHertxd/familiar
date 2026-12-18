import json
import re
from typing import Any
import httpx

from app.config import get_settings

ALLOWED_INTENTS = (
    "IDENTIFY_PERSON",
    "PLAY_RECORDING",
    "GET_NEXT_REMINDER",
    "GET_TODAY_ROUTINE",
    "NAVIGATE_HOME",
    "REQUEST_HELP",
    "UNKNOWN_INTENT",
)

_HELP_KEYWORDS = (
    "help",
    "emergency",
    "call",
    "contact",
    "scared",
    "madad",
    "bachao",
    "phone",
)
_NAV_KEYWORDS = (
    "take me home",
    "go home",
    "where is home",
    "navigate",
    "directions",
    "safe place",
    "i am lost",
    "i'm lost",
    "lost",
    "map",
    "ghar",
    "rasta",
)
_IDENTIFY_KEYWORDS = (
    "who is",
    "who's",
    "kaun",
    "kon",
    "identify",
    "recognize",
    "recognise",
    "face",
    "camera",
    "person",
)
_PLAY_KEYWORDS = (
    "play",
    "voice",
    "recording",
    "message",
    "audio",
    "listen",
    "hear",
    "sunao",
    "aawaz",
    "awaaz",
    "sandesh",
)
_NEXT_REMINDER_KEYWORDS = (
    "next reminder",
    "next",
    "upcoming",
    "medicine",
    "pill",
    "dawai",
    "agla",
    "abhi kya",
)
_ROUTINE_KEYWORDS = (
    "today",
    "routine",
    "schedule",
    "reminders",
    "tasks",
    "aaj",
    "kya karna",
    "list",
)


def transcribe_audio_with_groq(
    audio_bytes: bytes,
    filename: str,
    mime_type: str,
    language_hint: str | None = None,
) -> tuple[str, str | None, str]:
    """Send short audio clip to Groq Whisper STT and discard bytes immediately after."""
    settings = get_settings()
    if not settings.groq_api_key:
        raise RuntimeError("GROQ_API_KEY is not configured.")

    files = {
        "file": (filename or "voice.webm", audio_bytes, mime_type or "audio/webm"),
    }
    data: dict[str, Any] = {
        "model": settings.groq_stt_model,
        "response_format": "verbose_json",
    }
    if language_hint in ("en", "hi"):
        data["language"] = language_hint

    with httpx.Client(timeout=20.0) as client:
        resp = client.post(
            "https://api.groq.com/openai/v1/audio/transcriptions",
            headers={"Authorization": f"Bearer {settings.groq_api_key}"},
            data=data,
            files=files,
        )
    if resp.status_code >= 400:
        raise RuntimeError(f"Groq STT failed ({resp.status_code}): {resp.text}")

    payload = resp.json()
    transcript = (payload.get("text") or "").strip()
    detected_lang = payload.get("language")
    return transcript, detected_lang, f"groq:{settings.groq_stt_model}"


def _match_person_or_recording(
    transcript: str,
    people: list[dict],
    recordings: list[dict],
) -> tuple[dict | None, dict | None]:
    """Match a mentioned person (via display_name or phonetic_aliases) and recording."""
    text_lower = transcript.lower()
    matched_person = None
    for person in people:
        candidates = [person["display_name"], *(person.get("phonetic_aliases") or [])]
        for alias in candidates:
            clean = (alias or "").strip().lower()
            if clean and re.search(rf"\b{re.escape(clean)}\b", text_lower):
                matched_person = person
                break
        if matched_person:
            break

    if matched_person:
        for rec in recordings:
            if str(rec.get("person_profile_id")) == str(matched_person["id"]):
                return matched_person, rec

    for rec in recordings:
        title_clean = (rec.get("title") or "").strip().lower()
        if title_clean and title_clean in text_lower:
            return matched_person, rec

    if recordings and any(kw in text_lower for kw in _PLAY_KEYWORDS):
        return matched_person, recordings[0]

    return matched_person, None


def classify_intent_deterministic(
    transcript: str,
    people: list[dict],
    recordings: list[dict],
) -> tuple[str, float, dict | None, dict | None]:
    """Deterministic keyword + phonetic alias fallback router."""
    lower = transcript.lower().strip()
    if not lower:
        return "UNKNOWN_INTENT", 0.0, None, None

    matched_person, matched_rec = _match_person_or_recording(transcript, people, recordings)

    if any(kw in lower for kw in _HELP_KEYWORDS):
        return "REQUEST_HELP", 0.9, matched_person, matched_rec
    if any(kw in lower for kw in _NAV_KEYWORDS):
        return "NAVIGATE_HOME", 0.9, matched_person, matched_rec
    if any(kw in lower for kw in _IDENTIFY_KEYWORDS):
        return "IDENTIFY_PERSON", 0.9, matched_person, matched_rec
    if any(kw in lower for kw in _PLAY_KEYWORDS) or matched_rec is not None:
        return "PLAY_RECORDING", 0.85, matched_person, matched_rec
    if any(kw in lower for kw in _NEXT_REMINDER_KEYWORDS):
        return "GET_NEXT_REMINDER", 0.85, matched_person, matched_rec
    if any(kw in lower for kw in _ROUTINE_KEYWORDS):
        return "GET_TODAY_ROUTINE", 0.85, matched_person, matched_rec

    return "UNKNOWN_INTENT", 0.3, matched_person, matched_rec


def classify_intent_with_groq(
    transcript: str,
    people: list[dict],
    recordings: list[dict],
    next_due: dict | None,
    occurrences: list[dict],
    primary_contact: dict | None,
) -> tuple[str, float, str | None, str | None] | None:
    """Use constrained Groq LLM for 6-intent classification and grounded phrasing."""
    settings = get_settings()
    if not settings.groq_api_key or not transcript.strip():
        return None

    people_summary = [
        {
            "id": str(p["id"]),
            "name": p["display_name"],
            "aliases": p.get("phonetic_aliases") or [],
            "relationship": p["relationship"],
        }
        for p in people
    ]
    rec_summary = [
        {
            "id": str(r["id"]),
            "title": r["title"],
            "person_profile_id": str(r["person_profile_id"]) if r.get("person_profile_id") else None,
        }
        for r in recordings
    ]
    facts = {
        "people": people_summary,
        "recordings": rec_summary,
        "next_reminder": next_due,
        "today_reminders_count": len(occurrences),
        "primary_contact": primary_contact,
    }

    system_prompt = (
        "You are a calm, respectful assistant for an Alzheimer's care app. "
        "Classify the user's message into EXACTLY ONE intent from: "
        "IDENTIFY_PERSON, PLAY_RECORDING, GET_NEXT_REMINDER, GET_TODAY_ROUTINE, NAVIGATE_HOME, REQUEST_HELP, UNKNOWN_INTENT. "
        "Reply ONLY with valid JSON: "
        '{"intent": "...", "confidence": 0.0-1.0, "recording_id": "uuid or null", "speech_text": "1-2 short calm sentences"}. '
        "CRITICAL RULES: Use ONLY facts provided in the JSON context. Never invent names, memories, or medical advice. "
        "Never ask 'do you remember?'. Keep speech_text gentle and under 35 words."
    )

    try:
        with httpx.Client(timeout=12.0) as client:
            resp = client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.groq_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.groq_llm_model,
                    "temperature": 0.1,
                    "max_tokens": 220,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {
                            "role": "user",
                            "content": json.dumps({"transcript": transcript, "facts": facts}),
                        },
                    ],
                },
            )
        if resp.status_code >= 400:
            return None
        content = resp.json()["choices"][0]["message"]["content"]
        parsed = json.loads(content)
        intent = parsed.get("intent")
        if intent not in ALLOWED_INTENTS:
            return None
        conf = float(parsed.get("confidence", 0.8))
        rec_id = parsed.get("recording_id")
        speech_text = (parsed.get("speech_text") or "").strip() or None
        return intent, max(0.0, min(1.0, conf)), rec_id, speech_text
    except Exception:
        return None
