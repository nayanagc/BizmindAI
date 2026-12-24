from __future__ import annotations

import asyncio
import os
import shutil
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .schemas import AnomalyRequest, ChatRequest, ForecastRequest
from .services.anomaly import analyze_anomalies
from .services.chat import calculate, classify_fast_path
from .services.forecast import forecast_series
from .services.gemini import build_dataset_context, generate_gemini_answer, gemini_settings
from .services.ocr import extract_document

app = FastAPI(
    title="BizMind AI Local Intelligence Service",
    version="1.0.0",
    description=(
        "Local-only processing APIs for BizMind AI. The service is stateless: "
        "uploaded business records remain in the browser's IndexedDB."
    ),
)

frontend_origin = os.getenv("BIZMIND_FRONTEND_ORIGIN", "http://localhost:5173")
allowed_origins = list({frontend_origin, "http://localhost:5173", "http://127.0.0.1:5173"})
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.get("/")
def root():
    return {"name": "BizMind AI Local Intelligence Service", "status": "running", "docs": "/docs"}


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "bizmind-local-ai",
        "features": {
            "dataset_anomaly_analysis": True,
            "deterministic_data_assistant": True,
            "gemini_assistant": gemini_settings()["configured"],
            "baseline_forecasting": True,
            "tesseract_ocr": bool(shutil.which("tesseract")),
            "rag_llm": False,
            "langgraph_agents": False,
        },
        "gemini": {
            "configured": gemini_settings()["configured"],
            "model": gemini_settings()["model"],
            "requires_api_key_and_data_consent": True,
        },
        "storage": "stateless; browser IndexedDB remains the source of truth",
    }


@app.post("/api/anomaly/analyze")
@app.post("/api/anomaly")
def anomaly(request: AnomalyRequest):
    if not request.rows:
        raise HTTPException(status_code=422, detail="The dataset has no rows to analyse.")
    if len(request.rows) > 100_000:
        raise HTTPException(status_code=413, detail="A single analysis request is limited to 100,000 rows. Split very large files by period.")
    return analyze_anomalies(request.model_dump())


@app.post("/api/chat")
async def chat(request: ChatRequest):
    if not request.question.strip():
        raise HTTPException(status_code=422, detail="Enter a question.")
    if len(request.datasets) > 30:
        raise HTTPException(status_code=413, detail="The assistant accepts up to 30 datasets per question. Select a date or dataset to narrow the context.")

    fast_path = classify_fast_path(request.question)
    if fast_path == "greeting":
        return {
            "ok": True,
            "answer": "Hello! 👋 I’m BizMind AI. Ask me about your uploaded business data, sales, inventory, transactions or anomalies.",
            "provider": "local",
            "aiMode": "instant",
            "sourceDatasetId": request.activeDatasetId,
            "sourceDate": None,
            "steps": ["Recognized a greeting; no external AI request was needed"],
        }
    if fast_path == "help":
        return {
            "ok": True,
            "answer": "I can calculate dataset totals and rankings, compare products or categories, check mapped stock and transaction fields, explain available anomaly results, and help interpret business trends. Upload and select a dataset to get data-backed answers.",
            "provider": "local",
            "aiMode": "instant",
            "sourceDatasetId": request.activeDatasetId,
            "sourceDate": None,
            "steps": ["Returned the built-in capability guide"],
        }

    payload = request.model_dump()
    calculated = calculate(payload)
    if fast_path == "calculation":
        calculated.update({"provider": "python", "aiMode": "deterministic_fast"})
        return calculated

    settings = gemini_settings()
    if not settings["configured"]:
        calculated.update({
            "provider": "python",
            "aiMode": "deterministic",
            "warning": "Gemini is not active. Configure a Gemini API key and explicit data-consent setting to enable natural-language AI replies.",
        })
        return calculated

    try:
        context = build_dataset_context(payload, calculated)
        answer = await asyncio.to_thread(
            generate_gemini_answer,
            request.question,
            [message.model_dump() for message in request.history],
            context,
        )
        calculated.update({"answer": answer, "provider": "gemini", "aiMode": "gemini"})
        return calculated
    except Exception as error:
        # Preserve the verified Python calculation if the external model is unavailable.
        calculated.update({
            "provider": "python",
            "aiMode": "deterministic_fallback",
            "warning": f"Gemini could not respond ({type(error).__name__}). Showing the verified Python result instead. Check the backend terminal for details.",
        })
        return calculated


@app.post("/api/forecast")
def forecast(request: ForecastRequest):
    return forecast_series(request.rows, request.dateColumn, request.valueColumn, request.horizonDays)


@app.post("/api/ocr/extract")
async def ocr(file: UploadFile = File(...)):
    filename = file.filename or "upload"
    suffix = Path(filename).suffix.lower()
    if suffix not in {".pdf", ".png", ".jpg", ".jpeg"}:
        raise HTTPException(status_code=415, detail="OCR accepts PDF, PNG, JPG and JPEG files.")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded document is empty.")
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="OCR documents are limited to 25 MB.")
    if not shutil.which("tesseract"):
        raise HTTPException(status_code=503, detail="Tesseract executable was not found. Install Tesseract OCR and add it to PATH, then restart the AI service.")
    try:
        return extract_document(content, filename)
    except Exception as error:
        raise HTTPException(status_code=422, detail=f"OCR could not process this document: {error}") from error
