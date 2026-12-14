"""Module 4: Safe Circle (Trusted Contacts, Verification, Location Privacy) API."""

from __future__ import annotations

from datetime import datetime, timezone
import secrets
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.models import AlertDispatch, EmergencyAlert, TrustedContact, User
from app.schemas.schemas import (
    AlertDispatchOut,
    LocationShareOut,
    LocationShareUpdate,
    TrustedContactCreate,
    TrustedContactOut,
    TrustedContactUpdate,
    TrustedContactVerifyRequest,
)

router = APIRouter(prefix="/safe-circle", tags=["Safe Circle"])


def _to_contact_out(c: TrustedContact) -> TrustedContactOut:
    return TrustedContactOut(
        id=c.id,
        name=c.name,
        phone=c.phone,
        email=c.email,
        relationship_label=c.relationship_label,
        is_verified=c.is_verified,
        verification_code_hint=c.verification_code if not c.is_verified else None,
        verified_at=c.verified_at,
        created_at=c.created_at,
    )


@router.get("/contacts", response_model=list[TrustedContactOut])
def list_contacts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contacts = (
        db.query(TrustedContact)
        .filter(TrustedContact.user_id == current_user.id)
        .order_by(TrustedContact.created_at.desc())
        .all()
    )
    return [_to_contact_out(c) for c in contacts]


@router.post("/contacts", response_model=TrustedContactOut, status_code=status.HTTP_201_CREATED)
def add_contact(
    payload: TrustedContactCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    code = f"{secrets.randbelow(900000) + 100000}"
    contact = TrustedContact(
        user_id=current_user.id,
        name=payload.name.strip(),
        phone=payload.phone.strip(),
        email=payload.email.strip().lower() if payload.email else None,
        relationship_label=payload.relationship_label.strip(),
        is_verified=False,
        verification_code=code,
    )
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return _to_contact_out(contact)


@router.patch("/contacts/{contact_id}", response_model=TrustedContactOut)
def update_contact(
    contact_id: int,
    payload: TrustedContactUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contact = (
        db.query(TrustedContact)
        .filter(TrustedContact.id == contact_id, TrustedContact.user_id == current_user.id)
        .first()
    )
    if not contact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trusted contact not found.")

    if payload.name is not None:
        contact.name = payload.name.strip()
    if payload.phone is not None and payload.phone.strip() != contact.phone:
        contact.phone = payload.phone.strip()
        contact.is_verified = False
        contact.verified_at = None
        contact.verification_code = f"{secrets.randbelow(900000) + 100000}"
    if payload.email is not None:
        contact.email = payload.email.strip().lower() if payload.email else None
    if payload.relationship_label is not None:
        contact.relationship_label = payload.relationship_label.strip()

    db.commit()
    db.refresh(contact)
    return _to_contact_out(contact)


@router.delete("/contacts/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contact(
    contact_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contact = (
        db.query(TrustedContact)
        .filter(TrustedContact.id == contact_id, TrustedContact.user_id == current_user.id)
        .first()
    )
    if not contact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trusted contact not found.")
    db.delete(contact)
    db.commit()


@router.post("/contacts/{contact_id}/verify", response_model=TrustedContactOut)
def verify_contact(
    contact_id: int,
    payload: TrustedContactVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contact = (
        db.query(TrustedContact)
        .filter(TrustedContact.id == contact_id, TrustedContact.user_id == current_user.id)
        .first()
    )
    if not contact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trusted contact not found.")
    if contact.verification_code != payload.verification_code.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid verification code.")

    contact.is_verified = True
    contact.verified_at = datetime.now(timezone.utc)
    contact.verification_code = None
    db.commit()
    db.refresh(contact)
    return _to_contact_out(contact)


@router.get("/location-sharing", response_model=LocationShareOut)
def get_location_sharing(current_user: User = Depends(get_current_user)):
    lat = current_user.last_known_lat
    lng = current_user.last_known_lng
    if current_user.location_sharing_enabled and current_user.location_precision == "approximate":
        lat = round(lat, 2) if lat is not None else None
        lng = round(lng, 2) if lng is not None else None
    if not current_user.location_sharing_enabled:
        lat, lng = None, None
    return LocationShareOut(
        location_sharing_enabled=current_user.location_sharing_enabled,
        location_precision=current_user.location_precision,
        latitude=lat,
        longitude=lng,
        last_location_at=current_user.last_location_at if current_user.location_sharing_enabled else None,
    )


@router.put("/location-sharing", response_model=LocationShareOut)
def update_location_sharing(
    payload: LocationShareUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.location_sharing_enabled = payload.location_sharing_enabled
    current_user.location_precision = payload.location_precision
    if payload.location_sharing_enabled and payload.latitude is not None and payload.longitude is not None:
        lat = payload.latitude
        lng = payload.longitude
        if payload.location_precision == "approximate":
            lat = round(lat, 2)
            lng = round(lng, 2)
        current_user.last_known_lat = lat
        current_user.last_known_lng = lng
        current_user.last_location_at = datetime.now(timezone.utc)
    elif not payload.location_sharing_enabled:
        current_user.last_known_lat = None
        current_user.last_known_lng = None
        current_user.last_location_at = None

    db.commit()
    db.refresh(current_user)
    return LocationShareOut(
        location_sharing_enabled=current_user.location_sharing_enabled,
        location_precision=current_user.location_precision,
        latitude=current_user.last_known_lat,
        longitude=current_user.last_known_lng,
        last_location_at=current_user.last_location_at,
    )


@router.get("/notifications", response_model=list[AlertDispatchOut])
def get_notification_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dispatches = (
        db.query(AlertDispatch)
        .join(EmergencyAlert, AlertDispatch.alert_id == EmergencyAlert.id)
        .filter(EmergencyAlert.user_id == current_user.id)
        .order_by(AlertDispatch.updated_at.desc())
        .all()
    )
    return [AlertDispatchOut.model_validate(d) for d in dispatches]
