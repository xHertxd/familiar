from contextlib import contextmanager
from typing import Iterator
import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.config import get_settings

_pool: ConnectionPool | None = None


def init_pool() -> None:
    """Initialize PostgreSQL connection pool if DATABASE_URL is configured."""
    global _pool
    settings = get_settings()
    if not settings.database_url:
        _pool = None
        return
    if _pool is None:
        _pool = ConnectionPool(
            conninfo=settings.database_url,
            min_size=1,
            max_size=10,
            max_idle=120,
            check=ConnectionPool.check_connection,
            kwargs={"row_factory": dict_row, "prepare_threshold": None},
            open=True,
        )


def close_pool() -> None:
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None


def is_db_configured() -> bool:
    return bool(get_settings().database_url)


@contextmanager
def get_conn() -> Iterator[psycopg.Connection]:
    """Yield a pooled database connection with automatic commit/rollback."""
    if _pool is None:
        init_pool()
    if _pool is None:
        raise RuntimeError("DATABASE_URL is not configured.")
    with _pool.connection() as conn:
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise


def check_db_health() -> tuple[bool, str]:
    if not is_db_configured():
        return False, "DATABASE_URL not set"
    try:
        with get_conn() as conn:
            conn.execute("SELECT 1").fetchone()
        return True, "ok"
    except Exception as exc:
        return False, str(exc)
