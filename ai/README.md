# BizMind AI — AI implementation status

The active Python processing service is in `backend/`. This directory is retained for future AI design material; it is **not** a second runtime backend.

## Current working AI/data capabilities

- Deterministic question parsing and calculations over user-uploaded rows (`backend/app/services/chat.py`).
- Rule-based and Isolation Forest anomaly checks (`backend/app/services/anomaly.py`).
- Baseline monthly trend forecast with a minimum history threshold (`backend/app/services/forecast.py`).
- Tesseract document OCR (`backend/app/services/ocr.py`) when the OS executable is installed.

## Planned advanced intelligence

These must not be presented as implemented until code, integration and tests are complete:

- Retrieval-Augmented Generation (RAG) and grounded LLM explanations.
- A vector index for document and business-context retrieval.
- LangGraph supervisor/specialist agents.
- Agent tools for finance, fraud review, forecasting, document extraction and reconciliation.
- Advanced seasonal forecasting and model evaluation.

## Architecture constraint

React uses IndexedDB as the only persistent application/business database. The FastAPI service is local and stateless; it processes request payloads and returns results. Do not add MongoDB, PostgreSQL, Supabase, Firebase or hosted Lovable persistence without an explicit change to the product requirement.
