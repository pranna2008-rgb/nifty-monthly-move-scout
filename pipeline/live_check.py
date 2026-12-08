"""
Frequent intraday check during NSE market hours:  python pipeline/live_check.py

Reads the day's fixed trade plans (written by build_data.py after the previous close),
downloads free 15-minute bars from Yahoo Finance and writes public/data/live.json with:
  * the latest price and day change for every stock, and
  * for each Bullish / Strong Bullish stock, whether price is near/retesting its entry,
    in the buy zone, or has touched the stop, Target 1 or Target 2 since the plan was set.

A retest means a 15-minute close was above the entry earlier, then a later close returned
to the entry zone. "Near entry" means price is no more than 0.25×ATR above the entry.
These are mechanical observations, not buy confirmations or recommendations.

Scores and levels are NOT recalculated here — they stay fixed for the day so alerts
compare against steady levels. The website only reads live.json and decides which
of these flags it has already notified the visitor about.

Safe to run any time: if there is no new trading data since the last run (weekend,
NSE holiday, after the close) the file is left unchanged so nothing gets committed.
"""
from __future__ import annotations

import json
import logging
import os
import sys
import tempfile
from datetime import datetime, time as dtime, timedelta, timezone
from pathlib import Path

import pandas as pd
import yfinance as yf

sys.path.insert(0, str(Path(__file__).resolve().parent))

import config  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("live")
IST = timezone(timedelta(hours=5, minutes=30))
MARKET_OPEN, MARKET_CLOSE = dtime(9, 15), dtime(15, 30)
LIVE_FILE = "live.json"


def _iso(ts: pd.Timestamp | None) -> str | None:
    return None if ts is None else ts.tz_convert(IST).isoformat(timespec="minutes")


def level_status(plan: dict, bars: pd.DataFrame) -> dict:
    """Compare intraday bars (after the plan date) with a stock's fixed levels.

    bars: DataFrame with High / Low / Close, tz-aware DatetimeIndex, oldest first.
    Returns current flags plus the first time each level was touched (IST, or None)."""
    last = float(bars["Close"].iloc[-1])

    def first_touch(mask: pd.Series) -> pd.Timestamp | None:
        hits = mask[mask]
        return hits.index[0] if len(hits) else None

    stop_at = first_touch(bars["Low"] <= plan["stop"])
    t1_at = first_touch(bars["High"] >= plan["target1"])
    t2_at = first_touch(bars["High"] >= plan["target2"])
    in_zone = plan["entry_zone_low"] <= last <= plan["entry"] and stop_at is None

    closes = bars["Close"]
    # The current bar cannot be its own "earlier close above entry" evidence.
    above_before = (closes > plan["entry"]).cummax().shift(fill_value=False)
    retest_bars = closes.between(plan["entry_zone_low"], plan["entry"]) & above_before
    retest_at = first_touch(retest_bars)
    entry_retest = bool(in_zone and above_before.iloc[-1])
    near_entry = bool(
        stop_at is None and plan["entry"] < last <= plan["entry"] + 0.25 * plan["atr"]
    )
    return {
        "in_buy_zone": bool(in_zone),
        "entry_retest": entry_retest,
        "entry_retest_at": _iso(retest_at),
        "near_entry": near_entry,
        "stop_hit": stop_at is not None,
        "target1_hit": t1_at is not None,
        "target2_hit": t2_at is not None,
        "stop_hit_at": _iso(stop_at),
        "target1_hit_at": _iso(t1_at),
        "target2_hit_at": _iso(t2_at),
        "high_since_plan": float(bars["High"].max()),
        "low_since_plan": float(bars["Low"].min()),
    }


def _bars_for(raw: pd.DataFrame, ticker: str) -> pd.DataFrame | None:
    try:
        df = raw[ticker] if isinstance(raw.columns, pd.MultiIndex) else raw
        df = df[["High", "Low", "Close"]].dropna(subset=["Close"])
        df = df[df["Close"] > 0]
    except Exception:
        return None
    if df.empty:
        return None
    idx = pd.to_datetime(df.index)
    df.index = idx.tz_localize("UTC").tz_convert(IST) if idx.tz is None else idx.tz_convert(IST)
    return df.sort_index()


def _day_change(df: pd.DataFrame) -> float | None:
    """Latest price vs the previous trading day's last 15-minute close."""
    dates = df.index.date
    prev = df[dates < dates[-1]]
    if prev.empty:
        return None
    return float(df["Close"].iloc[-1]) / float(prev["Close"].iloc[-1]) - 1


def main() -> int:
    out = config.OUTPUT_DIR
    try:
        meta = json.loads((out / "meta.json").read_text())
        stocks = json.loads((out / "summary.json").read_text())["stocks"]
    except Exception as exc:
        log.error("Daily data missing (%s) — run build_data.py first.", exc)
        return 1
    plan_date = pd.Timestamp(meta["data_as_of"]).date()

    yahoo = {s["symbol"] + config.YAHOO_SUFFIX: s for s in stocks}
    tickers = list(yahoo) + [config.INDEX_TICKER]
    try:
        raw = yf.download(tickers, period="5d", interval="15m", auto_adjust=True,
                          group_by="ticker", threads=True, progress=False)
    except Exception as exc:
        log.error("Intraday download failed (%s) — keeping previous live data.", exc)
        return 0

    rows, last_bar = [], None
    for yt, s in yahoo.items():
        df = _bars_for(raw, yt)
        if df is None:
            continue
        after = df[df.index.date > plan_date]   # trading since the plan was set
        row = {
            "symbol": s["symbol"], "slug": s["slug"],
            "price": round(float(df["Close"].iloc[-1]), 2),
            "change_1d": _day_change(df),
            "bar_time": _iso(df.index[-1]),
            "plan": None,
        }
        if not after.empty:
            last_bar = max(last_bar, after.index[-1]) if last_bar is not None else after.index[-1]
            if s.get("trade_plan"):
                tp = s["trade_plan"]
                row["plan"] = {**level_status(tp, after),
                               "levels": {k: tp[k] for k in ("entry", "entry_zone_low", "stop", "target1", "target2")}}
        rows.append(row)

    if last_bar is None:
        log.info("No trading since the plan date %s — nothing to update.", plan_date)
        return 0

    prev_path = out / LIVE_FILE
    if prev_path.exists():
        try:
            prev = json.loads(prev_path.read_text())
            if prev.get("plan_date") == str(plan_date) and prev.get("last_bar") == _iso(last_bar):
                log.info("No new bars since %s — leaving live.json unchanged.", prev["last_bar"])
                return 0
        except Exception:
            pass

    now = datetime.now(IST)
    idx = _bars_for(raw, config.INDEX_TICKER)
    market_open = (now.weekday() < 5 and last_bar.date() == now.date()
                   and MARKET_OPEN <= now.time() <= MARKET_CLOSE)
    payload = {
        "checked_at": now.isoformat(timespec="minutes"),
        "plan_date": str(plan_date),
        "last_bar": _iso(last_bar),
        "market_open": market_open,
        "nifty": None if idx is None else {"price": round(float(idx["Close"].iloc[-1]), 2),
                                           "change_1d": _day_change(idx)},
        "stocks": rows,
    }

    def rnd(o):
        if isinstance(o, dict):
            return {k: rnd(v) for k, v in o.items()}
        if isinstance(o, list):
            return [rnd(v) for v in o]
        return round(o, 4) if isinstance(o, float) else o

    fd, tmp = tempfile.mkstemp(dir=out, suffix=".tmp")
    with os.fdopen(fd, "w") as f:
        json.dump(rnd(payload), f, separators=(",", ":"))
    os.replace(tmp, prev_path)   # atomic: a crash never leaves a half-written file
    n_plans = sum(1 for r in rows if r["plan"])
    log.info("Wrote live.json: %d prices, %d plan checks, last bar %s", len(rows), n_plans, payload["last_bar"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
