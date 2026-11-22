"""
Download daily OHLCV history from Yahoo Finance (free, no API key) via yfinance.

Failures are handled per ticker: a batch download is tried first, then each missing
ticker is retried individually. Tickers that still fail are reported, not fatal.
"""
from __future__ import annotations

import logging
import time

import pandas as pd
import yfinance as yf

import config

log = logging.getLogger(__name__)
COLS = ["Open", "High", "Low", "Close", "Volume"]


def _clean(df: pd.DataFrame | None) -> pd.DataFrame | None:
    """Keep OHLCV columns, drop empty rows, ensure a tz-naive sorted DatetimeIndex."""
    if df is None or df.empty:
        return None
    df = df.copy()
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(-1)
    missing = [c for c in COLS if c not in df.columns]
    if missing:
        return None
    df = df[COLS].dropna(subset=["Close"])
    df = df[df["Close"] > 0]
    df.index = pd.to_datetime(df.index).tz_localize(None).normalize()
    df = df[~df.index.duplicated(keep="last")].sort_index()
    # Fill any missing O/H/L with Close; missing volume with 0.
    for c in ["Open", "High", "Low"]:
        df[c] = df[c].fillna(df["Close"])
    df["Volume"] = df["Volume"].fillna(0)
    return df if len(df) else None


def _download_one(yahoo: str, period: str) -> pd.DataFrame | None:
    for attempt in range(1, config.DOWNLOAD_RETRIES + 1):
        try:
            df = yf.Ticker(yahoo).history(period=period, interval="1d", auto_adjust=True)
            df = _clean(df)
            if df is not None:
                return df
        except Exception as exc:  # network / parsing errors
            log.warning("%s attempt %d failed: %s", yahoo, attempt, exc)
        time.sleep(2 * attempt)
    return None


def download_all(yahoo_tickers: list[str]) -> tuple[dict[str, pd.DataFrame], list[str]]:
    """Return ({yahoo_ticker: DataFrame}, [failed tickers])."""
    period = f"{config.HISTORY_YEARS}y"
    out: dict[str, pd.DataFrame] = {}
    try:
        raw = yf.download(
            yahoo_tickers, period=period, interval="1d", auto_adjust=True,
            group_by="ticker", threads=True, progress=False,
        )
        for t in yahoo_tickers:
            try:
                df = _clean(raw[t]) if t in raw.columns.get_level_values(0) else None
            except Exception:
                df = None
            if df is not None:
                out[t] = df
    except Exception as exc:
        log.warning("Batch download failed (%s); falling back to per-ticker", exc)

    for t in yahoo_tickers:
        if t not in out:
            df = _download_one(t, period)
            if df is not None:
                out[t] = df

    failed = []
    for t in yahoo_tickers:
        if t not in out or len(out[t]) < config.MIN_ROWS:
            failed.append(t)
            out.pop(t, None)
    return out, failed
