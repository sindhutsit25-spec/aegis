"""SQLAlchemy database engine and session factory for PostgreSQL (with optional local dev fallback)."""

from __future__ import annotations

import logging
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings

logger = logging.getLogger("aegis.db")


def build_engine(database_url: str | None = None):
    url = database_url or settings.DATABASE_URL
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    return create_engine(url, pool_pre_ping=True, connect_args=connect_args)


def resolve_runtime_engine():
    url = settings.DATABASE_URL
    if url.startswith("sqlite") or not settings.ALLOW_SQLITE_FALLBACK:
        return build_engine(url)

    probe_connect_args = {"connect_timeout": 2} if url.startswith("postgresql") else {}
    primary = create_engine(url, pool_pre_ping=True, connect_args=probe_connect_args)

    try:
        with primary.connect() as conn:
            conn.execute(text("SELECT 1"))
        primary.dispose()
        return build_engine(url)
    except Exception as exc:
        logger.warning(
            "PostgreSQL is not reachable at DATABASE_URL (%s). Falling back to local SQLite dev DB: %s",
            exc.__class__.__name__,
            settings.SQLITE_FALLBACK_URL,
        )
        print(
            f"[AEGIS DB] PostgreSQL not reachable; using local SQLite dev database ({settings.SQLITE_FALLBACK_URL}). "
            "Set DATABASE_URL to a running PostgreSQL instance for PostgreSQL mode."
        )
        primary.dispose()
        return build_engine(settings.SQLITE_FALLBACK_URL)


engine = resolve_runtime_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
