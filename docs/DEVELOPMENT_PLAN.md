# AEGIS AI – Architecture & Development Plan

**Project:** AEGIS AI – AI-Powered Predictive Women's Safety and Smart Emergency Response System  
**Tagline:** *Predict. Protect. Improve.*

---

## 1. System Architecture

```text
+-------------------------------------------------------------------+
|                        FRONTEND (React.js)                        |
|  - Dark Navy / Teal / Cyan Theme + Emergency Red Controls         |
|  - OpenStreetMap (Leaflet) + Lucide Icons                         |
|  - IndexedDB Offline SOS Queue + Connectivity Sync Manager        |
+---------------------------------+---------------------------------+
                                  | HTTPS / REST JSON (JWT Bearer)
                                  v
+-------------------------------------------------------------------+
|                      BACKEND (Python FastAPI)                     |
|  - Auth & RBAC (bcrypt/Argon2 + JWT: user | admin)                |
|  - SOS & Notification Dispatcher (Pending / Sent / Failed)        |
|  - Safe Circle, Civic Reports, IoT Ingestion, Feedback, Audit Log |
+----------------+---------------------------------+----------------+
                 |                                 |
                 v                                 v
+--------------------------------+   +------------------------------+
|     DATABASE (PostgreSQL)      |   |   AI ENGINE (Scikit-learn)   |
|  - Users, Contacts, Alerts     |   |  - Random Forest Risk Model  |
|  - Civic Reports, Feedback     |   |  - 0-100 Score + Explanation |
|  - IoT Telemetry, Audit Logs   |   |  - Synthetic vs Verified Tag |
+--------------------------------+   +------------------------------+
                                                   ^
                                                   |
+-------------------------------------------------------------------+
|                   HARDWARE (Future ESP32 Integration)             |
|  - ESP32 + GPS + MPU6050 + LDR + Physical SOS Button              |
|  - Authenticated REST Telemetry & SOS Webhook + GSM/SMS Fallback  |
+-------------------------------------------------------------------+
```

---

## 2. Folder Structure

```text
women safety/
├── README.md
├── docs/
│   └── DEVELOPMENT_PLAN.md
├── frontend/
│   ├── public/
│   └── src/
│       ├── api/            # HTTP client & module API wrappers
│       ├── components/     # Navbar, Sidebar, StatusBadge, LoadingState, EmptyState, MapView
│       ├── context/        # AuthContext, NetworkContext, NotificationContext
│       ├── hooks/          # useGeolocation, useOnlineStatus, useVoiceSOS
│       ├── offline/        # IndexedDB store & automatic sync queue
│       ├── pages/          # 9 module pages + Welcome + Profile
│       ├── styles/         # CSS variables, dark navy/teal/cyan theme, responsive rules
│       └── utils/          # Validators, date/coord formatters, constants
├── backend/
│   ├── app/
│   │   ├── api/            # FastAPI routers per module
│   │   ├── core/           # Settings, password hashing, JWT, RBAC guards
│   │   ├── db/             # PostgreSQL connection & session management
│   │   ├── models/         # SQLAlchemy ORM models
│   │   ├── schemas/        # Pydantic request/response contracts
│   │   ├── services/       # Business logic & notification provider abstraction
│   │   └── main.py         # FastAPI entry point
│   ├── tests/              # Pytest unit and integration tests
│   └── requirements.txt
├── ai_engine/
│   ├── data/               # Clearly labeled synthetic demo datasets & metadata
│   ├── models/             # Serialized Random Forest artifacts
│   ├── src/                # Training, feature extraction, prediction, explanations
│   └── requirements.txt
└── hardware/
    ├── esp32_wearable/     # ESP32 C++/Arduino firmware sketch
    └── docs/               # Sensor pinout, JSON payload contract, GSM/SMS notes
```

---

## 3. Core PostgreSQL Data Model (Planned)

| Table | Purpose | Key Privacy / Integrity Rules |
|---|---|---|
| `users` | Accounts (`user`, `admin`), profile, location sharing toggle | Passwords hashed (bcrypt/Argon2); never return hashes |
| `trusted_contacts` | Safe Circle contacts (`name`, `phone`, `relationship`, `verified`) | Scoped strictly to `user_id` |
| `emergency_alerts` | SOS events (`user_id`, lat/lng, `emergency_type`, `status`, `client_event_id`) | Idempotency key `client_event_id` prevents offline sync duplicates |
| `alert_dispatches` | Per-contact delivery tracking (`Pending`, `Sent`, `Failed`, `error_reason`) | Never marks `Sent` without actual provider confirmation |
| `civic_reports` | Unsafe location reports, optional image path, verification/duplicate state | Public views strip reporter identity & PII |
| `iot_devices` | Registered ESP32 wearables, API key hash, connection/battery status | Device auth via scoped device token |
| `iot_telemetry` | MPU6050 motion, LDR light, GPS, physical SOS button events | Flags possible abnormal movement as a *warning* only |
| `feedback` | Multi-category 1–5 ratings and text suggestions | Access restricted to author and authorized admins |
| `admin_audit_logs` | Immutable record of admin actions (verify, hide, mark duplicate) | Tracks `admin_id`, action, target, timestamp |

---

## 4. UI/UX Design System

- **Palette:**
  - Deep Navy background: `#080E1A` / `#0F172A`
  - Elevated Surface / Cards: `#131E33` with subtle slate borders `#1E293B`
  - Primary Accent (Teal / Cyan): `#14B8A6` / `#06B6D4`
  - Emergency SOS Accent (Red): `#DC2626` / `#EF4444` (high-contrast, reserved for emergency triggers & critical alerts)
  - Status Colors: Success `#10B981`, Warning `#F59E0B`, Error `#EF4444`, Info `#38BDF8`
- **Icons:** `lucide-react` across navigation, cards, forms, and map legends.
- **Required Component States:** Every data view implements explicit **Loading**, **Success**, **Error**, and **Empty** states.
- **Responsive Layout:** Collapsible sidebar on desktop, bottom/drawer navigation on mobile.

---

## 5. Phased Implementation Plan

1. **Module 1 – Login & Registration:** Welcome page, registration/login, password visibility, validation, forgot-password flow, logout, user profile + emergency contacts, RBAC (`user` / `admin`), FastAPI JWT + bcrypt backend.
2. **Module 2 – AI Safe Route Prediction:** OpenStreetMap integration, route alternatives, Scikit-learn Random Forest risk model (0–100), transparent factor breakdown, synthetic vs. real-world data badges, hazard warnings, navigation start.
3. **Module 3 – Emergency SOS System:** Prominent SOS trigger with countdown & cancel, GPS capture, SOS database record, backend dispatch tracking (`Pending`/`Sent`/`Failed`), optional voice trigger, ESP32 SOS endpoint, emergency history.
4. **Module 4 – Safe Circle:** Trusted contact CRUD, verification workflow, location sharing privacy toggle, live shared location view (with permission), SOS integration, notification history.
5. **Module 5 – IoT Monitoring:** Device dashboard (connection, battery, SOS button, MPU6050, LDR), abnormal movement warning (non-diagnostic), connection notifications, ESP32 REST endpoints, clearly labeled demo mode, device history.
6. **Module 6 – Civic Safety Dashboard:** Unsafe location reporting (5 categories), optional image upload, map markers + safety heatmap, reporter privacy protection, admin review/verification/duplicate handling.
7. **Module 7 – Offline Emergency Mode:** IndexedDB offline SOS queue, online/offline detection, automatic sync with idempotency deduplication, delivery status honesty, GSM/SMS hardware backup prep.
8. **Module 8 – User Feedback & Rating:** 1–5 star ratings across 4 dimensions, suggestions, submission status, personal feedback history, strict access control.
9. **Module 9 – Admin Dashboard:** Secure admin login, system KPIs, emergency/report/IoT/feedback tables, report map, moderation & duplicate management, charts, multi-criteria filters, audit logs.
10. **Final Integration & Testing:** Unified navigation, end-to-end PostgreSQL + FastAPI + React + AI integration, automated API & UI workflow verification, complete local runbook.

---

## 6. Ethical, Security & Accuracy Commitments

- No synthetic, hardcoded, or random numbers presented as live GPS, IoT telemetry, or AI predictions.
- Synthetic baseline training data and demonstration modes are explicitly badged in the UI and API responses.
- The system never claims to guarantee safety or guarantee alert delivery when cellular/internet connectivity is absent.
- Passwords are always salted and hashed; location and emergency contacts are protected by ownership checks and never exposed publicly.
