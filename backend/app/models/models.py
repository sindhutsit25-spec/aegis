"""PostgreSQL-compatible SQLAlchemy ORM models for all 9 AEGIS AI modules."""

from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.db.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    phone = Column(String(32), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="user")  # user | admin
    location_sharing_enabled = Column(Boolean, nullable=False, default=False)
    location_precision = Column(String(20), nullable=False, default="exact")  # exact | approximate
    last_known_lat = Column(Float, nullable=True)
    last_known_lng = Column(Float, nullable=True)
    last_location_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    trusted_contacts = relationship("TrustedContact", back_populates="user", cascade="all, delete-orphan")
    emergency_alerts = relationship("EmergencyAlert", back_populates="user", cascade="all, delete-orphan")
    iot_devices = relationship("IoTDevice", back_populates="user", cascade="all, delete-orphan")
    civic_reports = relationship("CivicReport", back_populates="reporter", cascade="all, delete-orphan")
    feedback_entries = relationship("Feedback", back_populates="user", cascade="all, delete-orphan")


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class TrustedContact(Base):
    __tablename__ = "trusted_contacts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    phone = Column(String(32), nullable=False)
    email = Column(String(255), nullable=True)
    relationship_label = Column(String(64), nullable=False)
    is_verified = Column(Boolean, nullable=False, default=False)
    verification_code = Column(String(16), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    user = relationship("User", back_populates="trusted_contacts")


class EmergencyAlert(Base):
    __tablename__ = "emergency_alerts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    client_event_id = Column(String(100), unique=True, nullable=True, index=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_accuracy_m = Column(Float, nullable=True)
    emergency_type = Column(String(64), nullable=False, default="SOS Distress")
    trigger_source = Column(String(32), nullable=False, default="web_button")  # web_button | voice | esp32 | offline_sync
    status = Column(String(24), nullable=False, default="Pending")  # Pending | Sent | Failed | Cancelled
    notes = Column(Text, nullable=True)
    triggered_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    synced_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="emergency_alerts")
    dispatches = relationship("AlertDispatch", back_populates="alert", cascade="all, delete-orphan")


class AlertDispatch(Base):
    __tablename__ = "alert_dispatches"

    id = Column(Integer, primary_key=True, index=True)
    alert_id = Column(Integer, ForeignKey("emergency_alerts.id", ondelete="CASCADE"), nullable=False, index=True)
    contact_id = Column(Integer, ForeignKey("trusted_contacts.id", ondelete="SET NULL"), nullable=True)
    contact_name = Column(String(120), nullable=False)
    contact_phone = Column(String(32), nullable=False)
    channel = Column(String(32), nullable=False, default="sms_or_webhook")
    status = Column(String(24), nullable=False, default="Pending")  # Pending | Sent | Failed
    error_reason = Column(Text, nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    alert = relationship("EmergencyAlert", back_populates="dispatches")


class IoTDevice(Base):
    __tablename__ = "iot_devices"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    device_uid = Column(String(64), unique=True, nullable=False, index=True)
    device_name = Column(String(120), nullable=False)
    api_key_hash = Column(String(128), nullable=False)
    is_connected = Column(Boolean, nullable=False, default=False)
    battery_percent = Column(Float, nullable=True)
    last_seen_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    user = relationship("User", back_populates="iot_devices")
    telemetry = relationship("IoTTelemetry", back_populates="device", cascade="all, delete-orphan")


class IoTTelemetry(Base):
    __tablename__ = "iot_telemetry"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(Integer, ForeignKey("iot_devices.id", ondelete="CASCADE"), nullable=False, index=True)
    accel_x = Column(Float, nullable=True)
    accel_y = Column(Float, nullable=True)
    accel_z = Column(Float, nullable=True)
    accel_magnitude = Column(Float, nullable=True)
    ldr_lux = Column(Float, nullable=True)
    sos_button_pressed = Column(Boolean, nullable=False, default=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    abnormal_movement_warning = Column(Boolean, nullable=False, default=False)
    is_demo_sample = Column(Boolean, nullable=False, default=False)
    recorded_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    device = relationship("IoTDevice", back_populates="telemetry")


class CivicReport(Base):
    __tablename__ = "civic_reports"

    id = Column(Integer, primary_key=True, index=True)
    reporter_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(64), nullable=False)
    description = Column(Text, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    image_path = Column(String(500), nullable=True)
    verification_status = Column(String(24), nullable=False, default="pending")  # pending | verified | rejected | duplicate
    duplicate_of_id = Column(Integer, ForeignKey("civic_reports.id", ondelete="SET NULL"), nullable=True)
    is_hidden = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    reporter = relationship("User", back_populates="civic_reports")


class Feedback(Base):
    __tablename__ = "feedback"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    overall_rating = Column(Integer, nullable=False)
    route_rating = Column(Integer, nullable=False)
    sos_rating = Column(Integer, nullable=False)
    wearable_rating = Column(Integer, nullable=False)
    suggestions = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    user = relationship("User", back_populates="feedback_entries")


class AdminAuditLog(Base):
    __tablename__ = "admin_audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    admin_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action = Column(String(64), nullable=False)
    target_type = Column(String(64), nullable=False)
    target_id = Column(Integer, nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
