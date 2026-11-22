"""
Calendar-month statistics: how often a stock moved >= +2% / <= -2% from the month's
first close, its typical monthly range, and seasonality for each calendar month.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

import config

T = config.MOVE_THRESHOLD


def month_table(df: pd.DataFrame) -> pd.DataFrame:
    """One row per calendar month: first/last close, high/low, return and range.

    Return is measured from the month's FIRST trading-day close to its LAST close.
    The first month in the data is dropped because it is usually partial.
    """
    g = df.groupby(df.index.to_period("M"))
    t = pd.DataFrame({
        "first_close": g["Close"].first(),
        "last_close": g["Close"].last(),
        "high": g["High"].max(),
        "low": g["Low"].min(),
        "n_days": g["Close"].count(),
    })
    t["ret"] = t["last_close"] / t["first_close"] - 1
    t["range"] = (t["high"] - t["low"]) / t["first_close"]
    return t.iloc[1:]


def classify(ret: float) -> int:
    """0 = down (<= -2%), 1 = within +/-2%, 2 = up (>= +2%)."""
    if ret >= T:
        return 2
    if ret <= -T:
        return 0
    return 1


def summary(complete: pd.DataFrame) -> dict:
    """Historical monthly behaviour over complete months."""
    n = len(complete)
    if n == 0:
        return {"n_months": 0, "pct_up": None, "pct_down": None, "pct_flat": None,
                "avg_range": None, "avg_abs_ret": None}
    r = complete["ret"]
    return {
        "n_months": int(n),
        "pct_up": float((r >= T).mean()),
        "pct_down": float((r <= -T).mean()),
        "pct_flat": float(((r > -T) & (r < T)).mean()),
        "avg_range": float(complete["range"].mean()),
        "avg_abs_ret": float(r.abs().mean()),
    }


def seasonality(complete: pd.DataFrame, month: int) -> dict:
    """How the stock behaved in this calendar month in previous years."""
    m = complete[complete.index.month == month]
    r = m["ret"]
    by_month = []
    for mm in range(1, 13):
        rr = complete[complete.index.month == mm]["ret"]
        by_month.append({
            "month": mm,
            "avg": float(rr.mean()) if len(rr) else None,
            "pct_pos": float((rr > 0).mean()) if len(rr) else None,
            "n": int(len(rr)),
        })
    return {
        "month": month,
        "n": int(len(r)),
        "avg": float(r.mean()) if len(r) else None,
        "median": float(r.median()) if len(r) else None,
        "pct_up": float((r >= T).mean()) if len(r) else None,
        "pct_down": float((r <= -T).mean()) if len(r) else None,
        "years": [{"year": int(p.year), "ret": float(v)} for p, v in r.items()],
        "by_month": by_month,
    }


def histogram(returns: pd.Series, step: float = 0.02, lo: float = -0.16, hi: float = 0.16) -> list[dict]:
    """Histogram of monthly returns in 2% buckets; tails are clipped into the end buckets."""
    edges = np.arange(lo, hi + step / 2, step)
    clipped = returns.clip(lo + 1e-9, hi - 1e-9)
    counts, _ = np.histogram(clipped, bins=edges)
    return [{"from": round(float(a), 4), "to": round(float(b), 4), "count": int(c)}
            for a, b, c in zip(edges[:-1], edges[1:], counts)]


def expanding_features(complete: pd.DataFrame, all_periods: pd.PeriodIndex) -> pd.DataFrame:
    """For each month p, history-based features computed ONLY from months before p
    (no look-ahead). Used both for training and for the live prediction."""
    rows = []
    for p in all_periods:
        past = complete[complete.index < p]
        same = past[past.index.month == p.month]
        if len(past) >= 12:
            r = past["ret"]
            rows.append({
                "period": p,
                "hist_pct_up": (r >= T).mean(),
                "hist_pct_down": (r <= -T).mean(),
                "hist_avg_range": past["range"].mean(),
                "hist_n": len(past),
                "seas_avg": same["ret"].mean() if len(same) else np.nan,
                "seas_n": len(same),
            })
        else:
            rows.append({"period": p, "hist_pct_up": np.nan, "hist_pct_down": np.nan,
                         "hist_avg_range": np.nan, "hist_n": len(past),
                         "seas_avg": np.nan, "seas_n": len(same)})
    return pd.DataFrame(rows).set_index("period")
