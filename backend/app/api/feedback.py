"""Module 8: User Feedback and Rating API (strictly user-scoped access)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.models import Feedback, User
from app.schemas.schemas import FeedbackCreate, FeedbackOut

router = APIRouter(prefix="/feedback", tags=["User Feedback"])


@router.post("", response_model=FeedbackOut, status_code=status.HTTP_201_CREATED)
def submit_feedback(
    payload: FeedbackCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = Feedback(
        user_id=current_user.id,
        overall_rating=payload.overall_rating,
        route_rating=payload.route_rating,
        sos_rating=payload.sos_rating,
        wearable_rating=payload.wearable_rating,
        suggestions=payload.suggestions.strip() if payload.suggestions else None,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return FeedbackOut.model_validate(entry)


@router.get("/mine", response_model=list[FeedbackOut])
def list_my_feedback(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Feedback)
        .filter(Feedback.user_id == current_user.id)
        .order_by(Feedback.created_at.desc())
        .all()
    )
    return [FeedbackOut.model_validate(r) for r in rows]
