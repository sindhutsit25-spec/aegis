"""Module 9: Admin Dashboard, Report Moderation, Charts Data, and Audit Logs API."""

from __future__ import annotations

from datetime import datetime, time, timezone
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.core.security import hash_password, require_admin
from app.db.session import get_db
from app.models.models import (
    AdminAuditLog,
    CivicReport,
    EmergencyAlert,
    Feedback,
    IoTDevice,
    PasswordResetToken,
    User,
)
from app.schemas.schemas import (
    AdminAuditLogOut,
    AdminReportReviewRequest,
    AdminUserCreate,
    AdminUserUpdate,
    CivicReportOut,
    FeedbackOut,
    IoTDeviceOut,
    UserOut,
)

router = APIRouter(prefix="/admin", tags=["Admin Dashboard"])


def _log_admin_action(
    db: Session,
    admin_user_id: int,
    action: str,
    target_type: str,
    target_id: int | None,
    details: str | None = None,
) -> None:
    db.add(
        AdminAuditLog(
            admin_user_id=admin_user_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details=details,
        )
    )


@router.get("/overview")
def admin_overview(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_alerts = db.query(func.count(EmergencyAlert.id)).scalar() or 0
    total_reports = db.query(func.count(CivicReport.id)).scalar() or 0
    pending_reports = (
        db.query(func.count(CivicReport.id))
        .filter(CivicReport.verification_status == "pending")
        .scalar()
        or 0
    )
    connected_devices = (
        db.query(func.count(IoTDevice.id))
        .filter(IoTDevice.is_connected == True)  # noqa: E712
        .scalar()
        or 0
    )
    total_devices = db.query(func.count(IoTDevice.id)).scalar() or 0
    total_feedback = db.query(func.count(Feedback.id)).scalar() or 0
    avg_overall = db.query(func.avg(Feedback.overall_rating)).scalar()

    category_rows = (
        db.query(CivicReport.category, func.count(CivicReport.id))
        .group_by(CivicReport.category)
        .all()
    )
    alert_status_rows = (
        db.query(EmergencyAlert.status, func.count(EmergencyAlert.id))
        .group_by(EmergencyAlert.status)
        .all()
    )

    return {
        "kpis": {
            "total_users": int(total_users),
            "total_emergencies": int(total_alerts),
            "total_reports": int(total_reports),
            "pending_reports": int(pending_reports),
            "connected_iot_devices": int(connected_devices),
            "total_iot_devices": int(total_devices),
            "total_feedback": int(total_feedback),
            "average_overall_rating": round(float(avg_overall), 2) if avg_overall else None,
        },
        "reports_by_category": [{"category": cat, "count": int(cnt)} for cat, cnt in category_rows],
        "emergencies_by_status": [{"status": st, "count": int(cnt)} for st, cnt in alert_status_rows],
    }


@router.get("/emergencies")
def admin_emergencies(
    status_filter: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(EmergencyAlert).options(
        joinedload(EmergencyAlert.user),
        joinedload(EmergencyAlert.dispatches),
    )
    if status_filter:
        q = q.filter(EmergencyAlert.status == status_filter)
    if date_from:
        dt = datetime.fromisoformat(date_from).replace(tzinfo=timezone.utc)
        q = q.filter(EmergencyAlert.triggered_at >= dt)
    if date_to:
        dt_end = datetime.combine(datetime.fromisoformat(date_to).date(), time.max, tzinfo=timezone.utc)
        q = q.filter(EmergencyAlert.triggered_at <= dt_end)

    alerts = q.order_by(EmergencyAlert.triggered_at.desc()).limit(200).all()
    return [
        {
            "id": a.id,
            "user_id": a.user_id,
            "user_name": a.user.full_name if a.user else "Unknown",
            "user_email": a.user.email if a.user else "",
            "latitude": a.latitude,
            "longitude": a.longitude,
            "emergency_type": a.emergency_type,
            "trigger_source": a.trigger_source,
            "status": a.status,
            "triggered_at": a.triggered_at,
            "dispatch_count": len(a.dispatches),
        }
        for a in alerts
    ]


@router.get("/reports", response_model=list[CivicReportOut])
def admin_list_reports(
    category: str | None = None,
    verification_status: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    q_text: str | None = None,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(CivicReport)
    if category:
        q = q.filter(CivicReport.category == category)
    if verification_status:
        q = q.filter(CivicReport.verification_status == verification_status)
    if date_from:
        dt = datetime.fromisoformat(date_from).replace(tzinfo=timezone.utc)
        q = q.filter(CivicReport.created_at >= dt)
    if date_to:
        dt_end = datetime.combine(datetime.fromisoformat(date_to).date(), time.max, tzinfo=timezone.utc)
        q = q.filter(CivicReport.created_at <= dt_end)
    if q_text:
        like_term = f"%{q_text.strip()}%"
        q = q.filter(CivicReport.description.ilike(like_term))

    rows = q.order_by(CivicReport.created_at.desc()).limit(250).all()
    return [
        CivicReportOut(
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
        for r in rows
    ]


@router.patch("/reports/{report_id}/review", response_model=CivicReportOut)
def admin_review_report(
    report_id: int,
    payload: AdminReportReviewRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    report = db.query(CivicReport).filter(CivicReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")

    if payload.duplicate_of_id is not None and payload.duplicate_of_id == report_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Report cannot duplicate itself.")

    report.verification_status = payload.verification_status
    report.duplicate_of_id = payload.duplicate_of_id
    report.is_hidden = payload.is_hidden

    _log_admin_action(
        db=db,
        admin_user_id=admin_user.id,
        action=f"review_report_{payload.verification_status}",
        target_type="civic_report",
        target_id=report.id,
        details=f"hidden={payload.is_hidden}; duplicate_of={payload.duplicate_of_id}; note={payload.reason or ''}",
    )
    db.commit()
    db.refresh(report)

    return CivicReportOut(
        id=report.id,
        category=report.category,
        description=report.description,
        latitude=report.latitude,
        longitude=report.longitude,
        image_url=f"/uploads/civic_reports/{Path(report.image_path).name}" if report.image_path else None,
        verification_status=report.verification_status,
        duplicate_of_id=report.duplicate_of_id,
        is_hidden=report.is_hidden,
        created_at=report.created_at,
    )


@router.get("/iot-devices", response_model=list[IoTDeviceOut])
def admin_list_iot_devices(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    devices = db.query(IoTDevice).order_by(IoTDevice.created_at.desc()).all()
    return [IoTDeviceOut.model_validate(d) for d in devices]


@router.get("/feedback", response_model=list[FeedbackOut])
def admin_list_feedback(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(Feedback).order_by(Feedback.created_at.desc()).all()
    return [FeedbackOut.model_validate(r) for r in rows]


@router.get("/audit-logs", response_model=list[AdminAuditLogOut])
def admin_list_audit_logs(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    logs = db.query(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(200).all()
    return [AdminAuditLogOut.model_validate(log) for log in logs]


@router.get("/users", response_model=list[UserOut])
def admin_list_users(
    role: str | None = None,
    q_text: str | None = None,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(User)
    if role:
        q = q.filter(User.role == role)
    if q_text:
        like_term = f"%{q_text.strip()}%"
        q = q.filter(
            or_(
                User.full_name.ilike(like_term),
                User.email.ilike(like_term),
                User.phone.ilike(like_term),
            )
        )
    users = q.order_by(User.created_at.desc()).limit(300).all()
    return [UserOut.model_validate(u) for u in users]


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def admin_create_user(
    payload: AdminUserCreate,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    normalized_email = payload.email.strip().lower()
    if db.query(User).filter(User.email == normalized_email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        phone=payload.phone.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.flush()
    _log_admin_action(
        db=db,
        admin_user_id=admin_user.id,
        action="create_user",
        target_type="user",
        target_id=user.id,
        details=f"email={user.email}; role={user.role}",
    )
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.patch("/users/{user_id}", response_model=UserOut)
def admin_update_user(
    user_id: int,
    payload: AdminUserUpdate,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if user.id == admin_user.id and payload.role == "user":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot demote your own active administrator account.",
        )

    changes = []
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
        changes.append("full_name")
    if payload.phone is not None:
        user.phone = payload.phone.strip()
        changes.append("phone")
    if payload.role is not None:
        user.role = payload.role
        changes.append(f"role={payload.role}")
    if payload.password is not None:
        user.password_hash = hash_password(payload.password)
        changes.append("password_reset")

    _log_admin_action(
        db=db,
        admin_user_id=admin_user.id,
        action="update_user",
        target_type="user",
        target_id=user.id,
        details=", ".join(changes) or "no_changes",
    )
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_user(
    user_id: int,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if user.id == admin_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete your own active administrator account.",
        )

    deleted_email = user.email
    db.query(PasswordResetToken).filter(PasswordResetToken.user_id == user.id).delete()
    db.delete(user)
    _log_admin_action(
        db=db,
        admin_user_id=admin_user.id,
        action="delete_user",
        target_type="user",
        target_id=user_id,
        details=f"email={deleted_email}",
    )
    db.commit()
