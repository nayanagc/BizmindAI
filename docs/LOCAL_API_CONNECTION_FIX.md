# Local FastAPI connection and November 6 upload fix

## What was changed

The browser previously called `http://127.0.0.1:8000` directly from the Vite/TanStack page. That made Python calls depend on browser CORS and could fail when the site was opened from a different localhost origin. The active client now calls same-origin application routes:

- `GET /api/health`
- `POST /api/anomaly`
- `POST /api/chat`
- `POST /api/forecast`
- `POST /api/upload` (OCR)

The TanStack server forwards these to FastAPI at `http://127.0.0.1:8000`. This removes the browser-to-Python cross-origin dependency. The proxy now returns actionable 503/504 error messages instead of hiding connection or timeout details.

## Test after starting both services

1. Start FastAPI in one terminal and keep it running.
2. Start the frontend in a second terminal.
3. Open `http://localhost:5173/api/health`. It should return JSON with `status: "ok"`.
4. Upload or re-analyse the test workbook.
5. If `/api/health` returns 503, the frontend server cannot reach FastAPI; check the backend terminal and port 8000. If it returns 504, the service connected but did not answer before the proxy timeout; inspect the backend log.

## Calendar date versus transaction date

The date selected in Upload Center (for example, November 6, 2026) is the dataset's report/upload date. A `Transaction Date` or `Invoice Date` column inside the workbook retains the date written in each row (for example, September 10, 2026). These dates are different concepts and must not be overwritten. Anomaly analysis checks the uploaded rows; assistant questions about a transaction date use the mapped row-level date column.

For the supplied duplicate-invoice fixture, the expected detector result is one repeated invoice row out of six rows (16.67%) when mapped to its invoice, vendor, GST and amount columns. This is a synthetic test case, not a real fraud determination.
