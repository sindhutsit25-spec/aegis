"""End-to-end API & AI integration tests covering all 9 AEGIS AI modules."""

from __future__ import annotations

import os
from pathlib import Path
import sys
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["ALLOW_DEMO_ADMIN_SEED"] = "false"

import app.main as app_main  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.session import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.models import User  # noqa: E402


@pytest.fixture()
def client(tmp_path, monkeypatch):
    test_db_path = tmp_path / "test_aegis.db"
    upload_dir = tmp_path / "uploads" / "civic_reports"
    upload_dir.mkdir(parents=True, exist_ok=True)
    settings.UPLOAD_DIR = str(upload_dir)
    settings.NOTIFICATION_PROVIDER = "none"
    settings.NOTIFICATION_WEBHOOK_URL = ""

    engine = create_engine(
        f"sqlite:///{test_db_path}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    monkeypatch.setattr(app_main, "engine", engine)
    monkeypatch.setattr(app_main, "SessionLocal", TestingSessionLocal)

    # Seed an admin user for RBAC & Admin Dashboard tests
    db = TestingSessionLocal()
    db.add(
        User(
            full_name="Test Admin",
            email="admin@example.com",
            phone="+910000000001",
            password_hash=hash_password("AdminPass123!"),
            role="admin",
        )
    )
    db.commit()
    db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()


def _register_and_login(client: TestClient, email: str, name: str = "Ananya Test") -> tuple[str, dict]:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": name,
            "email": email,
            "phone": "+919876543210",
            "password": "StrongPassword123",
            "confirm_password": "StrongPassword123",
        },
    )
    assert reg.status_code == 201, reg.text
    data = reg.json()
    return data["access_token"], data["user"]


def test_auth_lifecycle_validation_and_rbac(client: TestClient):
    # Mismatched passwords rejected
    bad = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Bad User",
            "email": "bad@example.com",
            "phone": "9876543210",
            "password": "Password123",
            "confirm_password": "DifferentPassword",
        },
    )
    assert bad.status_code == 422

    token, user = _register_and_login(client, "ananya@example.com")
    assert user["role"] == "user"
    assert "password_hash" not in user

    # Duplicate email rejected
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Ananya Dup",
            "email": "ananya@example.com",
            "phone": "9876543210",
            "password": "StrongPassword123",
            "confirm_password": "StrongPassword123",
        },
    )
    assert dup.status_code == 409

    # Normal user blocked from admin route
    adm_blocked = client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {token}"})
    assert adm_blocked.status_code == 403

    # Forgot & reset password flow
    fp = client.post("/api/v1/auth/forgot-password", json={"email": "ananya@example.com"})
    assert fp.status_code == 200
    reset_tok = fp.json()["prototype_reset_token"]
    assert reset_tok

    rp = client.post(
        "/api/v1/auth/reset-password",
        json={
            "token": reset_tok,
            "new_password": "NewStrongPassword456",
            "confirm_password": "NewStrongPassword456",
        },
    )
    assert rp.status_code == 200

    # Login with new password succeeds
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "ananya@example.com", "password": "NewStrongPassword456"},
    )
    assert login_res.status_code == 200


def test_safe_circle_sos_honest_status_and_offline_deduplication(client: TestClient, monkeypatch):
    token, _ = _register_and_login(client, "sosuser@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # Add trusted contact with email & verify
    c_res = client.post(
        "/api/v1/safe-circle/contacts",
        headers=headers,
        json={
            "name": "Priya",
            "phone": "+919988776655",
            "email": "anishsofficial10@gmail.com",
            "relationship_label": "Sister",
        },
    )
    assert c_res.status_code == 201
    contact = c_res.json()
    assert contact["email"] == "anishsofficial10@gmail.com"
    assert not contact["is_verified"]
    code = contact["verification_code_hint"]

    v_res = client.post(
        f"/api/v1/safe-circle/contacts/{contact['id']}/verify",
        headers=headers,
        json={"verification_code": code},
    )
    assert v_res.status_code == 200
    assert v_res.json()["is_verified"] is True

    # Location sharing approximate precision privacy check
    loc_res = client.put(
        "/api/v1/safe-circle/location-sharing",
        headers=headers,
        json={
            "location_sharing_enabled": True,
            "location_precision": "approximate",
            "latitude": 12.975612,
            "longitude": 77.606634,
        },
    )
    assert loc_res.status_code == 200
    assert loc_res.json()["latitude"] == 12.98
    assert loc_res.json()["longitude"] == 77.61

    # SOS with no notification provider -> honestly reports Failed
    sos_fail = client.post(
        "/api/v1/sos/trigger",
        headers=headers,
        json={
            "client_event_id": "offline-evt-001",
            "latitude": 12.9756,
            "longitude": 77.6066,
            "emergency_type": "SOS Distress",
            "trigger_source": "offline_sync",
        },
    )
    assert sos_fail.status_code == 201
    alert1 = sos_fail.json()
    assert alert1["status"] == "Failed"
    assert alert1["dispatches"][0]["status"] == "Failed"

    # Offline sync idempotency: same client_event_id does NOT create a second alert
    sos_dup = client.post(
        "/api/v1/sos/trigger",
        headers=headers,
        json={
            "client_event_id": "offline-evt-001",
            "latitude": 12.9756,
            "longitude": 77.6066,
            "emergency_type": "SOS Distress",
            "trigger_source": "offline_sync",
        },
    )
    assert sos_dup.status_code == 201
    assert sos_dup.json()["id"] == alert1["id"]

    # When a webhook provider IS connected and returns 200, status becomes Sent
    class MockResp:
        status_code = 200

    monkeypatch.setattr("app.services.notification_service.httpx.post", lambda *a, **kw: MockResp())
    settings.NOTIFICATION_PROVIDER = "webhook"
    settings.NOTIFICATION_WEBHOOK_URL = "https://example.invalid/hook"

    sos_sent = client.post(
        "/api/v1/sos/trigger",
        headers=headers,
        json={"latitude": 12.9756, "longitude": 77.6066, "emergency_type": "SOS Distress"},
    )
    assert sos_sent.status_code == 201
    assert sos_sent.json()["status"] == "Sent"
    assert sos_sent.json()["dispatches"][0]["status"] == "Sent"

    # PHPMailer provider: fails honestly when PHP/App Password missing, and sends full payload when mocked OK
    settings.NOTIFICATION_PROVIDER = "phpmailer"
    settings.SMTP_APP_PASSWORD = ""
    php_missing = client.post(
        "/api/v1/sos/trigger",
        headers=headers,
        json={"latitude": 12.9756, "longitude": 77.6066, "emergency_type": "PHPMailer SOS Test"},
    )
    assert php_missing.status_code == 201
    assert php_missing.json()["status"] == "Failed"

    captured_payloads = []

    def fake_phpmailer(to_email, to_name, alert, user_name, user_email, user_phone):
        captured_payloads.append(
            {
                "from": settings.SMTP_FROM_EMAIL,
                "to": to_email,
                "lat": alert.latitude,
                "lng": alert.longitude,
                "user_name": user_name,
                "emergency_type": alert.emergency_type,
            }
        )
        return ("Sent", f"PHPMailer sent from {settings.SMTP_FROM_EMAIL} to {to_email}")

    monkeypatch.setattr("app.services.notification_service._send_via_phpmailer", fake_phpmailer)
    php_ok = client.post(
        "/api/v1/sos/trigger",
        headers=headers,
        json={"latitude": 12.9756, "longitude": 77.6066, "emergency_type": "PHPMailer SOS Test"},
    )
    assert php_ok.status_code == 201
    assert php_ok.json()["status"] == "Sent"
    assert captured_payloads[0]["from"] == "anish20061010@gmail.com"
    assert captured_payloads[0]["to"] == "anishsofficial10@gmail.com"
    assert captured_payloads[0]["lat"] == 12.9756


def test_civic_reporting_ai_route_prediction_and_admin_moderation(client: TestClient, monkeypatch):
    user_token, _ = _register_and_login(client, "civic@example.com")
    user_headers = {"Authorization": f"Bearer {user_token}"}

    # Submit civic report with PNG upload
    rep_res = client.post(
        "/api/v1/civic/reports",
        headers=user_headers,
        data={
            "category": "Poor street lighting",
            "description": "Streetlights non-functional near metro exit",
            "latitude": "12.9765",
            "longitude": "77.6200",
        },
        files={"image": ("light.png", b"\x89PNG\r\n\x1a\nfake-png-bytes", "image/png")},
    )
    assert rep_res.status_code == 201, rep_res.text
    report = rep_res.json()
    assert "reporter_user_id" not in report
    assert report["image_url"].startswith("/uploads/civic_reports/")

    # Public reports hide PII and heatmap returns intensity
    pub_list = client.get("/api/v1/civic/reports", headers=user_headers).json()
    assert len(pub_list) == 1
    assert "reporter_user_id" not in pub_list[0]

    heat = client.get("/api/v1/civic/heatmap", headers=user_headers).json()
    assert len(heat) == 1

    # Mock OSRM timeout/fallback so route test is deterministic and offline-safe
    def fail_osrm(*args, **kwargs):
        raise RuntimeError("offline test")

    monkeypatch.setattr("app.services.route_service.httpx.get", fail_osrm)
    route_res = client.post(
        "/api/v1/routes/predict",
        headers=user_headers,
        json={
            "start_label": "MG Road",
            "end_label": "Indiranagar",
            "start_lat": 12.9756,
            "start_lng": 77.6066,
            "end_lat": 12.9784,
            "end_lng": 77.6408,
            "travel_hour": 22,
        },
    )
    assert route_res.status_code == 200, route_res.text
    r_data = route_res.json()
    assert len(r_data["routes"]) >= 2
    for route in r_data["routes"]:
        assert 0.0 <= route["risk_score"] <= 100.0
        assert "RandomForest" in route["model_type"]
        assert route["data_provenance"]["training_data"] == "synthetic_prototype_baseline"
        assert len(route["explanations"]) > 0
        assert len(route["limitations"]) > 0

    # Admin login & report moderation + audit log
    adm_login = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminPass123!"},
    )
    assert adm_login.status_code == 200
    adm_headers = {"Authorization": f"Bearer {adm_login.json()['access_token']}"}

    mod = client.patch(
        f"/api/v1/admin/reports/{report['id']}/review",
        headers=adm_headers,
        json={"verification_status": "verified", "is_hidden": False, "reason": "Confirmed by admin"},
    )
    assert mod.status_code == 200
    assert mod.json()["verification_status"] == "verified"

    logs = client.get("/api/v1/admin/audit-logs", headers=adm_headers).json()
    assert len(logs) >= 1
    assert logs[0]["action"] == "review_report_verified"

    # Admin Registered Users CRUD
    u_create = client.post(
        "/api/v1/admin/users",
        headers=adm_headers,
        json={
            "full_name": "Created By Admin",
            "email": "managed@example.com",
            "phone": "+919800112233",
            "password": "UserPass123",
            "role": "user",
        },
    )
    assert u_create.status_code == 201, u_create.text
    created_u = u_create.json()
    assert created_u["email"] == "managed@example.com"

    u_list = client.get("/api/v1/admin/users?q_text=managed", headers=adm_headers)
    assert u_list.status_code == 200
    assert len(u_list.json()) == 1

    u_update = client.patch(
        f"/api/v1/admin/users/{created_u['id']}",
        headers=adm_headers,
        json={"full_name": "Updated User Name", "role": "admin"},
    )
    assert u_update.status_code == 200
    assert u_update.json()["full_name"] == "Updated User Name"
    assert u_update.json()["role"] == "admin"

    u_del = client.delete(f"/api/v1/admin/users/{created_u['id']}", headers=adm_headers)
    assert u_del.status_code == 204
    u_list_after = client.get("/api/v1/admin/users?q_text=managed", headers=adm_headers)
    assert len(u_list_after.json()) == 0


def test_iot_wearable_and_feedback_privacy(client: TestClient):
    tok1, _ = _register_and_login(client, "user1@example.com", "User One")
    tok2, _ = _register_and_login(client, "user2@example.com", "User Two")
    h1 = {"Authorization": f"Bearer {tok1}"}
    h2 = {"Authorization": f"Bearer {tok2}"}

    # Register ESP32 wearable
    dev = client.post(
        "/api/v1/iot/devices",
        headers=h1,
        json={"device_uid": "ESP32-TEST-01", "device_name": "Wearable One"},
    )
    assert dev.status_code == 201
    api_key = dev.json()["device_api_key"]

    # Reject unauthenticated non-demo telemetry
    unauth = client.post(
        "/api/v1/iot/telemetry",
        json={"device_uid": "ESP32-TEST-01", "accel_x": 0.1, "accel_y": 0.1, "accel_z": 9.8, "is_demo_sample": False},
    )
    assert unauth.status_code == 401

    # Accept authenticated hardware telemetry with abnormal movement spike
    hw = client.post(
        "/api/v1/iot/telemetry",
        headers={"X-Device-Key": api_key},
        json={
            "device_uid": "ESP32-TEST-01",
            "accel_x": 20.0,
            "accel_y": 15.0,
            "accel_z": 9.8,
            "ldr_lux": 18.0,
            "battery_percent": 76.0,
            "sos_button_pressed": False,
            "is_demo_sample": False,
        },
    )
    assert hw.status_code == 201
    assert hw.json()["abnormal_movement_warning"] is True
    assert hw.json()["is_demo_sample"] is False

    # Feedback privacy isolation
    fb = client.post(
        "/api/v1/feedback",
        headers=h1,
        json={"overall_rating": 5, "route_rating": 4, "sos_rating": 5, "wearable_rating": 4, "suggestions": "Private note"},
    )
    assert fb.status_code == 201

    mine1 = client.get("/api/v1/feedback/mine", headers=h1).json()
    mine2 = client.get("/api/v1/feedback/mine", headers=h2).json()
    assert len(mine1) == 1
    assert len(mine2) == 0
