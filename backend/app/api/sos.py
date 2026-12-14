"""Module 3 & Module 7: Emergency SOS, ESP32 SOS Webhook, and Offline Sync API."""

from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.security import get_current_user, hash_token
from app.db.session import get_db
from app.models.models import EmergencyAlert, IoTDevice, TrustedContact, User
from app.schemas.schemas import (
    ESP32SOSTriggerRequest,
    EmergencyAlertOut,
    SOSTriggerRequest,
)
from app.services.notification_service import dispatch_to_trusted_contacts

router = APIRouter(prefix="/sos", tags=["Emergency SOS"])


def _create_and_dispatch_sos(
    db: Session,
    user: User,
    latitude: float | None,
    longitude: float | None,
    location_accuracy_m: float | None,
    emergency_type: str,
    trigger_source: str,
    notes: str | None,
    client_event_id: str | None = None,
    triggered_at: datetime | None = None,
) -> EmergencyAlert:
    if client_event_id:
        existing = (
            db.query(EmergencyAlert)
            .options(joinedload(EmergencyAlert.dispatches))
            .filter(EmergencyAlert.client_event_id == client_event_id)
            .first()
        )
        if existing:
            return existing

    now = datetime.now(timezone.utc)
    alert = EmergencyAlert(
        user_id=user.id,
        client_event_id=client_event_id,
        latitude=latitude,
        longitude=longitude,
        location_accuracy_m=location_accuracy_m,
        emergency_type=emergency_type,
        trigger_source=trigger_source,
        status="Pending",
        notes=notes,
        triggered_at=triggered_at or now,
        synced_at=now if trigger_source == "offline_sync" else None,
    )
    db.add(alert)
    db.flush()

    contacts = (
        db.query(TrustedContact)
        .filter(TrustedContact.user_id == user.id)
        .order_by(TrustedContact.id.asc())
        .all()
    )
    alert.status = dispatch_to_trusted_contacts(
        db,
        alert,
        contacts,
        user_name=user.full_name,
        user_email=user.email,
        user_phone=user.phone,
    )
    db.commit()

    return (
        db.query(EmergencyAlert)
        .options(joinedload(EmergencyAlert.dispatches))
        .filter(EmergencyAlert.id == alert.id)
        .first()
    )


@router.post("/trigger", response_model=EmergencyAlertOut, status_code=status.HTTP_201_CREATED)
def trigger_sos(
    payload: SOSTriggerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alert = _create_and_dispatch_sos(
        db=db,
        user=current_user,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_accuracy_m=payload.location_accuracy_m,
        emergency_type=payload.emergency_type,
        trigger_source=payload.trigger_source,
        notes=payload.notes,
        client_event_id=payload.client_event_id,
        triggered_at=payload.triggered_at,
    )
    return EmergencyAlertOut.model_validate(alert)


@router.post("/{alert_id}/cancel", response_model=EmergencyAlertOut)
def cancel_sos(
    alert_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alert = (
        db.query(EmergencyAlert)
        .options(joinedload(EmergencyAlert.dispatches))
        .filter(EmergencyAlert.id == alert_id, EmergencyAlert.user_id == current_user.id)
        .first()
    )
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="SOS alert not found.")
    alert.status = "Cancelled"
    db.commit()
    db.refresh(alert)
    return EmergencyAlertOut.model_validate(alert)


@router.get("/history", response_model=list[EmergencyAlertOut])
def get_sos_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alerts = (
        db.query(EmergencyAlert)
        .options(joinedload(EmergencyAlert.dispatches))
        .filter(EmergencyAlert.user_id == current_user.id)
        .order_by(EmergencyAlert.triggered_at.desc())
        .all()
    )
    return [EmergencyAlertOut.model_validate(a) for a in alerts]


@router.post("/esp32-trigger", response_model=EmergencyAlertOut, status_code=status.HTTP_201_CREATED)
def esp32_trigger_sos(
    payload: ESP32SOSTriggerRequest,
    x_device_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    if not x_device_key:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing X-Device-Key header.")

    device = (
        db.query(IoTDevice)
        .filter(
            IoTDevice.device_uid == payload.device_uid,
            IoTDevice.api_key_hash == hash_token(x_device_key),
        )
        .first()
    )
    if not device:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid device credentials.")

    owner = db.query(User).filter(User.id == device.user_id).first()
    if not owner:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device owner not found.")

    device.is_connected = True
    device.last_seen_at = datetime.now(timezone.utc)

    alert = _create_and_dispatch_sos(
        db=db,
        user=owner,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_accuracy_m=None,
        emergency_type=payload.emergency_type,
        trigger_source="esp32",
        notes=payload.notes or f"Triggered by wearable {device.device_uid}",
    )
    return EmergencyAlertOut.model_validate(alert)
