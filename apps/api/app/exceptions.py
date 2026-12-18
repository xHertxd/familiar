from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
import logging
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("familiar.exceptions")


class ErrorCode(str, Enum):
    AUTH_REQUIRED = "ERR_AUTH_401"
    AUTH_INVALID_CREDENTIALS = "ERR_INVALID_CREDENTIALS_401"
    AUTH_TOKEN_EXPIRED = "ERR_TOKEN_EXPIRED_401"
    AUTH_PIN_LOCKED = "ERR_PIN_LOCKED_423"
    FORBIDDEN = "ERR_FORBIDDEN_403"
    PATIENT_MODE_FORBIDDEN = "ERR_PATIENT_MODE_403"
    BAD_REQUEST = "ERR_BAD_REQUEST_400"
    NOT_FOUND = "ERR_NOT_FOUND_404"
    ROUTE_NOT_FOUND = "ERR_ROUTE_NOT_FOUND_404"
    METHOD_NOT_ALLOWED = "ERR_METHOD_NOT_ALLOWED_405"
    CONFLICT = "ERR_CONFLICT_409"
    VALIDATION_ERROR = "ERR_VALIDATION_422"
    BIOMETRIC_QUALITY_LOW = "ERR_BIOMETRIC_QUALITY_422"
    RATE_LIMIT_EXCEEDED = "ERR_RATE_LIMITED_429"
    STORAGE_UNAVAILABLE = "ERR_STORAGE_503"
    AI_SERVICE_UNAVAILABLE = "ERR_AI_SERVICE_503"
    DATABASE_UNAVAILABLE = "ERR_DATABASE_503"
    INTERNAL_SERVER_ERROR = "ERR_INTERNAL_500"


STATUS_DEFAULT_CODES: dict[int, ErrorCode] = {
    400: ErrorCode.BAD_REQUEST,
    401: ErrorCode.AUTH_REQUIRED,
    403: ErrorCode.FORBIDDEN,
    404: ErrorCode.NOT_FOUND,
    405: ErrorCode.METHOD_NOT_ALLOWED,
    409: ErrorCode.CONFLICT,
    422: ErrorCode.VALIDATION_ERROR,
    423: ErrorCode.AUTH_PIN_LOCKED,
    429: ErrorCode.RATE_LIMIT_EXCEEDED,
    500: ErrorCode.INTERNAL_SERVER_ERROR,
    503: ErrorCode.STORAGE_UNAVAILABLE,
}


class MemoCareException(Exception):
    """Base structured domain exception for MemoCare backend APIs."""

    status_code: int = 500
    code: ErrorCode | str = ErrorCode.INTERNAL_SERVER_ERROR

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        code: ErrorCode | str | None = None,
        details: Any = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        if status_code is not None:
            self.status_code = status_code
        if code is not None:
            self.code = code
        self.message = message
        self.details = details
        self.headers = headers


class UnauthenticatedException(MemoCareException):
    status_code = 401
    code = ErrorCode.AUTH_REQUIRED


class InvalidCredentialsException(MemoCareException):
    status_code = 401
    code = ErrorCode.AUTH_INVALID_CREDENTIALS


class PinLockedException(MemoCareException):
    status_code = 423
    code = ErrorCode.AUTH_PIN_LOCKED


class ForbiddenException(MemoCareException):
    status_code = 403
    code = ErrorCode.FORBIDDEN


class PatientModeForbiddenException(MemoCareException):
    status_code = 403
    code = ErrorCode.PATIENT_MODE_FORBIDDEN


class NotFoundException(MemoCareException):
    status_code = 404
    code = ErrorCode.NOT_FOUND


class ConflictException(MemoCareException):
    status_code = 409
    code = ErrorCode.CONFLICT


class ValidationException(MemoCareException):
    status_code = 422
    code = ErrorCode.VALIDATION_ERROR


class BiometricQualityException(MemoCareException):
    status_code = 422
    code = ErrorCode.BIOMETRIC_QUALITY_LOW


class RateLimitException(MemoCareException):
    status_code = 429
    code = ErrorCode.RATE_LIMIT_EXCEEDED


class StorageUnavailableException(MemoCareException):
    status_code = 503
    code = ErrorCode.STORAGE_UNAVAILABLE


class AIServiceUnavailableException(MemoCareException):
    status_code = 503
    code = ErrorCode.AI_SERVICE_UNAVAILABLE


class DatabaseUnavailableException(MemoCareException):
    status_code = 503
    code = ErrorCode.DATABASE_UNAVAILABLE


def _get_request_id(request: Request) -> str:
    existing = getattr(request.state, "request_id", None)
    if existing:
        return str(existing)
    req_id = f"req_{uuid4().hex[:10]}"
    request.state.request_id = req_id
    return req_id


def build_error_payload(
    *,
    status_code: int,
    code: ErrorCode | str,
    message: str,
    request: Request,
    details: Any = None,
) -> dict[str, Any]:
    code_str = code.value if isinstance(code, ErrorCode) else str(code)
    req_id = _get_request_id(request)
    payload: dict[str, Any] = {
        "error": {
            "code": code_str,
            "status": status_code,
            "message": message,
            "path": request.url.path,
            "request_id": req_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    }
    if details is not None:
        payload["error"]["details"] = details
    return payload


def register_exception_handlers(app: FastAPI) -> None:
    """Attach unified MemoCare exception handlers and Request-ID middleware."""

    @app.middleware("http")
    async def inject_request_id(request: Request, call_next):
        req_id = request.headers.get("X-Request-ID") or f"req_{uuid4().hex[:10]}"
        request.state.request_id = req_id
        response = await call_next(request)
        response.headers.setdefault("X-Request-ID", req_id)
        return response

    @app.exception_handler(MemoCareException)
    async def memocare_exception_handler(
        request: Request, exc: MemoCareException
    ) -> JSONResponse:
        req_id = _get_request_id(request)
        headers = {"X-Request-ID": req_id, **(exc.headers or {})}
        return JSONResponse(
            status_code=exc.status_code,
            headers=headers,
            content=build_error_payload(
                status_code=exc.status_code,
                code=exc.code,
                message=exc.message,
                request=request,
                details=exc.details,
            ),
        )

    def _http_error_response(
        request: Request,
        status_code: int,
        detail: Any,
        headers: dict[str, str] | None = None,
    ) -> JSONResponse:
        req_id = _get_request_id(request)
        if status_code == 404 and str(detail).lower() == "not found":
            code: ErrorCode | str = ErrorCode.ROUTE_NOT_FOUND
            message = f"No endpoint exists at {request.url.path}."
        else:
            code = STATUS_DEFAULT_CODES.get(status_code, f"ERR_HTTP_{status_code}")
            message = detail if isinstance(detail, str) else str(detail)

        resp_headers = {"X-Request-ID": req_id, **(dict(headers) if headers else {})}
        return JSONResponse(
            status_code=status_code,
            headers=resp_headers,
            content=build_error_payload(
                status_code=status_code,
                code=code,
                message=message,
                request=request,
            ),
        )

    @app.exception_handler(HTTPException)
    async def fastapi_http_exception_handler(
        request: Request, exc: HTTPException
    ) -> JSONResponse:
        return _http_error_response(request, exc.status_code, exc.detail, exc.headers)

    @app.exception_handler(StarletteHTTPException)
    async def starlette_http_exception_handler(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        return _http_error_response(request, exc.status_code, exc.detail, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        req_id = _get_request_id(request)
        formatted = [
            {
                "field": ".".join(str(loc) for loc in err.get("loc", []) if loc != "body")
                or "request",
                "issue": err.get("msg", "Invalid value"),
                "type": err.get("type", "value_error"),
            }
            for err in exc.errors()
        ]
        summary = (
            f"Validation failed on {formatted[0]['field']}: {formatted[0]['issue']}"
            if formatted
            else "Request validation failed."
        )
        return JSONResponse(
            status_code=422,
            headers={"X-Request-ID": req_id},
            content=build_error_payload(
                status_code=422,
                code=ErrorCode.VALIDATION_ERROR,
                message=summary,
                request=request,
                details=formatted,
            ),
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        req_id = _get_request_id(request)
        logger.exception("Unhandled server exception [%s] on %s", req_id, request.url.path, exc_info=exc)
        return JSONResponse(
            status_code=500,
            headers={"X-Request-ID": req_id},
            content=build_error_payload(
                status_code=500,
                code=ErrorCode.INTERNAL_SERVER_ERROR,
                message="An unexpected error occurred on the server. Please quote the reference ID.",
                request=request,
            ),
        )
