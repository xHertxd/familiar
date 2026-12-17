from dataclasses import dataclass
import threading
import time
from typing import Any
import numpy as np

from app.config import get_settings

_MODEL_LOCK = threading.Lock()
_FACE_APP: Any = None


@dataclass(frozen=True)
class FaceAnalysisResult:
    state: str  # "OK" | "NO_FACE" | "UNCERTAIN" | "POOR_QUALITY"
    reason: str
    embedding: list[float] | None
    detector_score: float
    quality_metrics: dict[str, Any]
    avatar_jpeg: bytes | None = None


def _get_face_app():
    global _FACE_APP
    if _FACE_APP is not None:
        return _FACE_APP
    with _MODEL_LOCK:
        if _FACE_APP is None:
            from insightface.app import FaceAnalysis

            settings = get_settings()
            app = FaceAnalysis(name=settings.face_model_name, providers=["CPUExecutionProvider"])
            app.prepare(ctx_id=-1, det_size=(640, 640))
            _FACE_APP = app
    return _FACE_APP


def analyze_single_face_frame(
    image_bytes: bytes,
    *,
    extract_avatar: bool = False,
) -> FaceAnalysisResult:
    """Decode an image in memory, run quality checks, and extract a normalized 512-d embedding."""
    try:
        import cv2
    except ImportError:
        return FaceAnalysisResult(
            state="POOR_QUALITY",
            reason="Face recognition dependencies are not installed on this server.",
            embedding=None,
            detector_score=0.0,
            quality_metrics={"missing_deps": True},
        )

    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None or bgr.size == 0:
        return FaceAnalysisResult(
            state="POOR_QUALITY",
            reason="Could not read image frame. Please try again.",
            embedding=None,
            detector_score=0.0,
            quality_metrics={"decode_error": True},
        )

    h, w = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    brightness = float(np.mean(gray))
    blur_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    face_app = _get_face_app()
    faces = face_app.get(bgr)

    if len(faces) == 0:
        return FaceAnalysisResult(
            state="NO_FACE",
            reason="No face detected. Please center the person in the camera.",
            embedding=None,
            detector_score=0.0,
            quality_metrics={"face_count": 0, "brightness": round(brightness, 1), "blur_var": round(blur_var, 1)},
        )

    if len(faces) > 1:
        return FaceAnalysisResult(
            state="UNCERTAIN",
            reason="More than one face is in view. Please point the camera at one person at a time.",
            embedding=None,
            detector_score=0.0,
            quality_metrics={"face_count": len(faces), "brightness": round(brightness, 1), "blur_var": round(blur_var, 1)},
        )

    face = faces[0]
    det_score = float(getattr(face, "det_score", 0.0))
    x1, y1, x2, y2 = [int(v) for v in face.bbox]
    box_w = max(0, x2 - x1)
    box_h = max(0, y2 - y1)
    width_ratio = box_w / max(1, w)

    metrics = {
        "face_count": 1,
        "brightness": round(brightness, 1),
        "blur_var": round(blur_var, 1),
        "box_w": box_w,
        "box_h": box_h,
        "width_ratio": round(width_ratio, 3),
        "det_score": round(det_score, 3),
    }

    if brightness < 20.0:
        return FaceAnalysisResult(
            state="POOR_QUALITY",
            reason="Lighting is too dim. Move toward a brighter light and try again.",
            embedding=None,
            detector_score=det_score,
            quality_metrics=metrics,
        )
    if blur_var < 8.0:
        return FaceAnalysisResult(
            state="POOR_QUALITY",
            reason="The photo looks blurry. Hold the camera steady and try again.",
            embedding=None,
            detector_score=det_score,
            quality_metrics=metrics,
        )
    if box_w < 80 or box_h < 80 or width_ratio < 0.12 or det_score < 0.65:
        return FaceAnalysisResult(
            state="POOR_QUALITY",
            reason="Please move a little closer so the face is clearly visible.",
            embedding=None,
            detector_score=det_score,
            quality_metrics=metrics,
        )

    normed = getattr(face, "normed_embedding", None)
    if normed is None:
        raw_emb = np.asarray(face.embedding, dtype=np.float32)
        norm = np.linalg.norm(raw_emb)
        if norm <= 1e-8:
            return FaceAnalysisResult(
                state="POOR_QUALITY",
                reason="Could not extract a clear face signature. Please try again.",
                embedding=None,
                detector_score=det_score,
                quality_metrics=metrics,
            )
        normed = raw_emb / norm

    embedding_list = [float(x) for x in normed.tolist()]
    if len(embedding_list) != 512:
        return FaceAnalysisResult(
            state="POOR_QUALITY",
            reason="Unexpected embedding size from face model.",
            embedding=None,
            detector_score=det_score,
            quality_metrics=metrics,
        )

    avatar_jpeg = None
    if extract_avatar:
        pad_x = int(box_w * 0.25)
        pad_y = int(box_h * 0.25)
        cx1 = max(0, x1 - pad_x)
        cy1 = max(0, y1 - pad_y)
        cx2 = min(w, x2 + pad_x)
        cy2 = min(h, y2 + pad_y)
        crop = bgr[cy1:cy2, cx1:cx2]
        if crop.size > 0:
            ok, encoded = cv2.imencode(".jpg", crop, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
            if ok:
                avatar_jpeg = encoded.tobytes()

    return FaceAnalysisResult(
        state="OK",
        reason="ok",
        embedding=embedding_list,
        detector_score=det_score,
        quality_metrics=metrics,
        avatar_jpeg=avatar_jpeg,
    )


def match_embeddings(
    probe_embedding: list[float],
    enrolled_rows: list[dict],
    *,
    t_match: float,
    t_margin: float,
) -> dict[str, Any]:
    """Compare probe against active enrolled embeddings using strict 3-state logic."""
    if not enrolled_rows:
        return {
            "state": "UNKNOWN",
            "matched_profile_id": None,
            "top_score": None,
            "second_score": None,
            "margin": None,
        }

    probe = np.asarray(probe_embedding, dtype=np.float32)
    probe_norm = np.linalg.norm(probe)
    if probe_norm <= 1e-8:
        return {
            "state": "POOR_QUALITY",
            "matched_profile_id": None,
            "top_score": None,
            "second_score": None,
            "margin": None,
        }
    probe = probe / probe_norm

    best_by_profile: dict[str, float] = {}
    for row in enrolled_rows:
        pid = str(row["person_profile_id"])
        vec = np.asarray(row["embedding"], dtype=np.float32)
        vec_norm = np.linalg.norm(vec)
        if vec_norm <= 1e-8:
            continue
        score = float(np.dot(probe, vec / vec_norm))
        if pid not in best_by_profile or score > best_by_profile[pid]:
            best_by_profile[pid] = score

    if not best_by_profile:
        return {
            "state": "UNKNOWN",
            "matched_profile_id": None,
            "top_score": None,
            "second_score": None,
            "margin": None,
        }

    ranked = sorted(best_by_profile.items(), key=lambda kv: kv[1], reverse=True)
    top_id, top_score = ranked[0]
    second_score = ranked[1][1] if len(ranked) > 1 else None
    margin = (top_score - second_score) if second_score is not None else None

    if top_score < t_match:
        state = "UNKNOWN"
        matched_id = None
    elif margin is not None and margin < t_margin:
        state = "UNCERTAIN"
        matched_id = None
    else:
        state = "MATCH"
        matched_id = top_id

    return {
        "state": state,
        "matched_profile_id": matched_id,
        "top_score": round(top_score, 4),
        "second_score": round(second_score, 4) if second_score is not None else None,
        "margin": round(margin, 4) if margin is not None else None,
    }


def measure_ms(start_perf: float) -> int:
    return max(0, int((time.perf_counter() - start_perf) * 1000))
