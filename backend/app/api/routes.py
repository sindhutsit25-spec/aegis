"""Module 2: AI Safe Route Prediction API."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.models import User
from app.schemas.schemas import RoutePredictRequest, RoutePredictResponse
from app.services.route_service import _predictor, predict_routes_for_trip

router = APIRouter(prefix="/routes", tags=["AI Safe Routes"])


@router.post("/predict", response_model=RoutePredictResponse)
def predict_safe_routes(
    payload: RoutePredictRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = predict_routes_for_trip(
        db=db,
        start_lat=payload.start_lat,
        start_lng=payload.start_lng,
        end_lat=payload.end_lat,
        end_lng=payload.end_lng,
        travel_hour=payload.travel_hour,
    )
    return RoutePredictResponse(
        start_label=payload.start_label,
        end_label=payload.end_label,
        travel_hour=payload.travel_hour,
        routing_source=result["routing_source"],
        model_disclaimer=result["model_disclaimer"],
        routes=result["routes"],
    )


@router.get("/model-info")
def get_model_info(current_user: User = Depends(get_current_user)):
    return _predictor.metadata
