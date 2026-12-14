"""Emergency notification dispatch service.

Truthfulness rule: Never report an alert as 'Sent' unless an external delivery provider
actually accepts it. When no provider is configured or PHPMailer/SMTP fails, record 'Failed'
with a clear actionable error reason.
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import subprocess
import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.models import AlertDispatch, EmergencyAlert, TrustedContact


def _send_via_phpmailer(
    to_email: str,
    to_name: str,
    alert: EmergencyAlert,
    user_name: str,
    user_email: str,
    user_phone: str,
) -> tuple[str, str | None]:
    php_bin = (settings.PHP_BINARY or "php").strip()
    if not shutil.which(php_bin) and not Path(php_bin).exists():
        return (
            "Failed",
            f"PHP executable '{php_bin}' not found on PATH. Install PHP + Composer in mailer/ and set SMTP_APP_PASSWORD.",
        )

    script_path = Path(settings.PHPMAILER_SCRIPT)
    if not script_path.exists():
        return ("Failed", f"PHPMailer script not found at {script_path}.")

    vendor_autoload = script_path.parent / "vendor" / "autoload.php"
    if not vendor_autoload.exists():
        return (
            "Failed",
            "PHPMailer vendor/autoload.php missing. Run 'composer install' inside mailer/.",
        )

    if not (settings.SMTP_APP_PASSWORD or "").strip():
        return (
            "Failed",
            f"SMTP_APP_PASSWORD is not configured in backend/.env for {settings.SMTP_FROM_EMAIL}.",
        )

    payload = {
        "from_email": settings.SMTP_FROM_EMAIL,
        "from_name": "AEGIS AI Emergency Alert",
        "smtp_host": "smtp.gmail.com",
        "smtp_port": 587,
        "smtp_password": settings.SMTP_APP_PASSWORD,
        "to_email": to_email,
        "to_name": to_name,
        "alert_id": alert.id,
        "user_name": user_name,
        "user_email": user_email,
        "user_phone": user_phone,
        "emergency_type": alert.emergency_type,
        "trigger_source": alert.trigger_source,
        "triggered_at": alert.triggered_at.isoformat() if alert.triggered_at else None,
        "notes": alert.notes or "None",
        "latitude": alert.latitude,
        "longitude": alert.longitude,
        "location_accuracy_m": alert.location_accuracy_m,
    }

    try:
        proc = subprocess.run(
            [php_bin, str(script_path)],
            input=json.dumps(payload),
            text=True,
            capture_output=True,
            timeout=15,
            check=False,
        )
        stdout = (proc.stdout or "").strip()
        try:
            parsed = json.loads(stdout) if stdout else {}
        except Exception:
            parsed = {}

        if proc.returncode == 0 and parsed.get("status") == "Sent":
            return ("Sent", f"PHPMailer sent from {settings.SMTP_FROM_EMAIL} to {to_email}")
        err_msg = parsed.get("error") or proc.stderr.strip() or stdout or f"PHPMailer exited with code {proc.returncode}"
        return ("Failed", err_msg)
    except Exception as exc:
        return ("Failed", f"PHPMailer execution error: {exc}")


def dispatch_to_trusted_contacts(
    db: Session,
    alert: EmergencyAlert,
    contacts: list[TrustedContact],
    user_name: str,
    user_email: str = "",
    user_phone: str = "",
) -> str:
    """Attempt notification dispatch to trusted contacts (plus default SOS email in PHPMailer mode)."""
    provider = (settings.NOTIFICATION_PROVIDER or "none").strip().lower()
    webhook_url = (settings.NOTIFICATION_WEBHOOK_URL or "").strip()

    if not contacts and not (provider == "phpmailer" and settings.SOS_DEFAULT_EMAIL):
        return "Failed"

    sent_count = 0
    pending_count = 0

    # Build target list: Safe Circle contacts, plus fallback SOS_DEFAULT_EMAIL if no contacts exist
    targets: list[tuple[TrustedContact | None, str, str, str]] = []
    seen_emails: set[str] = set()

    for c in contacts:
        target_email = (c.email or settings.SOS_DEFAULT_EMAIL or "").strip()
        if target_email:
            seen_emails.add(target_email.lower())
        targets.append((c, c.name, c.phone, target_email))

    default_sos = (settings.SOS_DEFAULT_EMAIL or "").strip()
    if provider == "phpmailer" and default_sos and default_sos.lower() not in seen_emails:
        targets.append((None, "Primary SOS Email Recipient", "Email Only", default_sos))

    for contact, c_name, c_phone, target_email in targets:
        status_val = "Failed"
        error_reason: str | None = None
        channel = "unconfigured_gateway"

        if provider == "phpmailer":
            channel = "phpmailer_gmail_smtp"
            if not target_email:
                status_val = "Failed"
                error_reason = "No recipient email configured for this contact."
            else:
                status_val, error_reason = _send_via_phpmailer(
                    to_email=target_email,
                    to_name=c_name,
                    alert=alert,
                    user_name=user_name,
                    user_email=user_email,
                    user_phone=user_phone,
                )
                if status_val == "Sent":
                    sent_count += 1
        elif provider == "webhook" and webhook_url:
            channel = "webhook_gateway"
            payload = {
                "alert_id": alert.id,
                "user_name": user_name,
                "contact_name": c_name,
                "contact_phone": c_phone,
                "emergency_type": alert.emergency_type,
                "latitude": alert.latitude,
                "longitude": alert.longitude,
                "triggered_at": alert.triggered_at.isoformat() if alert.triggered_at else None,
            }
            try:
                resp = httpx.post(webhook_url, json=payload, timeout=5.0)
                if 200 <= resp.status_code < 300:
                    status_val = "Sent"
                    sent_count += 1
                else:
                    status_val = "Failed"
                    error_reason = f"Gateway returned HTTP {resp.status_code}."
            except Exception as exc:
                status_val = "Failed"
                error_reason = f"Gateway request error: {exc}"
        elif provider == "gsm_queue":
            channel = "esp32_gsm_sms"
            status_val = "Pending"
            error_reason = "Queued for connected ESP32 GSM/SMS hardware bridge."
            pending_count += 1
        else:
            status_val = "Failed"
            error_reason = (
                "No external SMS or email notification provider is configured on the server. "
                "SOS event is recorded, but remote delivery was not sent."
            )

        dispatch = AlertDispatch(
            alert_id=alert.id,
            contact_id=contact.id if contact else None,
            contact_name=f"{c_name} ({target_email})" if provider == "phpmailer" and target_email else c_name,
            contact_phone=c_phone,
            channel=channel,
            status=status_val,
            error_reason=error_reason,
            updated_at=datetime.now(timezone.utc),
        )
        db.add(dispatch)

    if sent_count > 0:
        return "Sent"
    if pending_count > 0:
        return "Pending"
    return "Failed"
