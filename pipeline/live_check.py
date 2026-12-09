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

Volume-confirmation email alerts:
  When a stock is retesting its entry AND the latest 15-min bar volume is >=
  VOLUME_SURGE_RATIO × the stock's average 15-min bar volume (prior 4 days),
  the script sends an immediate email to ALERT_EMAIL. Each retest+volume alert
  fires at most once per stock per day (deduplicated via live.json).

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
from typing import Optional

import pandas as pd
import yfinance as yf

sys.path.insert(0, str(Path(__file__).resolve().parent))

import config        # noqa: E402
import email_alerts  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("live")
IST = timezone(timedelta(hours=5, minutes=30))
MARKET_OPEN, MARKET_CLOSE = dtime(9, 15), dtime(15, 30)
LIVE_FILE = "live.json"


def _iso(ts: Optional[pd.Timestamp]) -> Optional[str]:
    return None if ts is None else ts.tz_convert(IST).isoformat(timespec="minutes")


# ---------------------------------------------------------------------------
# Volume helpers
# ---------------------------------------------------------------------------

def _volume_stats(all_bars: pd.DataFrame, today_date) -> dict:
    """Compute average 15-min bar volume and avg daily volume from prior days."""
    if "Volume" not in all_bars.columns or all_bars.empty:
        return {"avg_15min_vol": None, "avg_daily_vol": None}
    prior = all_bars[all_bars.index.date < today_date]
    if prior.empty:
        return {"avg_15min_vol": None, "avg_daily_vol": None}
    avg_15min = float(prior["Volume"].mean())
    daily_vols = prior.groupby(prior.index.date)["Volume"].sum()
    avg_daily = float(daily_vols.mean()) if not daily_vols.empty else None
    return {"avg_15min_vol": avg_15min, "avg_daily_vol": avg_daily}


def _rvol_today(all_bars: pd.DataFrame, today_date, avg_daily_vol: Optional[float]) -> Optional[float]:
    """Relative volume: today's total volume / avg daily volume."""
    if avg_daily_vol is None or avg_daily_vol <= 0:
        return None
    today_vol = all_bars[all_bars.index.date == today_date]["Volume"].sum()
    return float(today_vol) / avg_daily_vol if today_vol > 0 else None


# ---------------------------------------------------------------------------
# Level status
# ---------------------------------------------------------------------------

def level_status(plan: dict, bars: pd.DataFrame, all_bars: Optional[pd.DataFrame] = None) -> dict:
    """Compare intraday bars (after the plan date) with a stock's fixed levels.

    bars:     DataFrame with High / Low / Close / Volume, tz-aware DatetimeIndex, oldest first.
              Contains only bars AFTER the plan date.
    all_bars: Full 5-day download for this ticker (used for volume baseline).

    Returns current flags, touch times (IST), and volume confirmation data."""
    last = float(bars["Close"].iloc[-1])
    today_date = bars.index.date[-1]

    def first_touch(mask: pd.Series) -> Optional[pd.Timestamp]:
        hits = mask[mask]
        return hits.index[0] if len(hits) else None

    stop_at = first_touch(bars["Low"] <= plan["stop"])
    t1_at   = first_touch(bars["High"] >= plan["target1"])
    t2_at   = first_touch(bars["High"] >= plan["target2"])
    in_zone = plan["entry_zone_low"] <= last <= plan["entry"] and stop_at is None

    closes = bars["Close"]
    # The current bar cannot be its own "earlier close above entry" evidence.
    above_before = (closes > plan["entry"]).cummax().shift(fill_value=False)
    retest_bars  = closes.between(plan["entry_zone_low"], plan["entry"]) & above_before
    retest_at    = first_touch(retest_bars)
    entry_retest = bool(in_zone and above_before.iloc[-1])
    near_entry   = bool(
        stop_at is None and plan["entry"] < last <= plan["entry"] + 0.25 * plan["atr"]
    )

    # ---- Volume confirmation ----
    vol_stats = _volume_stats(all_bars, today_date) if all_bars is not None else {}
    avg_15min = vol_stats.get("avg_15min_vol")
    avg_daily = vol_stats.get("avg_daily_vol")

    cur_vol = None
    if all_bars is not None and "Volume" in bars.columns and not bars.empty:
        cur_vol = float(bars["Volume"].iloc[-1])

    # ---- Breakout confirmation (Step 1 of VPA retest framework) ----
    # Find the FIRST bar that closed above entry — the breakout bar.
    # It must have volume >= 1.5× average AND close in upper half of its range.
    breakout_confirmed = False
    if avg_15min and avg_15min > 0 and "Volume" in bars.columns:
        above_entry_bars = bars[bars["Close"] > plan["entry"]]
        if not above_entry_bars.empty:
            bo = above_entry_bars.iloc[0]  # first breakout bar
            bo_vol   = float(bo["Volume"])
            bo_high  = float(bo["High"])
            bo_low   = float(bo["Low"])
            bo_close = float(bo["Close"])
            bo_vol_ok   = bo_vol >= config.BREAKOUT_VOL_RATIO * avg_15min
            bo_close_ok = bo_close > (bo_high + bo_low) / 2
            breakout_confirmed = bool(bo_vol_ok and bo_close_ok)

    volume_surge_ratio = (
        round(cur_vol / avg_15min, 2) if cur_vol is not None and avg_15min and avg_15min > 0
        else None
    )
    rvol = _rvol_today(all_bars, today_date, avg_daily) if all_bars is not None else None

    # Bar quality: bar closes in upper half of its range = buyers winning that candle
    # close > (high + low) / 2  means buyers pushed price above the midpoint
    cur_high  = float(bars["High"].iloc[-1])  if not bars.empty else None
    cur_low   = float(bars["Low"].iloc[-1])   if not bars.empty else None
    cur_close = float(bars["Close"].iloc[-1]) if not bars.empty else None
    bar_is_bullish = bool(
        cur_high is not None and cur_low is not None and cur_close is not None
        and cur_close > (cur_high + cur_low) / 2
    )

    # Full VPA retest confirmation — all 3 steps must be true:
    # Step 1: Breakout bar had high volume + closed up  (breakout_confirmed)
    # Step 2: Price retested the entry zone             (entry_retest or in_zone)
    # Step 3: Retest bar has high volume + closes up    (volume_surge_ratio + bar_is_bullish)
    volume_confirmed = bool(
        breakout_confirmed
        and (entry_retest or in_zone)
        and volume_surge_ratio is not None
        and volume_surge_ratio >= config.VOLUME_SURGE_RATIO
        and bar_is_bullish
    )

    return {
        "in_buy_zone":       bool(in_zone),
        "entry_retest":      entry_retest,
        "entry_retest_at":   _iso(retest_at),
        "near_entry":        near_entry,
        "stop_hit":          stop_at is not None,
        "target1_hit":       t1_at is not None,
        "target2_hit":       t2_at is not None,
        "stop_hit_at":       _iso(stop_at),
        "target1_hit_at":    _iso(t1_at),
        "target2_hit_at":    _iso(t2_at),
        "high_since_plan":   float(bars["High"].max()),
        "low_since_plan":    float(bars["Low"].min()),
        # VPA retest framework
        "breakout_confirmed": breakout_confirmed,
        "volume_surge_ratio": volume_surge_ratio,
        "rvol_today":         round(rvol, 2) if rvol is not None else None,
        "bar_is_bullish":     bar_is_bullish,
        "volume_confirmed":   volume_confirmed,
    }


# ---------------------------------------------------------------------------
# Bar helpers
# ---------------------------------------------------------------------------

def _bars_for(raw: pd.DataFrame, ticker: str) -> Optional[pd.DataFrame]:
    try:
        df = raw[ticker] if isinstance(raw.columns, pd.MultiIndex) else raw
        cols = [c for c in ("High", "Low", "Close", "Volume") if c in df.columns]
        df = df[cols].dropna(subset=["Close"])
        df = df[df["Close"] > 0]
    except Exception:
        return None
    if df.empty:
        return None
    idx = pd.to_datetime(df.index)
    df.index = idx.tz_localize("UTC").tz_convert(IST) if idx.tz is None else idx.tz_convert(IST)
    return df.sort_index()


def _day_change(df: pd.DataFrame) -> Optional[float]:
    """Latest price vs the previous trading day's last 15-minute close."""
    dates = df.index.date
    prev  = df[dates < dates[-1]]
    if prev.empty:
        return None
    return float(df["Close"].iloc[-1]) / float(prev["Close"].iloc[-1]) - 1


# ---------------------------------------------------------------------------
# Email builders
# ---------------------------------------------------------------------------

def _fmt_price(v) -> str:
    return f"₹{v:,.2f}" if v is not None else "—"


def _fmt_pct(v) -> str:
    if v is None:
        return "—"
    return f"+{v:.1%}" if v >= 0 else f"{v:.1%}"


def _build_retest_email(alert_rows: list[dict]) -> tuple[str, str]:
    """HTML + plain text for a volume-confirmed retest alert email."""
    C_BULL = "#16a34a"
    C_BEAR = "#dc2626"
    C_MUTED = "#6b7280"
    C_BORDER = "#e5e7eb"

    rows_html = ""
    rows_text = []
    for s in alert_rows:
        p  = s["plan"]
        L  = p["levels"]
        vsr = p.get("volume_surge_ratio")
        rv  = p.get("rvol_today")
        rows_html += f"""
        <tr style="border-bottom:1px solid {C_BORDER}">
          <td style="padding:10px 12px;font-weight:700;font-size:14px">{s['symbol']}</td>
          <td style="padding:10px 12px;text-align:right">₹{s['price']:,.2f}</td>
          <td style="padding:10px 12px;text-align:right">
            {_fmt_price(L['entry_zone_low'])} – {_fmt_price(L['entry'])}
          </td>
          <td style="padding:10px 12px;text-align:right;color:{C_BEAR}">{_fmt_price(L['stop'])}</td>
          <td style="padding:10px 12px;text-align:right;color:{C_BULL}">{_fmt_price(L['target1'])}</td>
          <td style="padding:10px 12px;text-align:right;color:{C_BULL}">{_fmt_price(L['target2'])}</td>
          <td style="padding:10px 12px;text-align:right;font-weight:600;color:{C_BULL}">
            {f"{vsr:.1f}×" if vsr else "—"}
          </td>
          <td style="padding:10px 12px;text-align:right">
            {f"{rv:.2f}×" if rv else "—"}
          </td>
        </tr>"""
        rows_text.append(
            f"  {s['symbol']:<12} price {_fmt_price(s['price']):<12}"
            f" entry {_fmt_price(L['entry']):<12} stop {_fmt_price(L['stop']):<12}"
            f" T1 {_fmt_price(L['target1']):<12} T2 {_fmt_price(L['target2']):<12}"
            f" vol-surge {f'{vsr:.1f}x' if vsr else '?'}"
        )

    n = len(alert_rows)
    syms = ", ".join(s["symbol"] for s in alert_rows)
    subject = f"🚨 Volume-confirmed retest: {syms}"

    html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
<div style="max-width:800px;margin:0 auto;padding:24px 16px">

  <div style="background:#fff;border:1px solid {C_BORDER};border-radius:10px;overflow:hidden">
    <div style="background:#0f172a;padding:16px 20px">
      <h1 style="margin:0;color:#fff;font-size:18px;font-weight:700">
        🚨 Volume-Confirmed Retest Alert
      </h1>
      <p style="margin:4px 0 0;color:#94a3b8;font-size:13px">
        {n} bullish stock{"s" if n != 1 else ""} retesting the entry zone with elevated volume.
        These are mechanical signals — not buy confirmations.
      </p>
    </div>

    <div style="padding:16px 20px">
      <div style="background:#fef9c3;border:1px solid #fde047;border-radius:6px;padding:10px 14px;font-size:12px;color:#713f12;margin-bottom:16px">
        ⚡ <strong>Volume surge detected.</strong> Price has returned to the entry zone
        after trading above it, and the current 15-min bar shows unusually high volume.
        A ≥ 2% move by month-end is modelled as likely for these stocks.
        <strong>Always verify before acting. Educational only, not advice.</strong>
      </div>

      <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        <thead>
          <tr style="border-bottom:2px solid {C_BORDER};text-align:left;color:{C_MUTED}">
            <th style="padding:8px 12px">Symbol</th>
            <th style="padding:8px 12px;text-align:right">Latest</th>
            <th style="padding:8px 12px;text-align:right">Entry zone</th>
            <th style="padding:8px 12px;text-align:right">Stop</th>
            <th style="padding:8px 12px;text-align:right">Target 1</th>
            <th style="padding:8px 12px;text-align:right">Target 2</th>
            <th style="padding:8px 12px;text-align:right">Vol surge</th>
            <th style="padding:8px 12px;text-align:right">RVOL today</th>
          </tr>
        </thead>
        <tbody>{rows_html}</tbody>
      </table>
      </div>

      <div style="margin-top:16px;font-size:11px;color:{C_MUTED};border-top:1px solid {C_BORDER};padding-top:12px">
        Vol surge = current 15-min bar volume ÷ average 15-min bar volume (prior 4 days).
        RVOL today = today's cumulative volume ÷ average daily volume.<br>
        Prices via Yahoo Finance (free, delayed). Nifty 50 Monthly Mover Scanner.
        Educational only — not investment advice.
      </div>
    </div>
  </div>
</div>
</body></html>"""

    text = "\n".join([
        f"Volume-Confirmed Retest Alert — {n} stock(s)",
        "=" * 60,
        "Price retested entry zone with HIGH volume (surge >= 2x avg).",
        "",
        *rows_text,
        "",
        "Educational only — not investment advice.",
        "Nifty 50 Monthly Mover Scanner",
    ])
    return subject, html, text


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> int:
    out = config.OUTPUT_DIR
    try:
        meta   = json.loads((out / "meta.json").read_text())
        stocks = json.loads((out / "summary.json").read_text())["stocks"]
    except Exception as exc:
        log.error("Daily data missing (%s) — run build_data.py first.", exc)
        return 1
    plan_date = pd.Timestamp(meta["data_as_of"]).date()
    today_ist = pd.Timestamp.now(tz="Asia/Kolkata").date()

    yahoo = {s["symbol"] + config.YAHOO_SUFFIX: s for s in stocks}
    tickers = list(yahoo) + [config.INDEX_TICKER]
    try:
        raw = yf.download(tickers, period="5d", interval="15m", auto_adjust=True,
                          group_by="ticker", threads=True, progress=False)
    except Exception as exc:
        log.error("Intraday download failed (%s) — keeping previous live data.", exc)
        return 0

    # Load previous live.json to carry forward deduplication state
    prev_emailed: set[str] = set()
    prev_path = out / LIVE_FILE
    if prev_path.exists():
        try:
            prev_data = json.loads(prev_path.read_text())
            if prev_data.get("plan_date") == str(plan_date):
                prev_emailed = set(prev_data.get("emailed_alert_keys", []))
        except Exception:
            pass

    rows, last_bar = [], None
    pending_alert_rows = []

    for yt, s in yahoo.items():
        all_bars = _bars_for(raw, yt)   # full 5-day download for volume baseline
        if all_bars is None:
            continue
        # When the morning daily build runs after market open, plan_date == today,
        # so use >= to include today's bars; otherwise use > to skip the plan day itself.
        if plan_date >= today_ist:
            after = all_bars[all_bars.index.date >= plan_date]
        else:
            after = all_bars[all_bars.index.date > plan_date]

        row = {
            "symbol":    s["symbol"],
            "slug":      s["slug"],
            "price":     round(float(all_bars["Close"].iloc[-1]), 2),
            "change_1d": _day_change(all_bars),
            "bar_time":  _iso(all_bars.index[-1]),
            "plan":      None,
        }
        if not after.empty:
            last_bar = max(last_bar, after.index[-1]) if last_bar is not None else after.index[-1]
            if s.get("trade_plan"):
                tp  = s["trade_plan"]
                lvl = level_status(tp, after, all_bars)
                row["plan"] = {
                    **lvl,
                    "levels": {k: tp[k] for k in ("entry", "entry_zone_low", "stop", "target1", "target2")},
                }
                # Flag this row for a volume-confirmed retest email if newly triggered
                alert_key = f"{plan_date}|{s['symbol']}|retest_vol"
                if lvl["volume_confirmed"] and lvl["entry_retest"] and alert_key not in prev_emailed:
                    pending_alert_rows.append((alert_key, row))

        rows.append(row)

    if last_bar is None:
        log.info("No trading since the plan date %s — nothing to update.", plan_date)
        return 0

    # Check if truly new data (avoid redundant commits)
    if prev_path.exists():
        try:
            prev = json.loads(prev_path.read_text())
            if prev.get("plan_date") == str(plan_date) and prev.get("last_bar") == _iso(last_bar):
                log.info("No new bars since %s — leaving live.json unchanged.", prev["last_bar"])
                return 0
        except Exception:
            pass

    # Send immediate email alerts for new volume-confirmed retests
    new_emailed: set[str] = set(prev_emailed)
    if pending_alert_rows:
        alert_data = [row for _, row in pending_alert_rows]
        subject, html, text = _build_retest_email(alert_data)
        sent = email_alerts.send(subject, html, text)
        if sent:
            for key, _ in pending_alert_rows:
                new_emailed.add(key)
            log.info("Retest alert sent for: %s", [r["symbol"] for r in alert_data])
        else:
            log.info("Retest alert skipped (email not configured) for: %s",
                     [r["symbol"] for r in alert_data])

    now = datetime.now(IST)
    idx = _bars_for(raw, config.INDEX_TICKER)
    market_open = (now.weekday() < 5 and last_bar.date() == now.date()
                   and MARKET_OPEN <= now.time() <= MARKET_CLOSE)
    payload = {
        "checked_at":          now.isoformat(timespec="minutes"),
        "plan_date":           str(plan_date),
        "last_bar":            _iso(last_bar),
        "market_open":         market_open,
        "emailed_alert_keys":  sorted(new_emailed),  # persisted for deduplication
        "nifty": None if idx is None else {
            "price":     round(float(idx["Close"].iloc[-1]), 2),
            "change_1d": _day_change(idx),
        },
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
    os.replace(tmp, prev_path)
    n_plans = sum(1 for r in rows if r["plan"])
    log.info("Wrote live.json: %d prices, %d plan checks, last bar %s",
             len(rows), n_plans, payload["last_bar"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
