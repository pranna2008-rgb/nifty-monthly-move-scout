"""
ATR-based trade plan (entry, stop loss, targets) for Bullish / Strong Bullish stocks,
and a simulator that checks how such plans played out in past months.

ATR(14) = the average daily high-low range, so levels adapt to each stock's volatility.
Educational only — these are mechanical levels, not recommendations.
"""
from __future__ import annotations

import math

import pandas as pd

import config

BULLISH = ("Bullish", "Strong Bullish")


def _ok(*xs) -> bool:
    return all(x is not None and not (isinstance(x, float) and math.isnan(x)) for x in xs)


def make_plan(label: str, close: float, atr: float, days_left: int,
              cfg: dict | None = None) -> dict | None:
    """Levels for a bullish stock, or None for other labels / missing data."""
    cfg = cfg or config.TRADE_PLAN
    if label not in BULLISH or not _ok(close, atr) or close <= 0 or atr <= 0:
        return None
    entry = close
    stop = entry - cfg["stop_atr"] * atr
    t1 = entry + cfg["target1_atr"] * atr
    t2 = entry + cfg["target2_atr"] * atr
    risk = entry - stop
    # Typical move left this month ~ ATR x sqrt(trading days left) (random-walk scaling).
    typical_move = atr * math.sqrt(max(int(days_left), 1))
    return {
        "entry": entry,
        "entry_zone_low": entry - cfg["entry_dip_atr"] * atr,
        "stop": stop,
        "target1": t1,
        "target2": t2,
        "atr": atr,
        "stop_pct": stop / entry - 1,
        "target1_pct": t1 / entry - 1,
        "target2_pct": t2 / entry - 1,
        "rr1": (t1 - entry) / risk,
        "rr2": (t2 - entry) / risk,
        "typical_move_left": typical_move,
        "t1_within_reach": bool(t1 - entry <= typical_move),
        "multiples": dict(cfg),
    }


def simulate(path: pd.DataFrame, entry: float, stop: float, t1: float, t2: float) -> dict:
    """Walk the trading days AFTER entry until month end.

    The plan books profit at Target 1. If one day touches both the stop and a target,
    we assume the stop hit first (conservative). Unresolved trades exit at the
    month's last close. Also records whether Target 2 was reached before the stop."""
    def first(mask) -> int | None:
        idx = [i for i, m in enumerate(mask) if m]
        return idx[0] if idx else None

    s_day = first(path["Low"] <= stop)
    t1_day = first(path["High"] >= t1)
    t2_day = first(path["High"] >= t2)
    if t1_day is not None and (s_day is None or t1_day < s_day):
        outcome, exit_px = "target1", t1
    elif s_day is not None:
        outcome, exit_px = "stop", stop
    else:
        outcome = "month_end"
        exit_px = float(path["Close"].iloc[-1]) if len(path) else entry
    risk = entry - stop
    return {
        "outcome": outcome,
        "hit_t2": t2_day is not None and (s_day is None or t2_day < s_day),
        "ret": exit_px / entry - 1,
        "r_multiple": (exit_px - entry) / risk if risk > 0 else 0.0,
    }
