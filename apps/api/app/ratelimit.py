from collections import defaultdict, deque
import os
import threading
import time
from fastapi import HTTPException, Request, status

_LOCK = threading.Lock()
_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def rate_limit(bucket: str, max_requests: int, window_seconds: int):
    """FastAPI dependency enforcing an in-memory sliding-window rate limit."""

    def _dependency(request: Request) -> None:
        if os.environ.get("PYTEST_CURRENT_TEST") and not request.headers.get("X-Test-Rate-Limit"):
            return

        client_ip = request.client.host if request.client else "unknown"
        key = f"{bucket}:{client_ip}"
        now = time.monotonic()
        cutoff = now - window_seconds

        with _LOCK:
            q = _BUCKETS[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please wait a moment and try again.",
                )
            q.append(now)

    return _dependency
