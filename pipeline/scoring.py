"""
Combine the model probabilities and the rule-based evidence into one transparent
signal score from -100 (strongly bearish) to +100 (strongly bullish).

The score is a SUM of factor points, so every point can be traced to a reason.
Pure functions only (no I/O) so the rules are easy to unit-test.
"""
from __future__ import annotations

import calendar
import math

import config

W = config.SCORE_WEIGHTS


def _ok(*xs) -> bool:
    return all(x is not None and not (isinstance(x, float) and math.isnan(x)) for x in xs)


def _clip(x: float, lo: float = -1.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, x))


def label_for(score: float) -> str:
    if score >= 40:
        return "Strong Bullish"
    if score >= 15:
        return "Bullish"
    if score > -15:
        return "Neutral"
    if score > -40:
        return "Bearish"
    return "Strong Bearish"


def confidence_label(conf: float) -> str:
    if conf >= 70:
        return "High"
    if conf >= 50:
        return "Medium"
    return "Low"


def _pct(x: float, digits: int = 1) -> str:
    return f"{x * 100:+.{digits}f}%"


def compute_score(r: dict) -> dict:
    """r: dict with p_up, p_down, Close, sma20/50/200, adx, plus_di, minus_di, rsi14,
    macd_hist, atr14, rs_1m/3m/6m, seas_avg, seas_n, seas_pct_up (optional), hist_n, month."""
    factors: list[dict] = []

    def add(key, title, points, detail):
        factors.append({"key": key, "title": title, "points": round(float(points), 2), "detail": detail})

    # 1) Model edge -----------------------------------------------------------------
    pu, pd_ = r.get("p_up"), r.get("p_down")
    if _ok(pu, pd_):
        add("ml", "Model probability tilt", W["ml"] * (pu - pd_),
            f"The model estimates a {pu:.0%} chance of finishing the month at least 2% up "
            f"versus {pd_:.0%} at least 2% down.")
    else:
        add("ml", "Model probability tilt", 0, "Model probabilities unavailable.")

    # 2) Moving-average trend ---------------------------------------------------------
    c = r.get("Close")
    smas = [(n, r.get(f"sma{n}")) for n in (20, 50, 200)]
    if _ok(c) and all(_ok(v) for _, v in smas):
        above = [n for n, v in smas if c > v]
        below = [n for n, v in smas if c <= v]
        val = (len(above) - len(below)) / 3
        if not below:
            txt = "Price is above its 20, 50 and 200-day moving averages — a clean uptrend."
        elif not above:
            txt = "Price is below its 20, 50 and 200-day moving averages — a clear downtrend."
        else:
            txt = (f"Mixed trend: above the {', '.join(map(str, above))}-DMA, "
                   f"below the {', '.join(map(str, below))}-DMA.")
        add("trend_ma", "Moving-average trend", W["trend_ma"] * val, txt)
    else:
        add("trend_ma", "Moving-average trend", 0, "Not enough history for the 200-DMA.")

    # 3) ADX / directional movement ----------------------------------------------------
    adx, pdi, mdi = r.get("adx"), r.get("plus_di"), r.get("minus_di")
    if _ok(adx, pdi, mdi):
        direction = 1 if pdi > mdi else -1
        strength = _clip(adx / 40, 0, 1)
        side = "buyers (+DI) lead sellers (-DI)" if direction > 0 else "sellers (-DI) lead buyers (+DI)"
        kind = "strong" if adx >= 25 else "weak"
        add("trend_adx", "Trend strength (ADX)", W["trend_adx"] * direction * strength,
            f"ADX is {adx:.0f}, a {kind} trend, and {side}.")
    else:
        add("trend_adx", "Trend strength (ADX)", 0, "ADX unavailable.")

    # 4) RSI ---------------------------------------------------------------------------
    rsi = r.get("rsi14")
    if _ok(rsi):
        note = (" — overbought, so momentum is strong but stretched" if rsi >= 70 else
                " — oversold, so selling is heavy but may be exhausted" if rsi <= 30 else "")
        add("rsi", "RSI momentum", W["rsi"] * _clip((rsi - 50) / 20), f"RSI(14) is {rsi:.0f}{note}.")
    else:
        add("rsi", "RSI momentum", 0, "RSI unavailable.")

    # 5) MACD --------------------------------------------------------------------------
    h, atr = r.get("macd_hist"), r.get("atr14")
    if _ok(h, atr) and atr > 0:
        v = math.tanh(h / (0.3 * atr))
        add("macd", "MACD momentum", W["macd"] * v,
            f"MACD histogram is {'positive' if h > 0 else 'negative'} ({h:+.2f}), "
            f"{'bullish' if h > 0 else 'bearish'} short-term momentum.")
    else:
        add("macd", "MACD momentum", 0, "MACD unavailable.")

    # 6) Relative strength vs Nifty 50 -------------------------------------------------
    rs = [(k, w, r.get(f"rs_{k}")) for k, w in (("1m", 0.5), ("3m", 0.3), ("6m", 0.2))]
    avail = [(k, w, v) for k, w, v in rs if _ok(v)]
    if avail:
        tw = sum(w for _, w, _ in avail)
        blend = sum(w * v for _, w, v in avail) / tw
        parts = ", ".join(f"{_pct(v)} ({k.upper()})" for k, _, v in avail)
        word = "Outperformed" if blend > 0 else "Underperformed"
        add("rs", "Relative strength vs Nifty 50", W["rs"] * math.tanh(blend / 0.06),
            f"{word} the Nifty 50: {parts}.")
    else:
        add("rs", "Relative strength vs Nifty 50", 0, "Relative strength unavailable.")

    # 7) Seasonality -------------------------------------------------------------------
    sa, sn = r.get("seas_avg"), r.get("seas_n") or 0
    month = calendar.month_name[int(r.get("month") or 1)]
    if _ok(sa) and sn > 0:
        reliability = _clip(sn / 8, 0, 1)
        extra = ""
        if _ok(r.get("seas_pct_up")):
            extra = f", finishing at least 2% up in {r['seas_pct_up']:.0%} of them"
        add("season", f"{month} seasonality", W["season"] * math.tanh(sa / 0.03) * reliability,
            f"In past {month}s the stock averaged {_pct(sa)} over {sn} year{'s' if sn != 1 else ''}{extra}.")
    else:
        add("season", f"{month} seasonality", 0, f"No past {month} data.")

    score = _clip(sum(f["points"] for f in factors), -100, 100)

    # Confidence: do the factors agree, how decisive are the probabilities, how much data?
    total = sum(abs(f["points"]) for f in factors)
    sign = 1 if score >= 0 else -1
    agreement = (sum(abs(f["points"]) for f in factors if f["points"] * sign > 0) / total) if total else 0.5
    prob_strength = _clip(max(pu or 0, pd_ or 0) / 0.6, 0, 1)
    data = _clip((r.get("hist_n") or 0) / 36, 0, 1)
    conf = round(100 * (0.45 * agreement + 0.35 * prob_strength + 0.20 * data))

    factors.sort(key=lambda f: -abs(f["points"]))
    return {
        "score": round(score, 1),
        "label": label_for(score),
        "confidence": conf,
        "confidence_label": confidence_label(conf),
        "factors": factors,
    }
