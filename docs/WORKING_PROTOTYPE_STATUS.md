# BizMind AI — Working Prototype Status

This document describes the current code in this repository, not the full future product vision.

## Implemented in this local prototype

| Capability | Current implementation | Important boundary |
|---|---|---|
| Local account/workspace | Browser-local IndexedDB account and workspace state; Admin role only | Not production-grade authentication; local token is not a server-verified JWT |
| Demo separation | Dedicated demo workspace can load demo data; new real workspaces start empty | Demo is illustrative, not live business data |
| Persistent data | IndexedDB holds users, workspaces, dataset metadata, original file blobs, rows, analyses and chat | Data is tied to this browser profile/device; no cloud sync |
| Calendar upload | Calendar dates are derived from saved dataset report dates | Upload date/report date is separate from dates inside the file |
| Dataset type memory | Dataset types, descriptions and column mappings are saved per workspace | User should review mappings if an incoming file changes structure |
| CSV/Excel | Browser-side parsing and structured row storage; actual rows can be exported | Very large spreadsheets are constrained by browser memory/storage |
| Dashboard | Selected report date; All Datasets or individual dataset; metrics and charts derived from rows/mappings | Only fields that can be mapped/calculated are displayed |
| Assistant | Python deterministic question handling for supported question patterns and uploaded data | Not yet RAG or LLM-based; unsupported questions should return a clarification/insufficient-data response |
| Anomaly analysis | Duplicate/consistency/vendor/split/self-approval/outlier rules and Isolation Forest where suitable data exists | Coverage depends on available fields, history and threshold configuration; flags are not proof of fraud |
| Anomaly dashboard | Anomaly count, normal count, overall rate and category-level rate/count charts after completed analysis | No fake zero when the Python service was unavailable |
| Forecasting | Linear monthly baseline for supported numeric series with at least three distinct months | Not a seasonal/advanced ML forecast; results are estimates with limitations |
| OCR | Tesseract PDF/image extraction and basic invoice candidate-field parsing | Tesseract executable must be installed; extraction is a draft requiring human review |

## Not implemented yet — do not claim as complete

- RAG document ingestion, chunking, embeddings and grounded LLM responses.
- Vector database integration (ChromaDB/Qdrant or equivalent).
- LangGraph supervisor and specialist agents.
- Agentic investigation workflows with tool handoffs and evidence citations.
- Bank statement ↔ invoice ↔ purchase order reconciliation workflow.
- Advanced seasonal/multi-model forecasting and formal model evaluation.
- WhatsApp/n8n automation.
- Full employee behaviour monitoring (the present rule checks mapped creator/approver self-approval only; it does not monitor login events or after-hours access).
- Secure multi-user cloud authentication, server-side account isolation and device synchronisation.
- Production backup/restore and enterprise data retention controls.

## Required next implementation milestones

1. Complete front-end dependency installation/build and run all browser acceptance tests on the target Windows machine.
2. Exercise the upload/mapping workflow with representative SME sales, inventory, purchases, invoice and bank files; add tests for ambiguous or malformed files.
3. Add a robust data provenance panel to assistant responses (dataset name, report date, in-file date filters, columns and formula).
4. Expand anomaly test data and add precision/recall/F1 evaluation against labelled synthetic SME records.
5. Implement reconciliation as a separate, auditable matching module.
6. Add RAG only after document ingestion and permission boundaries are defined; add LangGraph agents only after each tool has a tested deterministic contract.
7. Add IndexedDB export/backup and import/restore before relying on the app for real business records.
