# BizMind AI

**An SME-focused business intelligence, financial risk detection and decision-support platform for Indian small and medium businesses.**

BizMind AI helps an SME owner upload business records, define what the columns mean, analyse the records, inspect unusual patterns, and ask questions that are calculated from the uploaded data.

## Current local architecture

```text
React + TypeScript UI
        |
        +---- IndexedDB (the only persistent application/business data store)
        |
        +---- Python FastAPI (local, stateless processing service)
                  |-- Gemini Developer API (optional, API key configured server-side)
                  |-- Pandas / NumPy calculations
                  |-- rule-based anomaly checks + Isolation Forest
                  |-- baseline time-series forecasting
                  |-- Tesseract OCR (when installed on the machine)
```

- **IndexedDB is the source of truth** for local users, workspaces, datasets, mappings, analysis and conversations.
- FastAPI receives data from the browser for processing and returns results. It does not write the business records to a second database.
- The demo workspace is separate from real local workspaces.
- No Lovable Cloud, Supabase, Firebase, MongoDB or PostgreSQL integration is required.
- This is a local-first prototype. IndexedDB data belongs to the browser profile on that device; it is not cloud sync or production-grade multi-device authentication.

## Requirements

- Node.js 20.19+ or 22.12+ recommended for the Vite 8 toolchain.
- Python 3.11+ recommended.
- Tesseract OCR executable is optional; install it separately and add it to `PATH` to enable image/PDF OCR.
- Windows, macOS or Linux.

## Run locally

Run the frontend and Python service in **two separate terminals**. On Windows, you can also launch `start_frontend_windows.bat` and `start_backend_windows.bat` from the extracted project folder.

### Terminal 1 — Frontend

From the project root:

```bash
npm install
npm run dev
```

Open the localhost URL printed by Vite (normally `http://localhost:5173`).

### Terminal 2 — Python FastAPI service

From the project root:

**Windows PowerShell:**

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

If PowerShell blocks activation, use this for the current terminal only:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

**macOS / Linux:**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

After installing the backend dependencies and activating its virtual environment, you can also start it from the project root with `npm run backend:dev`.

Check the service:

- Health through the frontend proxy: `http://localhost:5173/api/health`
- Direct backend health: `http://127.0.0.1:8000/health`
- Interactive API docs: `http://127.0.0.1:8000/docs`

The browser calls same-origin routes (`/api/anomaly`, `/api/chat`, `/api/forecast`, `/api/upload`, `/api/health`). The TanStack server forwards those requests to FastAPI, so the browser does not call port 8000 directly and does not depend on CORS. The server-side FastAPI URL defaults to `http://127.0.0.1:8000`. To change it, create `.env.local` in the project root:

```env
BIZMIND_AI_SERVICE_URL=http://127.0.0.1:8000
```

Restart the frontend after changing this value.

## Optional Gemini AI Assistant setup

To enable natural-language Gemini replies, create a key in [Google AI Studio](https://aistudio.google.com/apikey), then from the `backend` folder run:

```powershell
Copy-Item .env.example .env
```

Edit `backend/.env` and fill in:

```env
GEMINI_API_KEY=your_key_here
BIZMIND_GEMINI_MODEL=gemini-4-hydrogen
BIZMIND_GEMINI_DATA_CONSENT=true
```

Restart the FastAPI terminal. Verify `gemini_assistant: true` at `http://localhost:5173/api/health`.

**Privacy warning:** Google currently states that content submitted on its Gemini API free tier may be used to improve Google products. Use synthetic/demo data while prototyping. Do not send confidential SME, customer, employee, financial, or medical data through the free tier. The Gemini API has usage limits; check the live AI Studio rate-limit dashboard. This integration sends the user question and aggregate-only dataset statistics, not raw dataset rows. The API key remains on the Python backend. `store=false` disables Interactions API request storage, but it does not override the provider's usage terms.

## First-run workflow

1. Create a local account or enter the separate demo workspace.
2. A real account starts with an empty workspace; Demo intentionally has sample records.
3. Open **Upload Center** and choose the report/data date.
4. Upload CSV, XLS, XLSX, PDF or an image.
5. Select or create a workspace-specific dataset type and describe its meaning.
6. Map the category and any relevant date, quantity, amount, sales, purchase, remaining-stock, vendor, customer, invoice, debit/credit or approval columns.
7. For school-style marks data, select the subject columns. If you map **Maximum marks / denominator**, it means the total maximum across the selected subjects.
8. Validate, save and run analysis. The original upload and the structured rows are retained in IndexedDB.
9. Open Dashboard, choose the report date and view **All datasets** or a specific dataset. Each dataset has its own metrics and charts; unrelated datasets are not merged into one metric.
10. Run/inspect anomaly analysis and use the assistant to ask questions about the actual stored rows and date.

## What is genuinely implemented in this prototype

- IndexedDB persistence for local user/workspace state and uploaded datasets.
- Separate Demo and real-user workspace initialization.
- Date-wise upload calendar populated from saved datasets.
- Reusable dataset-type descriptions and column mappings.
- CSV/XLS/XLSX parsing and structured row storage; export of actual data.
- PDF/image OCR through Tesseract when installed; OCR results are drafts and require human review.
- Dataset-specific category summaries and dashboard charts.
- Python deterministic assistant calculations for supported question patterns, sourced from the uploaded rows.
- Optional Gemini conversational layer (Google Gen AI SDK / Interactions API) that explains verified Python results and discusses aggregate-only dataset summaries; API key remains server-side.
- Rule checks for duplicate rows/invoices, inventory inconsistencies, some vendor billing deviations, self-approval when audit columns exist, configured split-payment thresholds, robust numeric outliers and Isolation Forest where enough numeric data is available.
- Anomaly count, normal count, anomaly rate and per-category anomaly-rate breakdown.
- Baseline linear monthly forecasting when at least three distinct monthly observations exist.

## Current limitations — do not present these as completed features

- User accounts are browser-local prototype accounts, not secure production authentication. The locally generated token is not a server-verified JWT.
- RAG retrieval and vector database integration, and LangGraph multi-agent orchestration are **not implemented**. When Gemini is configured, it provides natural-language interpretation based on aggregate context; Python remains responsible for calculations. When Gemini is not configured or unavailable, the deterministic assistant remains active.
- OCR depends on a separately installed Tesseract executable. OCR field extraction is a draft and is not a guarantee of correct invoice interpretation.
- Vendor inflation checks require enough comparable history; split-transaction checks require a user-specified approval threshold and mapped vendor/date/amount columns.
- Employee activity monitoring requires real application audit logs. This version can detect a mapped creator/approver self-approval pattern, but does not monitor operating-system logins or infer intent.
- Bank reconciliation, WhatsApp/n8n automation, advanced seasonal forecasting and credit scoring are planned, not completed.
- The application has no cross-device sync or shared cloud workspace. Clearing browser site data can delete local IndexedDB data; export/backup should be added before production use.

## Tests

From the project root, create/activate the backend virtual environment and install `backend/requirements.txt`, then run:

```bash
cd backend
python -m unittest discover -s tests -v
```

You can also run the same tests from the project root with `npm run backend:test` after activating the backend virtual environment.

The OCR integration test is skipped automatically if the Tesseract executable is not installed.

## Project documentation

- `docs/PRODUCT_VISION.md` — the full intended product direction.
- `docs/WORKING_PROTOTYPE_STATUS.md` — implemented vs planned functionality.
- `docs/ARCHITECTURE_AND_ACCEPTANCE.md` — technical decisions and testable requirements.
- `docs/LOCAL_API_CONNECTION_FIX.md` — same-origin API proxy and calendar-date troubleshooting.

### Bank statement interpretation

When both Debit and Credit columns are mapped, the category chart compares the absolute transaction value per narration/category using the larger non-zero side on each row. The dashboard labels totals as **Total Credits** and **Total Debits** and does not present a bank-statement net movement as a business profit or financial-health score.
