"""Module 5: IoT Monitoring (ESP32, MPU6050, LDR, Physical SOS, GPS) API."""

from __future__ import annotations

from datetime import datetime, timezone
import math
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.api.sos import _create_and_dispatch_sos
from app.core.security import generate_secure_token, get_current_user, hash_token
from app.db.session import get_db
from app.models.models import IoTDevice, IoTTelemetry, User
from app.schemas.schemas import (
    IoTDeviceCreatedOut,
    IoTDeviceOut,
    IoTDeviceRegisterRequest,
    IoTTelemetryIn,
    IoTTelemetryOut,
)
from fastapi.security import HTTPAuthorizationCredentials
from app.core.security import bearer_scheme, decode_access_token

router = APIRouter(prefix="/iot", tags=["IoT Monitoring"])


@router.get("/devices", response_model=list[IoTDeviceOut])
def list_devices(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    devices = (
        db.query(IoTDevice)
        .filter(IoTDevice.user_id == current_user.id)
        .order_by(IoTDevice.created_at.desc())
        .all()
    )
    return [IoTDeviceOut.model_validate(d) for d in devices]


@router.post("/devices", response_model=IoTDeviceCreatedOut, status_code=status.HTTP_201_CREATED)
def register_device(
    payload: IoTDeviceRegisterRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    uid = payload.device_uid.strip()
    existing = db.query(IoTDevice).filter(IoTDevice.device_uid == uid).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A device with this UID is already registered.",
        )

    raw_key = generate_secure_token(24)
    device = IoTDevice(
        user_id=current_user.id,
        device_uid=uid,
        device_name=payload.device_name.strip(),
        api_key_hash=hash_token(raw_key),
        is_connected=False,
        battery_percent=None,
    )
    db.add(device)
    db.commit()
    db.refresh(device)

    return IoTDeviceCreatedOut(
        id=device.id,
        device_uid=device.device_uid,
        device_name=device.device_name,
        is_connected=device.is_connected,
        battery_percent=device.battery_percent,
        last_seen_at=device.last_seen_at,
        created_at=device.created_at,
        device_api_key=raw_key,
    )


@router.post("/devices/{device_id}/disconnect", response_model=IoTDeviceOut)
def disconnect_device(
    device_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = (
        db.query(IoTDevice)
        .filter(IoTDevice.id == device_id, IoTDevice.user_id == current_user.id)
        .first()
    )
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
    device.is_connected = False
    db.commit()
    db.refresh(device)
    return IoTDeviceOut.model_validate(device)


@router.post("/telemetry", response_model=IoTTelemetryOut, status_code=status.HTTP_201_CREATED)
def ingest_telemetry(
    payload: IoTTelemetryIn,
    x_device_key: str | None = Header(default=None),
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    device: IoTDevice | None = None

    if x_device_key:
        device = (
            db.query(IoTDevice)
            .filter(
                IoTDevice.device_uid == payload.device_uid.strip(),
                IoTDevice.api_key_hash == hash_token(x_device_key),
            )
            .first()
        )
        if not device:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid device key.")
    elif payload.is_demo_sample and credentials and credentials.credentials:
        token_data = decode_access_token(credentials.credentials)
        uid_int = int(token_data["sub"])
        device = (
            db.query(IoTDevice)
            .filter(
                IoTDevice.device_uid == payload.device_uid.strip(),
                IoTDevice.user_id == uid_int,
            )
            .first()
        )
        if not device:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found for user.")
    else:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Hardware X-Device-Key required (or authenticated demonstration mode with is_demo_sample=true).",
        )

    mag: float | None = None
    abnormal_warning = False
    if payload.accel_x is not None and payload.accel_y is not None and payload.accel_z is not None:
        mag = round(math.sqrt(payload.accel_x**2 + payload.accel_y**2 + payload.accel_z**2), 3)
        # Possible impact spike (>= 22 m/s^2) or sudden free-fall (<= 2.5 m/s^2)
        if mag >= 22.0 or mag <= 2.5:
            abnormal_warning = True

    now = datetime.now(timezone.utc)
    device.is_connected = True
    device.last_seen_at = now
    if payload.battery_percent is not None:
        device.battery_percent = payload.battery_percent

    row = IoTTelemetry(
        device_id=device.id,
        accel_x=payload.accel_x,
        accel_y=payload.accel_y,
        accel_z=payload.accel_z,
        accel_magnitude=mag,
        ldr_lux=payload.ldr_lux,
        sos_button_pressed=payload.sos_button_pressed,
        latitude=payload.latitude,
        longitude=payload.longitude,
        abnormal_movement_warning=abnormal_warning,
        is_demo_sample=payload.is_demo_sample,
        recorded_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    if payload.sos_button_pressed:
        owner = db.query(User).filter(User.id == device.user_id).first()
        if owner:
            _create_and_dispatch_sos(
                db=db,
                user=owner,
                latitude=payload.latitude,
                longitude=payload.longitude,
                location_accuracy_m=None,
                emergency_type="Wearable Physical SOS" + (" (Demo Sample)" if payload.is_demo_sample else ""),
                trigger_source="esp32",
                notes=f"Triggered from device {device.device_uid}",
            )

    return IoTTelemetryOut.model_validate(row)


@router.get("/telemetry/history", response_model=list[IoTTelemetryOut])
def get_telemetry_history(
    device_id: int | None = None,
    limit: int = 40,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(IoTTelemetry)
        .join(IoTDevice, IoTTelemetry.device_id == IoTDevice.id)
        .filter(IoTDevice.user_id == current_user.id)
    )
    if device_id is not None:
        q = q.filter(IoTTelemetry.device_id == device_id)
    rows = q.order_by(IoTTelemetry.recorded_at.desc()).limit(min(limit, 100)).all()
    return [IoTTelemetryOut.model_validate(r) for r in rows]
