from __future__ import annotations

from typing import Any
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression


def forecast_series(rows: list[dict[str, Any]], date_column: str | None, value_column: str | None, horizon_days: int) -> dict[str, Any]:
    if not rows:
        return {"status": "insufficient_data", "message": "Upload time-stamped records before forecasting.", "observations": 0}
    columns = list(rows[0].keys())
    date_field = date_column or next((c for c in columns if "date" in c.lower() or "time" in c.lower()), None)
    value_field = value_column or next((c for c in columns if any(word in c.lower() for word in ("revenue", "sales", "amount", "income"))), None)
    if not date_field or not value_field:
        return {"status": "insufficient_data", "message": "A date column and a numeric business measure are required.", "observations": 0}
    frame = pd.DataFrame(rows)
    raw_dates = frame[date_field].astype(str).str.strip()
    parsed_dates = pd.to_datetime(raw_dates, format="%Y-%m-%d", errors="coerce")
    missing = parsed_dates.isna()
    if missing.any():
        parsed_dates.loc[missing] = pd.to_datetime(raw_dates.loc[missing], dayfirst=True, errors="coerce")
    frame["_date"] = parsed_dates
    frame["_value"] = pd.to_numeric(frame[value_field].astype(str).str.replace(r"[^0-9.-]", "", regex=True), errors="coerce")
    usable = frame.dropna(subset=["_date", "_value"]).copy()
    usable["_period"] = usable["_date"].dt.to_period("M")
    grouped = usable.groupby("_period", as_index=False)["_value"].sum().sort_values("_period")
    if grouped["_period"].nunique() < 3:
        return {"status": "insufficient_data", "message": "At least three distinct monthly periods are required. No forecast has been fabricated.", "observations": int(grouped["_period"].nunique())}
    x = np.arange(len(grouped)).reshape(-1, 1)
    y = grouped["_value"].to_numpy(dtype=float)
    model = LinearRegression().fit(x, y)
    fitted = model.predict(x)
    residual_std = float(np.std(y - fitted, ddof=1)) if len(y) > 2 else 0.0
    periods_ahead = max(1, int(np.ceil(horizon_days / 30)))
    future_x = np.arange(len(grouped), len(grouped) + periods_ahead).reshape(-1, 1)
    predictions = model.predict(future_x)
    last_period = grouped["_period"].iloc[-1]
    points = []
    for idx, prediction in enumerate(predictions, start=1):
        period = last_period + idx
        date = period.to_timestamp(how="end").normalize()
        spread = residual_std * (1 + idx * 0.25)
        points.append({"date": date.date().isoformat(), "predicted": round(max(0.0, float(prediction)), 2), "lower": round(max(0.0, float(prediction - spread)), 2), "upper": round(max(0.0, float(prediction + spread)), 2)})
    historical = [{"date": period.to_timestamp(how="end").date().isoformat(), "actual": round(float(value), 2)} for period, value in zip(grouped["_period"], grouped["_value"])]
    return {"status": "completed", "method": "monthly linear-trend baseline", "observations": int(len(grouped)), "dateColumn": date_field, "valueColumn": value_field, "historical": historical, "forecast": points, "disclaimer": "Baseline projection, not a guaranteed outcome. It assumes a simple monthly trend and does not model seasonality; validate business context before decisions."}
