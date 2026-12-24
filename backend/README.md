# BizMind AI — Local FastAPI processing service

This is the working Python processing service used by the React application. It is **stateless**: it does not persist users, workspaces or business datasets. The browser's IndexedDB remains the only persistent application/business data store.

## Start

From the project root:

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API health: `http://127.0.0.1:8000/health`  
OpenAPI docs: `http://127.0.0.1:8000/docs`

## Gemini conversational assistant setup

1. In Google AI Studio, create a Gemini Developer API key: https://aistudio.google.com/apikey
2. From the `backend` directory, copy the template: `Copy-Item .env.example .env` (PowerShell).
3. Open `backend/.env` and set `GEMINI_API_KEY`, `BIZMIND_GEMINI_MODEL=gemini-4-hydrogen`, and `BIZMIND_GEMINI_DATA_CONSENT=true`.
4. Restart Uvicorn after editing the environment file.

The key is read only by FastAPI and is never sent to the browser. Gemini receives the user's current question, a short recent chat history, and aggregate-only dataset summaries; raw dataset rows are not sent by this integration. The deterministic Python calculation remains the source of truth for numeric results. `store=false` is used for stateless Gemini Interactions requests.

**Privacy:** the Gemini free tier's current terms indicate submitted content may be used to improve Google's products. Do not enable this for confidential customer, employee, financial, medical, or other sensitive business data. Use synthetic/demo records for prototyping, or review an appropriate paid/enterprise arrangement or a local model before sending sensitive information. Free-tier quotas are limited and can change; check the AI Studio rate-limit dashboard.

If no key or consent setting is present, the API continues to return the deterministic Python result and marks Gemini as inactive in `/health`. If Gemini is unavailable, the API returns the verified Python result with a warning rather than inventing an answer.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Health and capability flags |
| POST | `/api/chat` | Gemini natural-language assistant grounded in aggregate-only context, with Python calculations as the numeric source of truth |
| POST | `/api/anomaly/analyze` | Rule and ML anomaly analysis |
| POST | `/api/anomaly` | Alias for anomaly analysis |
| POST | `/api/forecast` | Baseline monthly linear forecast |
| POST | `/api/ocr/extract` | PDF/image OCR using Tesseract |

## Implemented detection coverage

- Exact duplicate row detection.
- Duplicate invoice identifier checks across the current file and prior uploads of the same dataset type, using available vendor/GST identity.
- Inventory consistency checks (sold quantity greater than purchased, negative remaining stock).
- Vendor bill deviations when a sufficiently populated baseline exists.
- Self-approval checks when creator and approver columns are mapped.
- Possible same-vendor/same-day split transactions when the owner has configured an approval limit.
- Robust numeric outlier checks and Isolation Forest where there are enough rows and meaningful numeric columns.

Anomaly flags are review signals, not proof of fraud. The response includes coverage notes. An anomaly rate is `flagged records / analysed records * 100`; it is not a fraud probability or model accuracy.

## OCR

Install the Tesseract OCR system executable separately and make sure `tesseract` is available on `PATH`. The Python packages alone are not enough. OCR extracts a draft text/field result; every extracted invoice needs human review.

## Not implemented yet

RAG/LLM, vector database, LangGraph agents, bank reconciliation, WhatsApp/n8n automation and production identity/authentication are not provided by this service yet. `/health` reports RAG and LangGraph as unavailable rather than pretending they are active.
