"""Pydantic v2 request and response schemas for AEGIS AI."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, EmailStr, Field, field_validator


# --- Auth & Profile (Module 1) ---

class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(..., min_length=7, max_length=32)
    password: str = Field(..., min_length=8, max_length=72)
    confirm_password: str = Field(..., min_length=8, max_length=72)

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, v: str, info):
        if "password" in info.data and v != info.data["password"]:
            raise ValueError("Passwords do not match.")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    phone: str
    role: str
    location_sharing_enabled: bool
    location_precision: str
    last_known_lat: float | None = None
    last_known_lng: float | None = None
    last_location_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, min_length=7, max_length=32)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ForgotPasswordResponse(BaseModel):
    message: str
    prototype_reset_token: str | None = None


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=72)
    confirm_password: str = Field(..., min_length=8, max_length=72)

    @field_validator("confirm_password")
    @classmethod
    def reset_passwords_match(cls, v: str, info):
        if "new_password" in info.data and v != info.data["new_password"]:
            raise ValueError("Passwords do not match.")
        return v


# --- Safe Circle (Module 4) ---

class TrustedContactCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=7, max_length=32)
    email: EmailStr | None = None
    relationship_label: str = Field(..., min_length=2, max_length=64)


class TrustedContactUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, min_length=7, max_length=32)
    email: EmailStr | None = None
    relationship_label: str | None = Field(default=None, min_length=2, max_length=64)


class TrustedContactVerifyRequest(BaseModel):
    verification_code: str = Field(..., min_length=4, max_length=16)


class TrustedContactOut(BaseModel):
    id: int
    name: str
    phone: str
    email: str | None = None
    relationship_label: str
    is_verified: bool
    verification_code_hint: str | None = None
    verified_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class LocationShareUpdate(BaseModel):
    location_sharing_enabled: bool
    location_precision: Literal["exact", "approximate"] = "exact"
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class LocationShareOut(BaseModel):
    location_sharing_enabled: bool
    location_precision: str
    latitude: float | None = None
    longitude: float | None = None
    last_location_at: datetime | None = None


# --- AI Safe Route Prediction (Module 2) ---

class RoutePredictRequest(BaseModel):
    start_label: str = Field(..., min_length=2, max_length=200)
    end_label: str = Field(..., min_length=2, max_length=200)
    start_lat: float = Field(..., ge=-90, le=90)
    start_lng: float = Field(..., ge=-180, le=180)
    end_lat: float = Field(..., ge=-90, le=90)
    end_lng: float = Field(..., ge=-180, le=180)
    travel_hour: int = Field(default=20, ge=0, le=23)


class RouteExplanationItem(BaseModel):
    feature: str
    label: str
    value: float
    model_importance: float
    impact_direction: str
    estimated_points: float
    data_source: str


class RouteHazardWarning(BaseModel):
    report_id: int
    category: str
    description: str
    latitude: float
    longitude: float
    verification_status: str
    distance_m: float


class RouteOptionOut(BaseModel):
    route_id: str
    name: str
    is_recommended_safer: bool
    distance_km: float
    estimated_duration_min: float
    coordinates: list[list[float]]  # [[lat, lng], ...]
    risk_score: float
    risk_level: str
    model_type: str
    explanations: list[RouteExplanationItem]
    hazard_warnings: list[RouteHazardWarning]
    missing_data: list[str]
    limitations: list[str]
    data_provenance: dict[str, Any]


class RoutePredictResponse(BaseModel):
    start_label: str
    end_label: str
    travel_hour: int
    routing_source: str
    model_disclaimer: str
    routes: list[RouteOptionOut]


# --- Emergency SOS (Module 3 & Module 7 Offline Sync) ---

class SOSTriggerRequest(BaseModel):
    client_event_id: str | None = Field(default=None, max_length=100)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    location_accuracy_m: float | None = Field(default=None, ge=0)
    emergency_type: str = Field(default="SOS Distress", min_length=2, max_length=64)
    trigger_source: Literal["web_button", "voice", "esp32", "offline_sync"] = "web_button"
    notes: str | None = Field(default=None, max_length=500)
    triggered_at: datetime | None = None


class AlertDispatchOut(BaseModel):
    id: int
    contact_id: int | None = None
    contact_name: str
    contact_phone: str
    channel: str
    status: str
    error_reason: str | None = None
    updated_at: datetime

    model_config = {"from_attributes": True}


class EmergencyAlertOut(BaseModel):
    id: int
    user_id: int
    client_event_id: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_accuracy_m: float | None = None
    emergency_type: str
    trigger_source: str
    status: str
    notes: str | None = None
    triggered_at: datetime
    synced_at: datetime | None = None
    dispatches: list[AlertDispatchOut] = []

    model_config = {"from_attributes": True}


class ESP32SOSTriggerRequest(BaseModel):
    device_uid: str = Field(..., min_length=3, max_length=64)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    emergency_type: str = Field(default="Wearable Hardware SOS", max_length=64)
    notes: str | None = Field(default=None, max_length=500)


# --- IoT Monitoring (Module 5) ---

class IoTDeviceRegisterRequest(BaseModel):
    device_uid: str = Field(..., min_length=3, max_length=64)
    device_name: str = Field(..., min_length=2, max_length=120)


class IoTDeviceOut(BaseModel):
    id: int
    device_uid: str
    device_name: str
    is_connected: bool
    battery_percent: float | None = None
    last_seen_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class IoTDeviceCreatedOut(IoTDeviceOut):
    device_api_key: str


class IoTTelemetryIn(BaseModel):
    device_uid: str = Field(..., min_length=3, max_length=64)
    accel_x: float | None = None
    accel_y: float | None = None
    accel_z: float | None = None
    ldr_lux: float | None = Field(default=None, ge=0)
    battery_percent: float | None = Field(default=None, ge=0, le=100)
    sos_button_pressed: bool = False
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    is_demo_sample: bool = False


class IoTTelemetryOut(BaseModel):
    id: int
    device_id: int
    accel_x: float | None = None
    accel_y: float | None = None
    accel_z: float | None = None
    accel_magnitude: float | None = None
    ldr_lux: float | None = None
    sos_button_pressed: bool
    latitude: float | None = None
    longitude: float | None = None
    abnormal_movement_warning: bool
    is_demo_sample: bool
    recorded_at: datetime

    model_config = {"from_attributes": True}


# --- Civic Safety Dashboard (Module 6) ---

CIVIC_CATEGORIES = [
    "Poor street lighting",
    "Unsafe road",
    "Isolated location",
    "Harassment report",
    "Other safety concern",
]


class CivicReportOut(BaseModel):
    id: int
    category: str
    description: str
    latitude: float
    longitude: float
    image_url: str | None = None
    verification_status: str
    duplicate_of_id: int | None = None
    is_hidden: bool
    created_at: datetime
    # Reporter PII is intentionally excluded from public report schemas


class CivicHeatmapPointOut(BaseModel):
    latitude: float
    longitude: float
    intensity: float
    category: str


# --- Feedback (Module 8) ---

class FeedbackCreate(BaseModel):
    overall_rating: int = Field(..., ge=1, le=5)
    route_rating: int = Field(..., ge=1, le=5)
    sos_rating: int = Field(..., ge=1, le=5)
    wearable_rating: int = Field(..., ge=1, le=5)
    suggestions: str | None = Field(default=None, max_length=1500)


class FeedbackOut(BaseModel):
    id: int
    user_id: int
    overall_rating: int
    route_rating: int
    sos_rating: int
    wearable_rating: int
    suggestions: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Admin Dashboard (Module 9) ---

class AdminReportReviewRequest(BaseModel):
    verification_status: Literal["pending", "verified", "rejected", "duplicate"]
    duplicate_of_id: int | None = None
    is_hidden: bool = False
    reason: str | None = Field(default=None, max_length=300)


class AdminAuditLogOut(BaseModel):
    id: int
    admin_user_id: int | None = None
    action: str
    target_type: str
    target_id: int | None = None
    details: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AdminUserCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(..., min_length=7, max_length=32)
    password: str = Field(..., min_length=8, max_length=72)
    role: Literal["user", "admin"] = "user"


class AdminUserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, min_length=7, max_length=32)
    role: Literal["user", "admin"] | None = None
    password: str | None = Field(default=None, min_length=8, max_length=72)
