# AEGIS AI

**AI-Powered Predictive Women's Safety and Smart Emergency Response System**  
*Predict. Protect. Improve.*

> **Important Prototype & Safety Disclaimer**  
> AEGIS AI is an engineering prototype. No software or hardware system can guarantee personal safety. Risk predictions rely on clearly labeled synthetic demonstration datasets alongside user-reported civic data and should be treated as decision-support insights only. Remote emergency alert delivery depends on active network, cellular, or satellite connectivity and verified notification providers.

---

## Architecture Overview

AEGIS AI is organized into four strictly separated layers:

1. **`frontend/` (React.js + Vite + Leaflet/OpenStreetMap + IndexedDB + Lucide Icons)**  
   Responsive dark-navy, teal, and cyan UI with high-contrast red emergency controls, client-side validation, offline IndexedDB SOS queuing, and role-based views for standard users and administrators.
2. **`backend/` (Python FastAPI + PostgreSQL + SQLAlchemy + JWT/Argon2 or bcrypt)**  
   REST API handling authentication, RBAC, emergency SOS lifecycle (`Pending` / `Sent` / `Failed`), Safe Circle trusted contacts, civic safety reporting, IoT telemetry ingestion, user feedback, and admin audit logs.
3. *aff*`ai_engine/` (Python + Scikit-learn Random Forest)**  
   Standalone route risk scoring module (0–100 scale) trained on clearly labeled synthetic baseline data + civic safety inputs, returning feature-level explanations and explicit data-coverage/missing-data notices.
4. **`hardware/` (ESP32 + GPS + MPU6050 + LDR + Physical SOS Button)**  
   Firmware sketches and JSON payload specifications for future wearable integration and GSM/SMS fallback prototyping.

---

## Repository Structure

```text
.
├── frontend/           # React.js UI, OpenStreetMap views, IndexedDB offline sync
├── backend/            # FastAPI REST API, PostgreSQL ORM models, auth & services
├── ai_engine/          # Scikit-learn Random Forest training & inference engine
├── hardware/           # ESP32 wearable firmware & sensor integration docs
└── docs/               # Architecture, development plan, and setup instructions
```

---

## Development Modules

0. Project Setup & Architecture
1. Login and Registration
2. AI Safe Route Prediction
3. Emergency SOS System
4. Safe Circle
5. IoT Monitoring
6. Civic Safety Dashboard
7. Offline Emergency Mode
8. User Feedback and Rating
9. Admin Dashboard
10. Full Integration & End-to-End Testing
