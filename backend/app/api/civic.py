"""Module 6: Civic Safety Reporting & Heatmap API (with reporter PII protection)."""

from __future__ import annotations

from pathlib import Path
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.models import CivicReport, User
from app.schemas.schemas import CIVIC_CATEGORIES, CivicHeatmapPointOut, CivicReportOut

router = APIRouter(prefix="/civic", tags=["Civic Safety"])

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def _serialize_public_report(r: CivicReport) -> CivicReportOut:
    return CivicReportOut(
        id=r.id,
        category=r.category,
        description=r.description,
        latitude=r.latitude,
        longitude=r.longitude,
        image_url=f"/uploads/civic_reports/{Path(r.image_path).name}" if r.image_path else None,
        verification_status=r.verification_status,
        duplicate_of_id=r.duplicate_of_id,
        is_hidden=r.is_hidden,
        created_at=r.created_at,
    )


@router.post("/reports", response_model=CivicReportOut, status_code=status.HTTP_201_CREATED)
async def submit_civic_report(
    category: str = Form(...),
    description: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    image: UploadFile | None = File(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if category not in CIVIC_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid category. Must be one of: {', '.join(CIVIC_CATEGORIES)}",
        )
    if len(description.strip()) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a description of at least 8 characters.",
        )
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid coordinates.")

    saved_path: str | None = None
    if image and image.filename:
        ext = Path(image.filename).suffix.lower()
        if ext not in ALLOWED_IMAGE_EXTS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only .jpg, .jpeg, .png, and .webp images are permitted.",
            )
        content = await image.read()
        if len(content) > MAX_IMAGE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Image exceeds the 5 MB upload limit.",
            )
        upload_dir = Path(settings.UPLOAD_DIR)
        upload_dir.mkdir(parents=True, exist_ok=True)
        safe_name = f"{uuid.uuid4().hex}{ext}"
        dest = upload_dir / safe_name
        dest.write_bytes(content)
        saved_path = str(dest)

    report = CivicReport(
        reporter_user_id=current_user.id,
        category=category,
        description=description.strip(),
        latitude=latitude,
        longitude=longitude,
        image_path=saved_path,
        verification_status="pending",
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return _serialize_public_report(report)


@router.get("/reports", response_model=list[CivicReportOut])
def list_public_reports(
    category: str | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(CivicReport).filter(
        CivicReport.is_hidden == False,  # noqa: E712
        CivicReport.verification_status.in_(["pending", "verified"]),
    )
    if category:
        q = q.filter(CivicReport.category == category)
    reports = q.order_by(CivicReport.created_at.desc()).all()
    return [_serialize_public_report(r) for r in reports]


@router.get("/heatmap", response_model=list[CivicHeatmapPointOut])
def get_safety_heatmap(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reports = (
        db.query(CivicReport)
        .filter(
            CivicReport.is_hidden == False,  # noqa: E712
            CivicReport.verification_status.in_(["pending", "verified"]),
        )
        .all()
    )
    weight_map = {
        "Harassment report": 1.0,
        "Isolated location": 0.85,
        "Poor street lighting": 0.75,
        "Unsafe road": 0.7,
        "Other safety concern": 0.6,
    }
    return [
        CivicHeatmapPointOut(
            latitude=r.latitude,
            longitude=r.longitude,
            intensity=min(1.0, weight_map.get(r.category, 0.65) * (1.2 if r.verification_status == "verified" else 0.9)),
            category=r.category,
        )
        for r in reports
    ]
