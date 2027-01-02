"""
Daily pipeline entry point:  python pipeline/build_data.py

1. Download ~10 years of daily OHLCV for every unique Nifty 50/Sensex stock and Nifty index (Yahoo Finance).
2. Compute indicators, monthly stats, seasonality and relative strength.
3. Walk-forward validate and fit the logistic-regression model; predict this month.
4. Score every stock, explain the score, run the backtest.
5. Write JSON files to public/data/ (atomically — a failed run never wipes good data).
"""
from __future__ import annotations

import json
import logging
import math
import shutil
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))

import backtest  # noqa: E402
import config  # noqa: E402
import daily_report  # noqa: E402
import model as mdl  # noqa: E402
from features import (business_days_in_month, build_samples, index_features,  # noqa: E402
                      z_lines)
from fetch import download_all  # noqa: E402
from indicators import add_indicators, trend_label  # noqa: E402
from monthly import expanding_features, histogram, month_table, seasonality, summary  # noqa: E402
from scoring import compute_score  # noqa: E402
from trade_plan import make_plan  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("build")
IST = timezone(timedelta(hours=5, minutes=30))


def slug(symbol: str) -> str:
    """File/URL-safe name, e.g. 'M&M' -> 'M_M'."""
    return "".join(ch if ch.isalnum() or ch == "-" else "_" for ch in symbol)


def clean(o, nd: int = 4):
    """Recursively convert numpy/pandas values to JSON-safe Python (NaN -> null)."""
    if isinstance(o, dict):
        return {str(k): clean(v, nd) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v, nd) for v in o]
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (float, np.floating)):
        f = float(o)
        return None if math.isnan(f) or math.isinf(f) else round(f, nd)
    if isinstance(o, (pd.Timestamp, datetime)):
        return o.strftime("%Y-%m-%d")
    if isinstance(o, pd.Period):
        return str(o)
    if o is pd.NaT:
        return None
    return o


def series_list(s: pd.Series, nd: int = 2) -> list:
    return [None if pd.isna(v) else round(float(v), nd) for v in s.values]


def publish_files(tmp: Path, out: Path) -> None:
    """Move freshly built files into public/data, replacing only what was rebuilt.

    Anything else already sitting in the folder — notably live.json, written by the
    15-minute intraday check — is left untouched. Wiping the whole folder instead
    would delete the intraday file every evening, leaving the price alerts with
    nothing to read until the next morning's first check.
    """
    out.mkdir(parents=True, exist_ok=True)
    (out / "stocks").mkdir(exist_ok=True)
    for f in sorted((tmp / "stocks").glob("*.json")):
        shutil.copy2(f, out / "stocks" / f.name)
    for f in sorted(tmp.glob("*.json")):
        shutil.copy2(f, out / f.name)
    keep = {f.name for f in (tmp / "stocks").glob("*.json")}
    for stale in (out / "stocks").glob("*.json"):
        if stale.name not in keep:
            stale.unlink()


def main() -> int:
    t0 = time.time()
    now_utc = datetime.now(timezone.utc)
    target_period = pd.Period(now_utc.astimezone(IST).date(), "M")

    # ---------------------------------------------------------------- 1. Download
    meta_by_yahoo = {
        symbol + config.YAHOO_SUFFIX: (symbol, name, sector, indices)
        for symbol, name, sector, indices in config.ticker_universe()
    }
    tickers = list(meta_by_yahoo) + [config.INDEX_TICKER]
    data, failed = download_all(tickers)
    if config.INDEX_TICKER not in data:
        log.error("Nifty 50 index download failed — keeping previous data.")
        return 1
    ok_stocks = [t for t in meta_by_yahoo if t in data]
    if len(ok_stocks) < 0.8 * len(meta_by_yahoo):
        log.error("Only %d/%d stocks downloaded — keeping previous data.", len(ok_stocks), len(meta_by_yahoo))
        return 1
    log.info("Downloaded %d stocks + index (%d failed)", len(ok_stocks), len(failed))

    idx_df = add_indicators(data[config.INDEX_TICKER], None)
    idx_feat = index_features(idx_df)
    idx_mt = month_table(idx_df)
    latest_period = idx_df.index[-1].to_period("M")
    # If a new month has begun but has no trading data yet, forecast the whole new month.
    pre_month = latest_period < target_period
    if latest_period > target_period:
        target_period = latest_period

    # ---------------------------------------------------------------- 2. Per-stock features
    per_stock = {}
    all_samples = []
    for yt in ok_stocks:
        sym, name, sector, indices = meta_by_yahoo[yt]
        try:
            ind = add_indicators(data[yt], idx_df["Close"])
            mt = month_table(ind)
            complete = mt[(mt.index < target_period) & (mt["n_days"] >= 10)]
            periods = mt.index.union(pd.PeriodIndex([target_period]))
            exp = expanding_features(complete, periods)
            smp = build_samples(sym, ind, mt, exp, idx_feat, target_period)
            if smp.empty:
                raise ValueError("no usable samples")
            per_stock[sym] = dict(name=name, sector=sector, indices=indices, ind=ind, mt=mt,
                                  complete=complete, exp=exp, smp=smp)
            all_samples.append(smp)
        except Exception as exc:
            log.warning("Skipping %s: %s", sym, exc)
            failed.append(yt)
    samples = pd.concat(all_samples)
    samples.index.name = "date"
    log.info("Samples: %d rows across %d stocks", len(samples), len(per_stock))

    # ---------------------------------------------------------------- 3. Model
    oos = mdl.walk_forward(samples, config.WALK_FORWARD_MONTHS)
    scorecard = mdl.metrics(oos)
    final = mdl.fit_final(samples)
    coefs = mdl.coefficients(final)

    # Live rows: each stock's latest day (or a start-of-month row in pre-month mode).
    live_rows = []
    for sym, st in per_stock.items():
        row = st["smp"].iloc[[-1]].copy()
        if pre_month:
            row["period"] = target_period
            row["mtd"] = 0.0
            row["days_left"] = business_days_in_month(target_period)
            row["days_left_frac"] = row["days_left"] / 21.0
            row["idx_mtd"] = 0.0
            for col in ["hist_pct_up", "hist_pct_down", "hist_avg_range", "hist_n", "seas_avg", "seas_n"]:
                row[col] = st["exp"].loc[target_period, col]
        zu, zd = z_lines(row["mtd"].values, row["days_left"].values, row["vol20"].values)
        row["z_up"], row["z_down"] = zu, zd
        live_rows.append(row)
    live = pd.concat(live_rows)
    live[["p_down", "p_flat", "p_up"]] = mdl.predict(final, live)

    # ---------------------------------------------------------------- 4. Score + outputs
    month_num = target_period.month
    summary_rows, stock_files = [], {}
    for _, r in live.iterrows():
        sym = r["symbol"]
        st = per_stock[sym]
        ind, complete = st["ind"], st["complete"]
        last = ind.iloc[-1]
        prev_close = ind["Close"].iloc[-2] if len(ind) > 1 else np.nan
        seas = seasonality(complete, month_num)
        hist = summary(complete)
        d = r.to_dict()
        d["month"] = month_num
        d["seas_pct_up"] = seas["pct_up"]
        sc = compute_score(d)
        drv = mdl.drivers(final, live[live["symbol"] == sym])
        trend = trend_label(last)
        plan = make_plan(sc["label"], last["Close"], last["atr14"], int(r["days_left"]))

        row = {
            "symbol": sym, "slug": slug(sym), "name": st["name"], "sector": st["sector"],
            "indices": list(st["indices"]),
            "price": last["Close"], "change_1d": last["Close"] / prev_close - 1,
            "mtd": r["mtd"], "p_up": r["p_up"], "p_down": r["p_down"], "p_flat": r["p_flat"],
            "p_move": r["p_up"] + r["p_down"], "score": sc["score"], "label": sc["label"],
            "confidence": sc["confidence"], "confidence_label": sc["confidence_label"],
            "rsi": last["rsi14"], "adx": last["adx"], "trend": trend,
            "rs_1m": last["rs_1m"], "rs_3m": last["rs_3m"], "rs_6m": last["rs_6m"],
            "dist_high52": last["dist_high52"], "dist_low52": last["dist_low52"],
            "hist_pct_up": hist["pct_up"], "hist_pct_down": hist["pct_down"],
            "spark": series_list(ind["Close"].iloc[-30:]),
            "top_factor": sc["factors"][0]["title"] if sc["factors"] else None,
            "trade_plan": plan,
        }
        summary_rows.append(row)

        chart = ind.iloc[-config.CHART_DAYS:]
        stock_files[slug(sym)] = {
            **{k: row[k] for k in ("symbol", "slug", "name", "sector", "indices", "price", "change_1d", "mtd",
                                   "p_up", "p_down", "p_flat", "p_move", "trend")},
            "as_of": ind.index[-1],
            "signal": sc,
            "trade_plan": plan,
            "model_drivers": drv,
            "indicators": {
                "rsi14": last["rsi14"], "macd": last["macd"], "macd_signal": last["macd_signal"],
                "macd_hist": last["macd_hist"], "sma20": last["sma20"], "sma50": last["sma50"],
                "sma200": last["sma200"], "bb_up": last["bb_up"], "bb_low": last["bb_low"],
                "bb_pctb": last["bb_pctb"], "atr14": last["atr14"], "atr_pct": last["atr_pct"],
                "adx": last["adx"], "plus_di": last["plus_di"], "minus_di": last["minus_di"],
                "vol_ratio": last["vol_ratio"], "high52": last["high52"], "low52": last["low52"],
                "dist_high52": last["dist_high52"], "dist_low52": last["dist_low52"],
                "days_left": int(r["days_left"]),
            },
            "relative_strength": {"1m": last["rs_1m"], "3m": last["rs_3m"], "6m": last["rs_6m"],
                                  "ret_1m": last["ret_1m"], "ret_3m": last["ret_3m"], "ret_6m": last["ret_6m"]},
            "monthly": {**hist, "histogram": histogram(complete["ret"]),
                        "recent": [{"month": str(p), "ret": v} for p, v in complete["ret"].iloc[-24:].items()]},
            "seasonality": seas,
            "chart": {
                "dates": [d.strftime("%Y-%m-%d") for d in chart.index],
                "open": series_list(chart["Open"]), "high": series_list(chart["High"]),
                "low": series_list(chart["Low"]), "close": series_list(chart["Close"]),
                "volume": [int(v) for v in chart["Volume"].fillna(0).values],
                "sma20": series_list(chart["sma20"]), "sma50": series_list(chart["sma50"]),
                "sma200": series_list(chart["sma200"]), "bb_up": series_list(chart["bb_up"]),
                "bb_low": series_list(chart["bb_low"]), "rsi": series_list(chart["rsi14"]),
                "macd": series_list(chart["macd"], 3), "macd_signal": series_list(chart["macd_signal"], 3),
                "macd_hist": series_list(chart["macd_hist"], 3),
            },
        }

    summary_rows.sort(key=lambda x: -x["score"])
    bt = backtest.run(oos, idx_mt, {sym: st["ind"] for sym, st in per_stock.items()})

    il = idx_df.iloc[-1]
    idx_first = idx_df[idx_df.index.to_period("M") == target_period]["Close"]
    idx_complete = idx_mt[(idx_mt.index < target_period)]
    labels = [r["label"] for r in summary_rows]
    meta = {
        "generated_at": now_utc.isoformat(timespec="seconds"),
        "data_as_of": idx_df.index[-1],
        "target_month": str(target_period),
        "pre_month_forecast": bool(pre_month),
        "trading_days_left": int(live["days_left"].median()),
        "threshold": config.MOVE_THRESHOLD,
        "universe": len(meta_by_yahoo),
        "analysed": len(per_stock),
        "failed": sorted({t.replace(config.YAHOO_SUFFIX, "") for t in failed}),
        "history_years": config.HISTORY_YEARS,
        "market": {
            "close": il["Close"], "change_1d": il["Close"] / idx_df["Close"].iloc[-2] - 1,
            "mtd": (il["Close"] / idx_first.iloc[0] - 1) if len(idx_first) else 0.0,
            "rsi14": il["rsi14"], "sma50": il["sma50"], "sma200": il["sma200"],
            "trend": trend_label(il), "ret_1m": il["ret_1m"], "ret_3m": il["ret_3m"],
            "dist_high52": il["dist_high52"],
            "seasonality": seasonality(idx_complete, month_num),
            "breadth_above_50dma": int(sum(1 for s in per_stock.values() if s["ind"]["Close"].iloc[-1] > s["ind"]["sma50"].iloc[-1])),
            "counts": {lab: labels.count(lab) for lab in ("Strong Bullish", "Bullish", "Neutral", "Bearish", "Strong Bearish")},
        },
        "model": {"type": "Multinomial logistic regression (scikit-learn), pooled across stocks",
                  "n_training_rows": int(samples["y"].notna().sum()),
                  "scorecard": scorecard, "coefficients": coefs,
                  "score_weights": config.SCORE_WEIGHTS},
        "trade_plan_settings": config.TRADE_PLAN,
        "runtime_seconds": round(time.time() - t0, 1),
    }

    # ------------------------------------------------- 5. Publish (keep live.json)
    out = config.OUTPUT_DIR
    tmp = Path(tempfile.mkdtemp(prefix="nifty-data-"))
    (tmp / "stocks").mkdir()
    (tmp / "meta.json").write_text(json.dumps(clean(meta), separators=(",", ":")))
    (tmp / "summary.json").write_text(json.dumps(clean({"stocks": summary_rows}), separators=(",", ":")))
    (tmp / "universes.json").write_text(json.dumps(clean(config.universe_symbols()), separators=(",", ":")))
    (tmp / "backtest.json").write_text(json.dumps(clean(bt), separators=(",", ":")))
    for s, payload in stock_files.items():
        (tmp / "stocks" / f"{s}.json").write_text(json.dumps(clean(payload), separators=(",", ":")))
    publish_files(tmp, out)
    shutil.rmtree(tmp, ignore_errors=True)
    log.info("Wrote %d stock files to %s in %.0fs", len(stock_files), out, time.time() - t0)

    # Send daily report email (no-op when RESEND_API_KEY is not set)
    daily_report.send_daily_report(clean(meta), clean({"stocks": summary_rows})["stocks"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
