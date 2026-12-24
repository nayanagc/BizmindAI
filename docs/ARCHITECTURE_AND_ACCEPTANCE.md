# BizMind AI — Architecture and Acceptance Requirements

## Architecture

```text
React + TypeScript UI
       |
       +---- IndexedDB (only persistent app/business store)
       |
       +---- Local FastAPI service (stateless)
                 |-- Pandas / NumPy calculations
                 |-- rule checks + Isolation Forest
                 |-- baseline forecast
                 |-- Tesseract OCR (external executable required)
```

The frontend sends only the selected workspace's dataset content to the local processing service. The Python service calculates and responds; the frontend persists results in IndexedDB. Do not introduce a second business database.

## Dataset metadata

Every upload must retain, at minimum:

- Dataset ID and workspace ID.
- Dataset type ID/name and its description.
- Report/data date and upload timestamp.
- Original filename, MIME/file extension and file size.
- Original file Blob where browser support allows.
- Detected columns and row count.
- User-selected category column and field mappings.
- Optional approval threshold where the business owner supplies one.
- Validation, processing and analysis status.
- Structured rows and analysis output.

## Date rules

- Report/data date is selected by the user before upload.
- Dates inside the dataset are separate fields and can be mapped independently.
- Calendar availability comes from stored datasets; no hardcoded upload dates.
- A query mentioning a transaction date should filter the mapped in-file date field when present. If the question refers to report date, select the matching report-date dataset.
- Preserve ISO `YYYY-MM-DD` values without local-timezone day shifts.

## Analysis rules

- Every analysis must use actual rows in the selected workspace/dataset.
- The engine must use explicit mappings first and transparent inference only as a fallback.
- If a necessary column or baseline is missing, return an insufficient-data result, not a made-up value.
- Do not merge different dataset types into a single metric unless a defined compatible aggregation exists.
- Percent formulas and units must be explicit.
- Forecasts require a minimum history window and carry method/disclaimer metadata.

## Anomaly rules

- `anomalyRate = anomalyCount / analysedRecordCount * 100`.
- A category rate is `flagged records in category / analysed records in category * 100`.
- Show anomaly output only after the detector returns `completed`.
- A failed/unavailable detector must be represented as unavailable, not 0%.
- Anomaly findings are review signals, not proof of fraud or fraud probability.
- Split-transaction detection requires a user-specified approval limit and mapped vendor, date and amount fields.
- Vendor billing deviation requires enough comparable observations.
- Employee approval checks require mapped actor fields; behavioural login analytics require audit events not present in a basic spreadsheet.

## Assistant answer contract

For a numeric business question:

1. Identify workspace, relevant dataset type and report date.
2. Apply mapped in-file date filters where the question requests a transaction/record date.
3. Identify the category and numeric fields from saved mappings.
4. Execute deterministic calculations in Python.
5. Return result, source dataset, source date and calculation details.
6. State when no matching dataset/date/field exists.

The language model/RAG layer is a future enhancement. Do not use a mock text response as evidence of actual analysis.

## Acceptance tests

- A newly registered real account shows an empty dashboard and has no demo rows.
- Demo mode still loads the isolated demo workspace.
- Two real local user profiles/workspaces do not query each other's workspace records.
- Upload a CSV/XLSX, select a report date, define a dataset type/description and map columns; reload and confirm persistence.
- The next upload can reuse the saved dataset-type mapping, with a chance to correct it.
- The selected date's calendar marker is based on stored uploads.
- The dashboard shows one distinct analysis section per dataset, with dataset-specific KPI/graphs.
- Customers, vendors, revenue/expense and similar metrics are omitted when their fields/records are not available.
- After completed anomaly detection, show overall and category anomaly percentages and flagged/normal counts.
- If anomaly API is unavailable, do not display an invented 0% rate.
- Assistant answers use actual source rows and correctly handle date filtering; nonexistent dates return no-data responses.
- The anomaly engine does not invent an approval threshold.
- Forecasting returns insufficient data until the configured historical minimum is met.
- OCR outputs are visibly marked for human review.
- The app runs without Lovable, Supabase, Firebase or hosted database services.
