# BizMind AI Gemini Integration

This update adds an optional Gemini Developer API conversational layer.

- Provider: Google Gemini Developer API via `google-genai` Python SDK and Interactions API.
- Default model: `gemini-4-hydrogen` (change with `BIZMIND_GEMINI_MODEL`).
- API key: backend-only `GEMINI_API_KEY` in `backend/.env`.
- Explicit data-sharing opt-in: `BIZMIND_GEMINI_DATA_CONSENT=true`.
- Request retention: `store=false` for Interactions API.
- Data sent: question, recent chat history, safe dataset metadata, aggregate-only numeric/category summaries, and the deterministic Python answer; raw dataset rows are not sent.
- Numeric source of truth: existing deterministic Python calculation logic.
- Fallback: deterministic result returned with warning when key/consent is absent or Gemini errors.
- Not included: RAG/vector search or LangGraph agents.

See `backend/README.md` and the root `README.md` for setup and privacy notes.
