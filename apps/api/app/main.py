from contextlib import asynccontextmanager
import logging
import os
import threading
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import close_pool, init_pool
from app.exceptions import register_exception_handlers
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
    allow_origin_regex=r"^https://.*$|^http://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


register_exception_handlers(app)


app.include_router(health.router, prefix="/api/v1")
app.include_router(auth.router, prefix="/api/v1")
app.include_router(caregiver.router, prefix="/api/v1")
app.include_router(patient.router, prefix="/api/v1")
