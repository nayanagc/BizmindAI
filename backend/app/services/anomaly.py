from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from statistics import median
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.impute import SimpleImputer
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import RobustScaler


def _norm(value: Any) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[_-]+", " ", str(value or "").strip().lower()))


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value) if np.isfinite(value) else None
    text = str(value).strip()
    if not text:
        return None
    negative = text.startswith("(") and text.endswith(")")
    cleaned = re.sub(r"[₹$€£,%\s()]", "", text).replace(",", "")
    try:
        result = float(cleaned)
        return -result if negative else result
    except ValueError:
        return None


def _find_field(columns: list[str], *patterns: str) -> str | None:
    for pattern in patterns:
        for column in columns:
            if re.search(pattern, _norm(column)):
                return column
    return None


def analyze_anomalies(payload: dict[str, Any]) -> dict[str, Any]:
    rows: list[dict[str, Any]] = payload.get("rows") or []
    history_rows: list[dict[str, Any]] = payload.get("historyRows") or []
    total = len(rows)
    mappings = payload.get("columnMappings") or {}
    columns = list(rows[0].keys()) if rows else []
    category = payload.get("categoryColumn") or mappings.get("category") or _find_field(columns, r"item|product|category|disease|student|customer|vendor|supplier|transaction|description")
    amount = mappings.get("amount") or mappings.get("primaryMetric") or _find_field(columns, r"amount|total|sales|revenue|expense|cost|debit|credit|value|price")
    vendor = mappings.get("vendor") or _find_field(columns, r"vendor|supplier|merchant|payee")
    invoice_no = mappings.get("invoiceNumber") or _find_field(columns, r"invoice\s*(no|number|id)|bill\s*(no|number)")
    gst = mappings.get("gstNumber") or _find_field(columns, r"gst(in)?|tax\s*id")
    purchased = mappings.get("quantityPurchased") or _find_field(columns, r"qty\s*purchased|quantity\s*purchased|purchased\s*qty")
    sold = mappings.get("quantitySold") or _find_field(columns, r"qty\s*sold|quantity\s*sold|sold\s*qty")
    remaining = mappings.get("remainingQuantity") or _find_field(columns, r"remaining|balance\s*stock|stock\s*left")
    created_by = mappings.get("createdBy") or _find_field(columns, r"created\s*by|submitted\s*by|maker")
    approved_by = mappings.get("approvedBy") or _find_field(columns, r"approved\s*by|authori[sz]ed\s*by|checker")

    findings: dict[int, dict[str, Any]] = {}
    methods: set[str] = set()

    def flag(index: int, title: str, reason: str, severity: str = "Medium", field: str | None = None, value: Any = None, method: str = "rule") -> None:
        if index < 0 or index >= total:
            return
        item = findings.setdefault(index, {"rowIndex": index, "title": title, "severity": severity, "reasons": [], "fields": [], "method": method})
        if reason not in item["reasons"]:
            item["reasons"].append(reason)
        if field and field not in item["fields"]:
            item["fields"].append(field)
        if value is not None:
            item["value"] = value
        if severity == "Critical" or (severity == "High" and item["severity"] not in ("Critical",)):
            item["severity"] = severity
        if item["title"] == "Unusual record" and title != "Unusual record":
            item["title"] = title
        methods.add(method)

    if total:
        # Exact duplicate rows are a review signal, not proof of fraud.
        signatures: dict[str, int] = {}
        for index, row in enumerate(rows):
            signature = json.dumps(row, sort_keys=True, default=str, ensure_ascii=False)
            if signature in signatures:
                flag(index, "Duplicate record", f"This row duplicates row {signatures[signature] + 1} exactly.", "High", method="duplicate-match")
            else:
                signatures[signature] = index
        if len(signatures) < total:
            methods.add("duplicate-match")

    # Duplicate invoice identifiers; include vendor/GST and amount context where available.
    if invoice_no:
        seen: dict[str, str] = {}
        for history_index, row in enumerate(history_rows):
            value = str(row.get(invoice_no, "")).strip().lower()
            if not value:
                continue
            key = "|".join([str(row.get(vendor, "")).strip().lower() if vendor else "", str(row.get(gst, "")).strip().lower() if gst else "", value])
            seen.setdefault(key, f"a previously uploaded {payload.get('datasetType') or 'matching'} dataset (historical row {history_index + 1})")
        for index, row in enumerate(rows):
            value = str(row.get(invoice_no, "")).strip().lower()
            if not value:
                continue
            key = "|".join([str(row.get(vendor, "")).strip().lower() if vendor else "", str(row.get(gst, "")).strip().lower() if gst else "", value])
            if key in seen:
                flag(index, "Possible duplicate invoice", f"Invoice identifier {value!r} repeats with the same available vendor/GST identity (match found in {seen[key]}).", "High", invoice_no, value, "invoice-duplicate")
            else:
                seen[key] = f"this dataset row {index + 1}"

    # Inventory consistency rules.
    if purchased and sold:
        for index, row in enumerate(rows):
            p, s = _number(row.get(purchased)), _number(row.get(sold))
            if p is not None and s is not None and s > p:
                flag(index, "Sold quantity exceeds purchased quantity", f"Sold quantity ({s:g}) is greater than purchased quantity ({p:g}). Check stock opening balance or source values.", "High", sold, s, "inventory-rule")
    if remaining:
        for index, row in enumerate(rows):
            rest = _number(row.get(remaining))
            if rest is not None and rest < 0:
                flag(index, "Negative remaining stock", f"Remaining stock is negative ({rest:g}). Verify stock movement and data entry.", "High", remaining, rest, "inventory-rule")

    # Vendor invoice inflation compared with that vendor's own history (requires enough observations).
    if vendor and amount:
        historical_by_vendor: dict[str, list[float]] = defaultdict(list)
        for row in history_rows:
            name, value = str(row.get(vendor, "")).strip(), _number(row.get(amount))
            if name and value is not None and value >= 0:
                historical_by_vendor[name.lower()].append(value)
        current_by_vendor: dict[str, list[tuple[int, float]]] = defaultdict(list)
        for index, row in enumerate(rows):
            name, value = str(row.get(vendor, "")).strip(), _number(row.get(amount))
            if name and value is not None and value >= 0:
                current_by_vendor[name.lower()].append((index, value))
        for name, items in current_by_vendor.items():
            historical_values = historical_by_vendor.get(name, [])
            current_values = [value for _, value in items]
            # Prefer prior uploads; fall back to a sufficiently populated current file.
            baseline = historical_values if len(historical_values) >= 5 else current_values
            if len(baseline) < 5:
                continue
            typical = median(baseline)
            if typical <= 0:
                continue
            deviation = float(np.std(baseline))
            for index, value in items:
                if value >= max(typical * 3, typical + 3 * deviation):
                    basis = "previous uploads" if len(historical_values) >= 5 else "this dataset"
                    flag(index, "Unusually high vendor billing", f"This amount is {value / typical:.1f}× the vendor's baseline median ({typical:,.2f}) based on {len(baseline)} historical observations from {basis}. Verify invoice/PO context.", "High", amount, value, "vendor-baseline")

    # Self-approval rule only when both actor fields exist.
    if created_by and approved_by:
        for index, row in enumerate(rows):
            maker, checker = str(row.get(created_by, "")).strip().lower(), str(row.get(approved_by, "")).strip().lower()
            if maker and checker and maker == checker:
                flag(index, "Self-approved record", "The creator and approver fields contain the same identity. Review segregation-of-duties policy.", "High", approved_by, checker, "audit-rule")

    # Optional split-transaction check; never invent an approval threshold.
    approval_limit = payload.get("approvalLimit")
    date_field = mappings.get("date") or _find_field(columns, r"date|timestamp|time")
    if vendor and amount and approval_limit and float(approval_limit) > 0 and date_field:
        grouped: dict[tuple[str, str], list[tuple[int, float]]] = defaultdict(list)
        for index, row in enumerate(rows):
            name, date, value = str(row.get(vendor, "")).strip().lower(), str(row.get(date_field, ""))[:10], _number(row.get(amount))
            if name and date and value is not None:
                grouped[(name, date)].append((index, value))
        for (name, date), items in grouped.items():
            if len(items) >= 2 and sum(value for _, value in items) > float(approval_limit) and all(value < float(approval_limit) for _, value in items):
                for index, value in items:
                    flag(index, "Possible split transactions", f"{len(items)} same-vendor transactions on {date} total {sum(v for _, v in items):,.2f}, above the configured approval limit {float(approval_limit):,.2f}. Verify approval policy.", "High", amount, value, "split-transaction-rule")

    # Numeric univariate outliers: robust fences require enough variation and observations.
    excluded = re.compile(r"(^| )(id|serial|s no|phone|mobile|pin|zip|postal|year|month|day|account number)( |$)")
    numeric_columns: list[str] = []
    numeric_matrix: dict[str, list[float | None]] = {}
    for column in columns:
        if excluded.search(_norm(column)):
            continue
        parsed = [_number(row.get(column)) for row in rows]
        valid = [v for v in parsed if v is not None]
        if len(valid) >= max(8, int(total * 0.4)) and len(set(valid)) >= 4:
            numeric_columns.append(column)
            numeric_matrix[column] = parsed
            q1, q3 = np.percentile(valid, [25, 75])
            iqr = float(q3 - q1)
            med = float(np.median(valid))
            mad = float(np.median(np.abs(np.asarray(valid) - med)))
            if iqr <= 0 and mad <= 0:
                continue
            low, high = (q1 - 1.5 * iqr, q3 + 1.5 * iqr) if iqr > 0 else (med - 4.5 * mad, med + 4.5 * mad)
            for index, value in enumerate(parsed):
                if value is not None and (value < low or value > high):
                    distance = abs(value - med) / (mad * 1.4826) if mad > 0 else 0
                    # Avoid flagging mild distribution tails; robust z >= 3.5, or extreme 3x-IQR fence.
                    extreme = value < q1 - 3 * iqr or value > q3 + 3 * iqr if iqr > 0 else distance >= 3.5
                    if distance >= 3.5 or extreme:
                        flag(index, "Unusual numeric value", f"{column}={value:,.2f} is far from the dataset's typical range (median {med:,.2f}).", "Medium", column, value, "robust-outlier")
            methods.add("robust-outlier")

    # Multivariate Isolation Forest when meaningful numeric data and enough rows exist.
    if total >= 25 and len(numeric_columns) >= 2:
        frame = pd.DataFrame({field: numeric_matrix[field] for field in numeric_columns})
        # Remove constant/near-constant fields before fitting.
        frame = frame.loc[:, frame.nunique(dropna=True) > 1]
        if frame.shape[1] >= 2:
            try:
                pipeline = make_pipeline(SimpleImputer(strategy="median"), RobustScaler(), IsolationForest(n_estimators=200, contamination="auto", random_state=42))
                prediction = pipeline.fit_predict(frame)
                score_model = pipeline[-1]
                decision = score_model.decision_function(pipeline[1].transform(pipeline[0].transform(frame)))
                cutoff = float(np.quantile(decision, 0.03))
                for index, (pred, score) in enumerate(zip(prediction, decision)):
                    if pred == -1 and score <= cutoff:
                        flag(index, "Multivariate pattern anomaly", "The combination of numeric fields differs from the dataset's learned baseline. Review the full record; this is not proof of fraud.", "Medium", method="isolation-forest")
                methods.add("isolation-forest")
            except Exception:
                # Deterministic rule checks remain available if ML fitting is not possible.
                pass

    flagged_indices = sorted(findings)
    flagged_count = len(flagged_indices)
    by_category: dict[str, Counter] = defaultdict(Counter)
    for index, row in enumerate(rows):
        label = str(row.get(category, "Uncategorised")).strip() if category else "All records"
        label = label or "Uncategorised"
        by_category[label]["total"] += 1
        if index in findings:
            by_category[label]["flagged"] += 1
    category_rows = []
    for name, counts in sorted(by_category.items(), key=lambda pair: pair[1]["flagged"], reverse=True):
        total_count, flagged = counts["total"], counts["flagged"]
        category_rows.append({"name": name, "total": total_count, "flagged": flagged, "normal": total_count - flagged, "rate": round(flagged / total_count * 100, 2) if total_count else 0})

    anomalies = []
    for index in flagged_indices:
        finding = findings[index]
        row = rows[index]
        value = row.get(amount) if amount else finding.get("value")
        category_value = row.get(category) if category else None
        anomalies.append({
            "id": f"anom-{payload.get('id', 'dataset')}-{index}",
            "rowIndex": index,
            "title": finding["title"],
            "detail": " ".join(finding["reasons"]),
            "severity": finding["severity"],
            "amount": _number(value),
            "category": str(category_value) if category_value is not None else None,
            "field": ", ".join(finding["fields"]) or None,
            "value": finding.get("value"),
            "method": finding["method"],
            "reasons": finding["reasons"],
        })

    notes = []
    if total < 8:
        notes.append("Fewer than 8 rows: statistical outlier checks are limited; only applicable record-level rules were evaluated.")
    if not numeric_columns:
        notes.append("No suitable numeric columns were found for statistical anomaly checks.")
    if not invoice_no:
        notes.append("Invoice duplicate checks were not run because no invoice-number column was mapped or detected.")
    if not vendor:
        notes.append("Vendor baseline checks were not run because no vendor/supplier column was mapped or detected.")
    elif history_rows:
        notes.append(f"Vendor/invoice comparisons included {len(history_rows)} historical row(s) from earlier uploads of the same dataset type.")
    else:
        notes.append("No earlier uploads of this dataset type were available as a historical vendor/invoice baseline.")
    notes.append("Anomalies are review signals, not proof of fraud. Review source documents and business context before taking action.")

    return {
        "status": "completed",
        "datasetId": payload.get("id"),
        "workspaceId": payload.get("workspaceId"),
        "totalRecords": total,
        "anomalyCount": flagged_count,
        "normalCount": total - flagged_count,
        "anomalyRate": round(flagged_count / total * 100, 2) if total else 0,
        "engine": "+".join(sorted(methods)) if methods else "structural-rules",
        "anomalies": anomalies[:500],
        "byCategory": category_rows[:30],
        "notes": notes,
    }
