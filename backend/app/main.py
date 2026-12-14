"""FastAPI entry point for AEGIS AI backend."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text

from app.api import admin, auth, civic, feedback, iot, routes, safe_circle, sos
from app.core.config import settings
from app.core.security import hash_password
from app.db.session import Base, SessionLocal, engine
from app.models.models import User


def seed_default_admin() -> None:
    if not settings.ALLOW_DEMO_ADMIN_SEED:
        return
    db = SessionLocal()
    try:
        admin_email = "admin@aegis-ai.org"
        existing = db.query(User).filter(User.email == admin_email).first()
        if not existing:
            db.add(
                User(
                    full_name="AEGIS System Admin",
                    email=admin_email,
                    phone="+910000000000",
                    password_hash=hash_password("Admin@Aegis123"),
                    role="admin",
                )
            )
            db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    # Lightweight column check for existing dev databases
    inspector = inspect(engine)
    if "trusted_contacts" in inspector.get_table_names():
        cols = {c["name"] for c in inspector.get_columns("trusted_contacts")}
        if "email" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE trusted_contacts ADD COLUMN email VARCHAR(255)"))
    seed_default_admin()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="AEGIS AI – Predictive Women's Safety and Smart Emergency Response Backend",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

upload_root = Path(settings.UPLOAD_DIR).parent
upload_root.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(upload_root)), name="uploads")

app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(routes.router, prefix=settings.API_V1_PREFIX)
app.include_router(sos.router, prefix=settings.API_V1_PREFIX)
app.include_router(safe_circle.router, prefix=settings.API_V1_PREFIX)
app.include_router(iot.router, prefix=settings.API_V1_PREFIX)
app.include_router(civic.router, prefix=settings.API_V1_PREFIX)
app.include_router(feedback.router, prefix=settings.API_V1_PREFIX)
app.include_router(admin.router, prefix=settings.API_V1_PREFIX)


@app.get("/health")
def health_check():
    return {"status": "ok", "service": settings.APP_NAME}
