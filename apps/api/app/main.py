from contextlib import asynccontextmanager
import logging
import os
import threading
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.db import close_pool, init_pool
from app.routers import auth, caregiver, health, patient
from app.services.face import _get_face_app

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)


def _warmup_face_async() -> None:
    try:
        _get_face_app()
        logging.getLogger(__name__).info("Face recognition model warmed up.")
    except Exception as exc:
        logging.getLogger(__name__).warning("Face model warmup deferred: %s", exc)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_pool()
    if settings.face_warmup_on_start and not os.environ.get("PYTEST_CURRENT_TEST"):
        threading.Thread(target=_warmup_face_async, daemon=True).start()
    try:
        yield
    finally:
        close_pool()


settings = get_settings()
app = FastAPI(
    title="FAMILIAR API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
    code_map = {
        401: "UNAUTHENTICATED",
        403: "FORBIDDEN",
        404: "NOT_FOUND",
        429: "RATE_LIMITED",
    }
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": code_map.get(exc.status_code, f"HTTP_{exc.status_code}"),
                "message": str(exc.detail),
            }
        },
    )


app.include_router(health.router, prefix="/api/v1")
app.include_router(auth.router, prefix="/api/v1")
app.include_router(caregiver.router, prefix="/api/v1")
app.include_router(patient.router, prefix="/api/v1")
