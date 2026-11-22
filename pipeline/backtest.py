"""
Backtest: score every stock on the FIRST trading day of each past month using the
out-of-sample (walk-forward) probabilities, then compare with how the month actually ended.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from model import first_day_rows
from scoring import compute_score

BULL = ("Bullish", "Strong Bullish")
BEAR = ("Bearish", "Strong Bearish")


def score_rows(rows: pd.DataFrame) -> pd.DataFrame:
    out = []
    for date, r in rows.iterrows():
        d = r.to_dict()
        d["month"] = r["period"].month
        s = compute_score(d)
        out.append({"date": date, "symbol": r["symbol"], "period": r["period"],
                    "score": s["score"], "label": s["label"], "confidence": s["confidence"],
                    "p_up": r["p_up"], "p_down": r["p_down"], "p_flat": r["p_flat"],
                    "ret": r["month_ret"], "y": int(r["y"])})
    return pd.DataFrame(out)


def run(oos: pd.DataFrame, index_months: pd.DataFrame) -> dict:
    if oos.empty:
        return {"available": False}
    sig = score_rows(first_day_rows(oos))

    by_label = []
    for lab in ("Strong Bullish", "Bullish", "Neutral", "Bearish", "Strong Bearish"):
        g = sig[sig["label"] == lab]
        if g.empty:
            by_label.append({"label": lab, "n": 0})
            continue
        if lab in BULL:
            win, hit = (g["ret"] > 0).mean(), (g["ret"] >= 0.02).mean()
        elif lab in BEAR:
            win, hit = (g["ret"] < 0).mean(), (g["ret"] <= -0.02).mean()
        else:
            win = hit = (g["ret"].abs() < 0.02).mean()
        by_label.append({"label": lab, "n": int(len(g)), "win_rate": float(win), "hit_2pct": float(hit),
                         "avg_ret": float(g["ret"].mean()), "median_ret": float(g["ret"].median())})

    directional = sig[sig["label"].isin(BULL + BEAR)].copy()
    directional["signed"] = np.where(directional["label"].isin(BULL), directional["ret"], -directional["ret"])

    months = []
    eq = {"top5_bull": 1.0, "top5_bear": 1.0, "universe": 1.0, "nifty": 1.0}
    for p, g in sig.groupby("period"):
        g = g.sort_values("score", ascending=False)
        top, bottom = g.head(5), g.tail(5)
        nifty = float(index_months["ret"].get(p, np.nan)) if p in index_months.index else None
        row = {
            "month": str(p),
            "n_bull": int(g["label"].isin(BULL).sum()),
            "n_bear": int(g["label"].isin(BEAR).sum()),
            "top5_bull_ret": float(top["ret"].mean()),
            "top5_bear_ret": float(bottom["ret"].mean()),
            "universe_ret": float(g["ret"].mean()),
            "nifty_ret": nifty,
            "top5_bull": top["symbol"].tolist(),
            "top5_bear": bottom["symbol"].tolist(),
        }
        eq["top5_bull"] *= 1 + row["top5_bull_ret"]
        eq["top5_bear"] *= 1 + row["top5_bear_ret"]
        eq["universe"] *= 1 + row["universe_ret"]
        if nifty is not None and not np.isnan(nifty):
            eq["nifty"] *= 1 + nifty
        row["equity"] = dict(eq)
        months.append(row)

    def miss_list(df, ascending):
        cols = ["symbol", "period", "score", "label", "p_up", "p_down", "ret"]
        d = df.sort_values("ret", ascending=ascending).head(12)[cols].copy()
        d["period"] = d["period"].astype(str)
        return d.to_dict("records")

    p_move = sig["p_up"] + sig["p_down"]
    moved = sig["y"] != 1
    return {
        "available": True,
        "signal_day": "first trading day of each month",
        "months": months,
        "by_label": by_label,
        "directional": {
            "n": int(len(directional)),
            "win_rate": float((directional["signed"] > 0).mean()) if len(directional) else None,
            "avg_signed_ret": float(directional["signed"].mean()) if len(directional) else None,
        },
        "movers": {
            "n_flagged": int((p_move >= 0.6).sum()),
            "hit_rate": float(moved[p_move >= 0.6].mean()) if (p_move >= 0.6).any() else None,
            "base_rate": float(moved.mean()),
        },
        "worst_bullish": miss_list(sig[sig["label"].isin(BULL)], True),
        "worst_bearish": miss_list(sig[sig["label"].isin(BEAR)], False),
    }
