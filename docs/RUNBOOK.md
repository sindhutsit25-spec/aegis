# AEGIS AI – Beginner-Friendly Local Setup & Execution Guide

## 1. Prerequisites
- **Node.js 20+** and **npm** (for the React frontend)
- **Python 3.11+** (for the FastAPI backend & Scikit-learn AI engine)
- **PostgreSQL 15+** (database)

---

## 2. Create the PostgreSQL Database
Open `psql` or pgAdmin and run:
```sql
CREATE DATABASE aegis_ai;
```

---

## 3. Configure & Run the AI Engine + Backend (Terminal 1)
```powershell
# From the project root:
cd "c:\Users\Mohan\OneDrive\Desktop\women safety"

# Create Python virtual environment (if not already created)
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# Configure environment variables
Copy-Item backend\.env.example backend\.env
# Edit backend\.env to match your PostgreSQL username/password in DATABASE_URL

# Train the Scikit-learn Random Forest route risk model (synthetic baseline)
backend\.venv\Scripts\python.exe -m ai_engine.src.train_model

# Start FastAPI backend on http://127.0.0.1:8000
Push-Location backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive API docs will be available at: http://127.0.0.1:8000/docs

---

## 4. Run the React Frontend (Terminal 2)
```powershell
cd "c:\Users\Mohan\OneDrive\Desktop\women safety\frontend"
npm install
npm run dev
```

Open http://localhost:5173 in your browser.

- Default seeded Admin credentials (for evaluation, configurable via `ALLOW_DEMO_ADMIN_SEED=true` in `backend\.env`):
  - **Email:** `admin@aegis-ai.org`
  - **Password:** `Admin@Aegis123`

---

## 5. Run Automated Tests & Production Build Check
```powershell
# Backend & AI integration tests
backend\.venv\Scripts\pytest.exe backend\tests -v

# Frontend production build verification
Push-Location frontend; npm run build; Pop-Location
```
