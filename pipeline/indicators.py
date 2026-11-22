"""
Technical indicators implemented with plain pandas (no TA library needed),
so every formula is visible and auditable.
"""
from __future__ import annotations

import numpy as np
import pandas as pd


def wilder(s: pd.Series, n: int) -> pd.Series:
    """Wilder's smoothing (an EMA with alpha = 1/n), used by RSI, ATR and ADX."""
    return s.ewm(alpha=1 / n, adjust=False, min_periods=n).mean()


def rsi(close: pd.Series, n: int = 14) -> pd.Series:
    d = close.diff()
    gain, loss = d.clip(lower=0), -d.clip(upper=0)
    rs = wilder(gain, n) / wilder(loss, n).replace(0, np.nan)
    out = 100 - 100 / (1 + rs)
    return out.fillna(100.0).where(wilder(gain, n).notna())


def macd(close: pd.Series, fast: int = 12, slow: int = 26, signal: int = 9):
    line = close.ewm(span=fast, adjust=False).mean() - close.ewm(span=slow, adjust=False).mean()
    sig = line.ewm(span=signal, adjust=False).mean()
    return line, sig, line - sig


def true_range(h: pd.Series, l: pd.Series, c: pd.Series) -> pd.Series:
    pc = c.shift()
    return pd.concat([h - l, (h - pc).abs(), (l - pc).abs()], axis=1).max(axis=1)


def adx(h: pd.Series, l: pd.Series, c: pd.Series, n: int = 14):
    up, dn = h.diff(), -l.diff()
    plus_dm = pd.Series(np.where((up > dn) & (up > 0), up, 0.0), index=h.index)
    minus_dm = pd.Series(np.where((dn > up) & (dn > 0), dn, 0.0), index=h.index)
    atr = wilder(true_range(h, l, c), n)
    pdi = 100 * wilder(plus_dm, n) / atr
    mdi = 100 * wilder(minus_dm, n) / atr
    dx = 100 * (pdi - mdi).abs() / (pdi + mdi).replace(0, np.nan)
    return wilder(dx, n), pdi, mdi


def add_indicators(df: pd.DataFrame, index_close: pd.Series | None) -> pd.DataFrame:
    """Return a copy of an OHLCV frame with every indicator used by the scanner."""
    out = df.copy()
    c, h, l, v = out["Close"], out["High"], out["Low"], out["Volume"]

    out["rsi14"] = rsi(c)
    out["macd"], out["macd_signal"], out["macd_hist"] = macd(c)
    for n in (20, 50, 200):
        out[f"sma{n}"] = c.rolling(n).mean()

    std20 = c.rolling(20).std(ddof=0)
    out["bb_up"] = out["sma20"] + 2 * std20
    out["bb_low"] = out["sma20"] - 2 * std20
    band = (out["bb_up"] - out["bb_low"]).replace(0, np.nan)
    out["bb_pctb"] = (c - out["bb_low"]) / band
    out["bb_width"] = band / out["sma20"]

    out["atr14"] = wilder(true_range(h, l, c), 14)
    out["atr_pct"] = out["atr14"] / c
    out["adx"], out["plus_di"], out["minus_di"] = adx(h, l, c)
    out["vol20"] = c.pct_change().rolling(20).std()  # daily return volatility

    vr = v.rolling(20).mean() / v.rolling(50).mean().replace(0, np.nan)
    out["vol_ratio"] = vr.replace([np.inf, -np.inf], np.nan)

    out["high52"] = h.rolling(252, min_periods=120).max()
    out["low52"] = l.rolling(252, min_periods=120).min()
    out["dist_high52"] = c / out["high52"] - 1
    out["dist_low52"] = c / out["low52"] - 1

    idx = index_close.reindex(out.index).ffill() if index_close is not None else None
    for n, k in ((21, "1m"), (63, "3m"), (126, "6m")):
        out[f"ret_{k}"] = c.pct_change(n)
        out[f"rs_{k}"] = out[f"ret_{k}"] - idx.pct_change(n) if idx is not None else np.nan
    return out


def trend_label(row) -> str:
    """Plain-English trend from moving-average alignment."""
    c, s20, s50, s200 = row["Close"], row["sma20"], row["sma50"], row["sma200"]
    if any(pd.isna(x) for x in (s20, s50, s200)):
        return "Unknown"
    if c > s50 > s200 and c > s20:
        return "Uptrend"
    if c < s50 < s200 and c < s20:
        return "Downtrend"
    return "Sideways"
