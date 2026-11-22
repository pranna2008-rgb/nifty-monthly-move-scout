"""
Turn indicator frames into one ML sample per stock per trading day.

Target (what the model predicts): where the stock finishes the calendar month relative to
the month's first close — 0 = down >= 2%, 1 = within +/-2%, 2 = up >= 2%.
Every feature only uses information available at that day's close (no look-ahead).
"""
from __future__ import annotations

import numpy as np
import pandas as pd

import config
from monthly import classify

T = config.MOVE_THRESHOLD

# Features fed to the model, with plain-English names for the UI.
FEATURE_LABELS: dict[str, str] = {
    "rsi14": "RSI (14)",
    "macd_hist_n": "MACD histogram",
    "px_sma20": "Distance from 20-DMA",
    "px_sma50": "Distance from 50-DMA",
    "px_sma200": "Distance from 200-DMA",
    "bb_pctb": "Position in Bollinger Bands",
    "bb_width": "Bollinger Band width",
    "atr_pct": "ATR (% of price)",
    "adx": "ADX trend strength",
    "di_diff": "+DI minus -DI",
    "log_vol_ratio": "Volume trend (20d vs 50d)",
    "dist_high52": "Distance from 52-week high",
    "dist_low52": "Distance from 52-week low",
    "rs_1m": "Relative strength 1M",
    "rs_3m": "Relative strength 3M",
    "rs_6m": "Relative strength 6M",
    "mtd": "Month-to-date change",
    "days_left_frac": "Trading days left in month",
    "z_up": "Distance to +2% line (in volatility units)",
    "z_down": "Distance to -2% line (in volatility units)",
    "hist_pct_up": "Past months finishing >= +2%",
    "hist_pct_down": "Past months finishing <= -2%",
    "hist_avg_range": "Average monthly range",
    "seas_avg": "Seasonality (this calendar month)",
    "idx_mtd": "Nifty 50 month-to-date",
    "idx_px_sma50": "Nifty 50 vs its 50-DMA",
    "idx_rsi14": "Nifty 50 RSI",
}
FEATURES = list(FEATURE_LABELS)


def business_days_left(dates: pd.DatetimeIndex) -> np.ndarray:
    """Trading days remaining AFTER each date until month end (weekends/holidays excluded)."""
    d = dates.values.astype("datetime64[D]")
    end = (dates + pd.offsets.MonthEnd(0)).values.astype("datetime64[D]")
    return np.busday_count(d + 1, end + 1, holidays=config.NSE_HOLIDAYS)


def business_days_in_month(period: pd.Period) -> int:
    start = np.datetime64(period.start_time.date(), "D")
    end = np.datetime64(period.end_time.date(), "D")
    return int(np.busday_count(start, end + 1, holidays=config.NSE_HOLIDAYS))


def z_lines(mtd, days_left, vol20):
    """How far the +2% / -2% lines are from today, scaled by the volatility expected over
    the remaining days. Small |z| = the line is easily within reach."""
    denom = np.asarray(vol20) * np.sqrt(np.asarray(days_left, dtype=float) + 0.25)
    denom = np.where(denom > 0, denom, np.nan)
    z_up = np.clip((T - np.asarray(mtd)) / denom, -6, 6)
    z_down = np.clip((-T - np.asarray(mtd)) / denom, -6, 6)
    return z_up, z_down


def index_features(idx: pd.DataFrame) -> pd.DataFrame:
    """Market-context features from the Nifty 50 index frame (with indicators)."""
    period = idx.index.to_period("M")
    first = idx.groupby(period)["Close"].transform("first")
    return pd.DataFrame({
        "idx_mtd": idx["Close"] / first - 1,
        "idx_px_sma50": idx["Close"] / idx["sma50"] - 1,
        "idx_rsi14": idx["rsi14"],
    }, index=idx.index)


def build_samples(symbol: str, ind: pd.DataFrame, mt: pd.DataFrame, exp: pd.DataFrame,
                  idx_feat: pd.DataFrame, target_period: pd.Period) -> pd.DataFrame:
    """One row per trading day with features, raw inputs for scoring, and the target."""
    period = ind.index.to_period("M")
    p_series = pd.Series(period, index=ind.index)
    s = pd.DataFrame(index=ind.index)
    s["symbol"] = symbol
    s["period"] = period
    for col in ["Close", "sma20", "sma50", "sma200", "adx", "plus_di", "minus_di", "rsi14",
                "macd_hist", "atr14", "vol20", "rs_1m", "rs_3m", "rs_6m", "bb_pctb", "bb_width",
                "atr_pct", "dist_high52", "dist_low52"]:
        s[col] = ind[col]

    first_close = p_series.map(mt["first_close"])
    s["mtd"] = ind["Close"] / first_close - 1
    s["days_left"] = business_days_left(ind.index)
    s["days_left_frac"] = s["days_left"] / 21.0
    s["z_up"], s["z_down"] = z_lines(s["mtd"], s["days_left"], s["vol20"])

    s["macd_hist_n"] = ind["macd_hist"] / ind["Close"]
    for n in (20, 50, 200):
        s[f"px_sma{n}"] = ind["Close"] / ind[f"sma{n}"] - 1
    s["di_diff"] = ind["plus_di"] - ind["minus_di"]
    s["log_vol_ratio"] = np.log(ind["vol_ratio"].clip(lower=0.05))

    for col in ["hist_pct_up", "hist_pct_down", "hist_avg_range", "hist_n", "seas_avg", "seas_n"]:
        s[col] = p_series.map(exp[col])

    s = s.join(idx_feat.reindex(s.index).ffill())

    month_ret = p_series.map(mt["ret"])
    complete = period < target_period
    s["month_ret"] = month_ret.where(complete)
    s["y"] = s["month_ret"].map(lambda r: classify(r) if pd.notna(r) else np.nan)

    # Need the 200-DMA warm-up and a known month reference.
    return s[s["sma200"].notna() & first_close.notna()]
