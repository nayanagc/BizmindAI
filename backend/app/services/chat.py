from __future__ import annotations

import re
from datetime import datetime
from typing import Any

import pandas as pd

_FAST_GREETING_RE = re.compile(
    r"^(?:hi|hello|hey|hiya|good morning|good afternoon|good evening|"
    r"thanks|thank you|thank you so much|how are you)(?: there)?[.!?,\s]*$",
    re.IGNORECASE,
)
_FAST_HELP_RE = re.compile(
    r"^(?:what can you do|how can you help|what do you do|help|show help)[.!?\s]*$",
    re.IGNORECASE,
)
_FAST_DATA_PATTERNS = (
    re.compile(r"\b(columns|fields|headers)\b", re.I),
    re.compile(r"\bhow many (rows|records|entries)\b", re.I),
    re.compile(r"\b(item|product)\b.*\b(sold|sales|sale)\b.*\b(most|highest|top)\b|\b(which|what)\b.*\b(item|product)\b.*\b(sold|sales|sale)\b", re.I),
    re.compile(r"\b(sales percentage|percentage sold|sold percentage)\b", re.I),
    re.compile(r"\bstudent\b.*\b(highest|top|most)\b.*\b(percentage|marks|score)\b|\b(student|marks|score)\b.*\bpercentage\b", re.I),
    re.compile(r"\b(disease|patient|case)\b.*\b(more|most|highest|top|percentage|share)\b|\b(more|most|highest)\b.*\b(cases|disease)\b", re.I),
    re.compile(r"\b(transaction|payment|money|amount|bank)\b.*\b(most|highest|largest|biggest|maximum)\b|\b(most|highest|largest|biggest)\b.*\b(transaction|payment|money|amount|bank)\b", re.I),
    re.compile(r"\b(remaining stock|stock left|stock balance|how much stock|inventory balance)\b", re.I),
    re.compile(r"\b(weather|climate|condition)\b.*\b(place|city|location)\b|\b(place|city|location)\b.*\b(weather|climate|condition)\b", re.I),
    re.compile(r"\b(which|what)\b.*\b(highest|most|top|maximum|greatest|best)\b", re.I),
    re.compile(r"\b(total|sum)\b.*\b(sales|revenue|expense|amount|quantity|stock)\b", re.I),
)

def classify_fast_path(question: str) -> str | None:
    """Classify requests that should not incur a generative-model round trip."""
    text = re.sub(r"\s+", " ", str(question or "").strip())
    if not text:
        return None
    if _FAST_GREETING_RE.fullmatch(text):
        return "greeting"
    if _FAST_HELP_RE.fullmatch(text):
        return "help"
    if any(pattern.search(text) for pattern in _FAST_DATA_PATTERNS):
        return "calculation"
    return None


def norm(value: Any) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[_-]+", " ", str(value or "").strip().lower()))


def number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        text = str(value).strip()
        if not text:
            return None
        negative = text.startswith("(") and text.endswith(")")
        parsed = float(re.sub(r"[₹$€£,%\s()]", "", text).replace(",", ""))
        return -parsed if negative else parsed
    except (ValueError, TypeError):
        return None


def find_field(columns: list[str], patterns: list[str]) -> str | None:
    for pattern in patterns:
        for col in columns:
            if re.search(pattern, norm(col)):
                return col
    return None


def parse_date(text: str) -> str | None:
    iso = re.search(r"\b(20\d{2})-(\d{1,2})-(\d{1,2})\b", text)
    if iso:
        return f"{int(iso.group(1)):04d}-{int(iso.group(2)):02d}-{int(iso.group(3)):02d}"
    dmy = re.search(r"\b(\d{1,2})[/.\-](\d{1,2})[/.\-](20\d{2})\b", text)
    if dmy:
        return f"{int(dmy.group(3)):04d}-{int(dmy.group(2)):02d}-{int(dmy.group(1)):02d}"
    named = re.search(r"\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)[,\s-]+(20\d{2})\b", text, re.I)
    if not named:
        named = re.search(r"\b([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?[,\s-]+(20\d{2})\b", text, re.I)
        if named:
            month, day, year = named.group(1), named.group(2), named.group(3)
        else:
            return None
    else:
        day, month, year = named.group(1), named.group(2), named.group(3)
    try:
        return datetime.strptime(f"{day} {month} {year}", "%d %B %Y").date().isoformat()
    except ValueError:
        try:
            return datetime.strptime(f"{day} {month[:3]} {year}", "%d %b %Y").date().isoformat()
        except ValueError:
            return None


def _date_value(value: Any) -> str | None:
    text = str(value or "").strip()
    if not text:
        return None
    # Preserve ISO dates exactly; day-first parsing is only the fallback for Indian D/M/Y files.
    iso = re.match(r"^(20\d{2})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$", text)
    if iso:
        try:
            return datetime(int(iso.group(1)), int(iso.group(2)), int(iso.group(3))).date().isoformat()
        except ValueError:
            return None
    date_part = text.split("T", 1)[0].split(" ", 1)[0]
    for pattern in ("%d/%m/%Y", "%d-%m-%Y", "%d.%m.%Y", "%d/%m/%y", "%d-%m-%y", "%d %b %Y", "%d %B %Y"):
        try:
            return datetime.strptime(date_part, pattern).date().isoformat()
        except ValueError:
            continue
    try:
        parsed = pd.to_datetime(text, errors="coerce", dayfirst=True)
        return parsed.date().isoformat() if pd.notna(parsed) else None
    except (TypeError, ValueError):
        return None


def date_filter(rows: list[dict[str, Any]], date_field: str | None, requested_date: str) -> list[dict[str, Any]]:
    if not date_field:
        return rows
    return [row for row in rows if _date_value(row.get(date_field)) == requested_date]


def calculate(payload: dict[str, Any]) -> dict[str, Any]:
    question = str(payload.get("question") or "").strip()
    q = norm(question)
    datasets = [d for d in payload.get("datasets", []) if d.get("rows")]
    requested_date = parse_date(question)
    active_id = payload.get("activeDatasetId")

    candidates = datasets
    if requested_date:
        # Prefer a dataset uploaded for the requested calendar date. If none exists,
        # also allow a date inside a larger-period file when its mapped date column matches.
        report_date_matches = [d for d in datasets if d.get("reportDate") == requested_date]
        if report_date_matches:
            candidates = report_date_matches
        else:
            internal_date_matches = []
            for candidate in datasets:
                candidate_rows = candidate.get("rows") or []
                candidate_columns = list(candidate_rows[0].keys()) if candidate_rows else []
                candidate_mappings = candidate.get("columnMappings") or {}
                candidate_date = candidate_mappings.get("date") or find_field(candidate_columns, [r"date|timestamp"])
                if candidate_date and date_filter(candidate_rows, candidate_date, requested_date):
                    internal_date_matches.append(candidate)
            candidates = internal_date_matches
        if not candidates:
            available = sorted({d.get("reportDate") for d in datasets if d.get("reportDate")}, reverse=True)
            return {"ok": True, "answer": f"I could not find an uploaded dataset or date-column records for {requested_date}. I will not invent a result. Available report dates: {', '.join(available[:10]) or 'none'}.", "sourceDatasetId": None, "sourceDate": requested_date, "steps": ["Parsed the requested date", "Checked calendar uploads and mapped date columns"]}

    def score(dataset: dict[str, Any]) -> int:
        s = 10 if dataset.get("id") == active_id else 0
        for token in [dataset.get("datasetType"), dataset.get("fileName"), dataset.get("description")]:
            if token and norm(token) in q:
                s += 30
        values = []
        rows_for_score = dataset.get("rows", [])
        for row in rows_for_score[:30]:
            values.extend(str(v) for v in row.values() if v is not None)
        if any(norm(value) and norm(value) in q for value in values):
            s += 5
        mappings = dataset.get("columnMappings") or {}
        dataset_hint = norm(" ".join(str(value or "") for value in (dataset.get("datasetType"), dataset.get("description"), dataset.get("categoryColumn"))))
        if re.search(r"student|school|marks|score|exam", q) and ("student" in dataset_hint or mappings.get("subjectColumns")):
            s += 60
        if re.search(r"item|product|stock|inventory|sold|sales", q) and ("inventory" in dataset_hint or mappings.get("quantitySold") or mappings.get("remainingQuantity")):
            s += 60
        if re.search(r"disease|hospital|patient|cases", q) and ("disease" in dataset_hint or "hospital" in dataset_hint):
            s += 60
        if re.search(r"weather|whether|climate|location|place", q) and (mappings.get("weather") or "weather" in dataset_hint):
            s += 60
        if re.search(r"bank|transaction|debit|credit|payment", q) and ("bank" in dataset_hint or mappings.get("debit") or mappings.get("credit")):
            s += 60
        return s

    if not candidates:
        return {"ok": True, "answer": "No processed dataset is available in this workspace yet. Upload a CSV or Excel file first.", "sourceDatasetId": None, "sourceDate": None, "steps": ["Checked workspace datasets"]}
    dataset = sorted(candidates, key=score, reverse=True)[0]
    rows = list(dataset.get("rows") or [])
    mappings = dataset.get("columnMappings") or {}
    columns = list(rows[0].keys()) if rows else []
    category = dataset.get("categoryColumn") or mappings.get("category") or find_field(columns, [r"item|product|category|disease|student|customer|vendor|transaction|description|weather"])
    date_field = mappings.get("date") or find_field(columns, [r"date|timestamp"])
    if requested_date and date_field:
        filtered = date_filter(rows, date_field, requested_date)
        if not filtered:
            return {"ok": True, "answer": f"The dataset {dataset.get('fileName')} is uploaded for {dataset.get('reportDate')}, but no rows have {requested_date} in the mapped date column {date_field}.", "sourceDatasetId": dataset.get("id"), "sourceDate": requested_date, "steps": ["Selected the date-matched dataset", "Filtered by its date column", "Found no matching records"]}
        rows = filtered

    if not rows:
        return {"ok": True, "answer": "The selected dataset contains no usable rows after date filtering.", "sourceDatasetId": dataset.get("id"), "sourceDate": requested_date or dataset.get("reportDate"), "steps": ["Selected dataset", "Checked rows"]}

    steps = ["Understood the question and requested date", "Selected a dataset from this workspace", "Applied the mapped date filter where available", "Calculated from the selected dataset rows", "Prepared the result with its source"]
    source_date = requested_date or dataset.get("reportDate")
    if not category or category not in columns:
        return {"ok": True, "answer": f"I found {dataset.get('fileName')} with {len(rows)} rows, but there is no configured category column. Choose a category column in Upload Center to compare records.", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps[:3]}

    # Dataset mappings are preferred. Header inference is only a fallback.
    weather = mappings.get("weather") or find_field(columns, [r"weather|condition|climate"])
    location = mappings.get("location") or find_field(columns, [r"place|city|location|area|district"])
    purchased = mappings.get("quantityPurchased") or find_field(columns, [r"quantity purchased|qty purchased|purchased qty"])
    sold = mappings.get("quantitySold") or find_field(columns, [r"quantity sold|qty sold|sold qty|^sold$|^saled$"])
    remaining = mappings.get("remainingQuantity") or find_field(columns, [r"remaining|stock left|balance stock"])
    percentage = mappings.get("percentage") or find_field(columns, [r"percentage|percent|sales rate"])
    amount = mappings.get("amount") or find_field(columns, [r"amount|money|value|revenue|sales|price|debit|credit|total"])
    debit = mappings.get("debit") or find_field(columns, [r"^debit$|debit amount|withdrawal"])
    credit = mappings.get("credit") or find_field(columns, [r"^credit$|credit amount|deposit"])
    metric = mappings.get("primaryMetric") or sold or amount or percentage or find_field(columns, [r"cases|count|marks|score"])

    # Weather analytics compare condition + place combinations.
    if weather and location and (re.search(r"weather|whether|climate|condition", q) or re.search(r"place|city|location|where", q)):
        counts: dict[tuple[str, str], int] = {}
        for row in rows:
            condition, place = str(row.get(weather, "")).strip(), str(row.get(location, "")).strip()
            if condition and place:
                counts[(condition, place)] = counts.get((condition, place), 0) + 1
        if counts:
            (condition, place), count = max(counts.items(), key=lambda item: item[1])
            return {"ok": True, "answer": f"For {source_date or 'the selected dataset'}, the most frequent weather/place combination is **{condition}** in **{place}**, with **{count} record(s)**. Source: {dataset.get('fileName')} ({len(rows)} rows).", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}

    categories: dict[str, dict[str, float]] = {}
    for row in rows:
        label = str(row.get(category, "")).strip()
        if not label:
            continue
        entry = categories.setdefault(label, {"value": 0.0, "sold": 0.0, "purchased": 0.0, "remaining": 0.0, "count": 0.0})
        entry["count"] += 1
        if sold:
            entry["sold"] += number(row.get(sold)) or 0.0
        if purchased:
            entry["purchased"] += number(row.get(purchased)) or 0.0
        if remaining:
            entry["remaining"] += number(row.get(remaining)) or 0.0
        if metric:
            entry["value"] += number(row.get(metric)) or 0.0
        else:
            entry["value"] += 1.0

    # Disease / case share: report the category's share of all cases for the selected date.
    if re.search(r"disease|patient|case", q) and re.search(r"percentage|percent|share|%", q) and categories:
        case_total = sum(item["value"] for item in categories.values())
        if case_total > 0:
            name, item = max(categories.items(), key=lambda pair: pair[1]["value"])
            share = item["value"] / case_total * 100
            return {"ok": True, "answer": f"**{name}** has the largest case share at **{share:.2f}%** ({item['value']:,.2f} out of {case_total:,.2f} total cases) for {source_date or 'the selected date'}. Source: {dataset.get('fileName')}.", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}

    # Ask for remaining stock.
    if re.search(r"remaining|left|stock balance", q):
        if not remaining:
            return {"ok": True, "answer": f"I could not identify a remaining-stock column in {dataset.get('fileName')}. Map it in Upload Center and ask again. Available columns: {', '.join(columns)}.", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}
        item = next((name for name in sorted(categories, key=len, reverse=True) if norm(name) in q), None)
        if item:
            value = categories[item]["remaining"]
            return {"ok": True, "answer": f"**{item}** has **{value:,.2f}** remaining in {dataset.get('fileName')} for {source_date or 'the selected date'} (column: {remaining}).", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}
        top = sorted(((name, data["remaining"]) for name, data in categories.items()), key=lambda item: item[1], reverse=True)[:8]
        lines = [f"- **{name}**: {value:,.2f}" for name, value in top]
        return {"ok": True, "answer": f"Remaining stock by {category} for {source_date or 'the selected date'}:\n" + "\n".join(lines) + f"\n\nSource: {dataset.get('fileName')} ({len(rows)} rows).", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}

    # Sales percentage = aggregated sold quantity / aggregated purchased quantity * 100.
    if re.search(r"sales? percentage|sell percentage|percentage sold|sold percentage", q) and sold and purchased:
        ranked = sorted(((name, data["sold"] / data["purchased"] * 100 if data["purchased"] else 0.0) for name, data in categories.items()), key=lambda item: item[1], reverse=True)
        if ranked:
            if re.search(r"highest|most|top|which|what", q):
                name, rate = ranked[0]
                info = categories[name]
                return {"ok": True, "answer": f"**{name}** has the highest sales percentage at **{rate:.2f}%** for {source_date or 'the selected date'}. Calculation: {info['sold']:,.2f} sold ÷ {info['purchased']:,.2f} purchased × 100. Source: {dataset.get('fileName')}.", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}

    # Student scores: average mapped subject columns (or numeric subject-like fields) per student.
    if re.search(r"student|marks|score|percentage", q):
        subject_cols = mappings.get("subjectColumns") or [col for col in columns if col != category and number(row_value := (rows[0].get(col))) is not None and not re.search(r"id|roll|phone|year|date|month", norm(col))]
        subject_cols = [col for col in subject_cols if col in columns]
        if subject_cols:
            results = []
            max_field = mappings.get("maximumMarks")
            for row in rows:
                values = [number(row.get(col)) for col in subject_cols]
                values = [value for value in values if value is not None]
                if not values:
                    continue
                if max_field:
                    # The mapping is explicitly defined as the total maximum for all selected subjects.
                    maximum_total = number(row.get(max_field))
                    rate = sum(values) / maximum_total * 100 if maximum_total and maximum_total > 0 else None
                elif all(value <= 100 for value in values):
                    # Without a total-maximum column, assume each selected subject is out of 100.
                    rate = sum(values) / (100.0 * len(values)) * 100
                else:
                    rate = sum(values) / len(values)
                if rate is None:
                    continue
                results.append((str(row.get(category, "Student")), rate, values))
            if results:
                top = max(results, key=lambda item: item[1])
                return {"ok": True, "answer": f"**{top[0]}** has the highest calculated score percentage at **{top[1]:.2f}%** across {len(top[2])} subject column(s) ({', '.join(subject_cols)}). Source: {dataset.get('fileName')}.", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}

    # Compare the actual transaction amount. Bank exports may store debits and credits in separate columns.
    if re.search(r"highest|largest|most money|maximum|biggest", q) and re.search(r"transaction|payment|money|amount|bank", q) and (amount or debit or credit):
        if mappings.get("amount") and amount:
            amount_fields = [amount]
        elif debit or credit:
            amount_fields = list(dict.fromkeys(field for field in (debit, credit) if field))
        else:
            amount_fields = [amount] if amount else []
        candidates_rows: list[tuple[int, dict[str, Any], float, str]] = []
        for index, row in enumerate(rows):
            measured = [(abs(value), value, field) for field in amount_fields if (value := number(row.get(field))) is not None]
            if measured:
                _, value, field = max(measured, key=lambda item: item[0])
                candidates_rows.append((index, row, value, field))
        if candidates_rows:
            index, row, value, amount_field = max(candidates_rows, key=lambda item: abs(item[2]))
            description_field = find_field(columns, [r"description|narration|particular|transaction|payee|merchant"])
            detail = str(row.get(description_field, row.get(category, f"row {index + 1}"))) if description_field else str(row.get(category, f"row {index + 1}"))
            direction = "debit" if amount_field == debit else "credit" if amount_field == credit else "amount"
            return {"ok": True, "answer": f"The largest transaction is **{detail}** at **₹{abs(value):,.2f}** ({direction}, row {index + 1}) in {dataset.get('fileName')} for {source_date or 'the selected date'}. Source column: {amount_field}.", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}

    # Specific category/item query.
    requested_category = next((name for name in sorted(categories, key=len, reverse=True) if norm(name) in q), None)
    if requested_category:
        item = categories[requested_category]
        if sold and re.search(r"sold|sales|sale", q):
            return {"ok": True, "answer": f"**{requested_category}** has **{item['sold']:,.2f}** sold for {source_date or 'the selected date'} (column: {sold}).", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}
        if metric:
            value = item["value"]
            return {"ok": True, "answer": f"**{requested_category}** has **{value:,.2f}** for {metric} in {dataset.get('fileName')} ({source_date or 'the selected date'}).", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}

    if categories and re.search(r"which|what|highest|most|top|maximum|greatest|best|more", q):
        chosen_metric = sold if sold and re.search(r"sold|sales|sale|item", q) else metric
        ranking = sorted(((name, data["sold"] if chosen_metric == sold else data["value"]) for name, data in categories.items()), key=lambda item: item[1], reverse=True)
        if ranking:
            name, value = ranking[0]
            measure = chosen_metric or "record count"
            return {"ok": True, "answer": f"**{name}** is highest by **{measure}** at **{value:,.2f}** for {source_date or 'the selected date'}. Source: {dataset.get('fileName')} ({len(rows)} rows).", "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}

    if re.search(r"how many rows|how many records|row count|record count", q):
        answer = f"The selected dataset contains **{len(rows):,} rows** for {source_date or 'the selected date'}."
    elif re.search(r"columns|fields|headers", q):
        answer = "The dataset columns are: " + ", ".join(columns) + "."
    else:
        answer = f"I found **{dataset.get('fileName')}** ({len(rows):,} rows) for {source_date or 'the selected date'}. I can calculate category rankings, mapped numeric totals, remaining stock and transaction comparisons. For questions that need a specific business meaning, check the saved column mapping in Upload Center."
    return {"ok": True, "answer": answer, "sourceDatasetId": dataset.get("id"), "sourceDate": source_date, "steps": steps}
