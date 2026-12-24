# BizMind AI — Product Vision

## Product definition

**BizMind AI is an SME-focused Business Intelligence, Financial Risk Detection and Decision Support Platform for Indian small and medium businesses.** It turns a business owner's own records into understandable operational and financial insights, identifies unusual patterns for review, answers questions using the uploaded information, and supports better decisions.

It is not intended to be a generic dashboard filled with fixed KPIs. It is a business-data intelligence platform whose interface and analysis should adapt to the SME datasets the owner actually maintains.

## Primary users

- Owners and administrators of Indian small and medium businesses.
- Small business operators who maintain records in spreadsheets, accounting exports, invoices and bank statements.
- Business staff who need understandable summaries rather than manual spreadsheet analysis.

## Core product promise

A user should be able to upload business records, explain what the dataset represents, map relevant columns, and then ask BizMind to calculate, analyse, detect unusual records and explain the findings from that actual data.

**Core journey:** Upload → Understand → Validate → Analyse → Detect → Explain → Predict → Recommend.

## Five connected intelligence systems

### 1. Smart Document Intelligence

Read business documents such as invoices, bills and receipts. Extract candidate fields (invoice number, supplier, GST identifier, dates, subtotal, tax and total), show confidence/validation information, and require human verification before treating extracted fields as authoritative.

### 2. Fraud and Anomaly Detection

Identify suspicious or inconsistent records across relevant SME data, not only bank transactions. Examples include duplicate invoices, unusual vendor billing, unexpected expense/amount patterns, possible split payments and approval-control irregularities. A flag is a request for review, not a declaration that fraud occurred.

### 3. Conversational Business Intelligence

Let an owner ask questions in natural language about their own uploaded records. Numerical answers must come from deterministic calculations over the selected dataset/date and must include the source dataset and calculation context where possible. A language model may later interpret and explain results, but it must not invent numbers.

### 4. Financial Forecasting

Use sufficient historical records to generate clearly labelled estimates for revenue, expenses and cash flow. Forecast output must state its method, observation count and limitations. Do not generate a projection from insufficient history.

### 5. Automated Reconciliation

Compare compatible invoice, purchase and bank-statement records to identify missing, duplicate or mismatched entries. This is a planned module and requires a well-defined matching workflow before it can be claimed as complete.

## Flexible dataset understanding

BizMind is SME-focused, but business datasets have different headings and meanings. The upload workflow must let the owner:

1. Choose the report/data date.
2. Upload a file.
3. Select an existing dataset type or create one.
4. Describe what the dataset means and its units/context.
5. Review detected columns.
6. Map the category field and any relevant business measures (date, amount, sales, purchases, sold/remaining quantities, vendor, customer, invoice identifier, debit/credit, creator/approver, etc.).
7. Validate the structure before saving and analysing.
8. Reuse the dataset-type configuration on future uploads, while allowing corrections when the file's columns differ.

The owner controls the meaning of their fields. BizMind must not assume a column called `Amount`, `Category`, `Vendor` or `Date` exists in every file.

School marks, disease cases and weather records may be used as schema-flexibility test fixtures, but they are not the target market. The product's primary business scope remains SME operations and finance.

## Adaptive dashboard

The dashboard is organised by report/data date and provides an All Datasets view plus a separate view for each dataset. Each dataset gets relevant KPIs and charts based on its actual column mappings. Unrelated datasets must not be merged into meaningless totals.

Display customer/vendor/anomaly/financial cards only when the corresponding fields or completed analysis exist. Do not display “Insufficient data” cards for concepts the dataset does not contain.

When anomaly analysis has completed, show:

- Records analysed.
- Flagged records.
- Normal records.
- Anomaly rate = flagged records ÷ analysed records × 100.
- Category-level anomaly rates and record-count charts where category information is available.

Anomaly rate is a fraction of records flagged by the configured checks. It is not fraud probability, model accuracy or a guarantee that unflagged data is safe.

## Local-first architecture constraints

- React + TypeScript frontend.
- IndexedDB is the only persistent application/business database.
- Local Python FastAPI service performs processing and returns results; it remains stateless and does not persist business records.
- No Lovable-specific runtime, Lovable Cloud, Supabase, Firebase, MongoDB or PostgreSQL in this prototype.
- Browser data is local to the device/browser profile. Cross-device sync and production authentication are outside the current local-first prototype.

## Trust and explainability principles

- Never seed sample records into a real user's workspace.
- Keep demo records isolated in Demo mode.
- Never invent missing columns, customer/vendor records, anomaly percentages, OCR fields or AI calculations.
- Report insufficient data when a calculation cannot be performed.
- Make the source dataset/date and calculation method visible in assistant answers.
- Label anomaly findings as review signals.
- Distinguish completed functionality from roadmap features in documentation and demos.
