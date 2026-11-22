"""Unit tests for the rules users rely on: the 2% line, labels and score bounds."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pandas as pd  # noqa: E402

from monthly import classify, month_table, summary  # noqa: E402
from scoring import compute_score, confidence_label, label_for  # noqa: E402


def test_two_percent_line_is_inclusive():
    assert classify(0.02) == 2
    assert classify(-0.02) == 0
    assert classify(0.0199) == 1
    assert classify(-0.0199) == 1


def test_label_bands():
    assert label_for(40) == "Strong Bullish"
    assert label_for(15) == "Bullish"
    assert label_for(14.9) == "Neutral"
    assert label_for(-14.9) == "Neutral"
    assert label_for(-15) == "Bearish"
    assert label_for(-40) == "Strong Bearish"


def test_confidence_bands():
    assert confidence_label(70) == "High"
    assert confidence_label(50) == "Medium"
    assert confidence_label(49) == "Low"


def test_monthly_return_is_from_first_close():
    idx = pd.to_datetime(["2024-01-30", "2024-02-01", "2024-02-15", "2024-02-29", "2024-03-01"])
    df = pd.DataFrame({"Open": 1, "High": [1, 100, 110, 104, 1], "Low": [1, 99, 98, 100, 1],
                       "Close": [1, 100, 105, 103, 1], "Volume": 1}, index=idx)
    mt = month_table(df)  # Jan dropped as partial first month
    feb = mt.loc[pd.Period("2024-02")]
    assert abs(feb["ret"] - 0.03) < 1e-9
    assert abs(feb["range"] - 0.12) < 1e-9


def test_summary_percentages():
    mt = pd.DataFrame({"ret": [0.05, -0.03, 0.01, 0.02], "range": [0.1, 0.1, 0.1, 0.1]})
    s = summary(mt)
    assert s["pct_up"] == 0.5 and s["pct_down"] == 0.25 and s["pct_flat"] == 0.25


def _base(**kw):
    r = dict(p_up=0.5, p_down=0.2, Close=110, sma20=105, sma50=100, sma200=90, adx=30,
             plus_di=30, minus_di=15, rsi14=60, macd_hist=1.0, atr14=3.0, rs_1m=0.03,
             rs_3m=0.05, rs_6m=0.08, seas_avg=0.02, seas_n=8, hist_n=60, month=11)
    r.update(kw)
    return r


def test_score_is_sum_of_factor_points_and_bounded():
    out = compute_score(_base())
    assert -100 <= out["score"] <= 100
    assert abs(out["score"] - sum(f["points"] for f in out["factors"])) < 0.5
    assert out["label"] in ("Bullish", "Strong Bullish")


def test_all_bearish_inputs_give_bearish_label():
    out = compute_score(_base(p_up=0.1, p_down=0.6, Close=80, rsi14=30, macd_hist=-2,
                              plus_di=10, minus_di=35, rs_1m=-0.05, rs_3m=-0.08, rs_6m=-0.1,
                              seas_avg=-0.03))
    assert out["label"] == "Strong Bearish"


def test_missing_values_do_not_crash():
    out = compute_score({"p_up": None, "p_down": None, "month": 11})
    assert out["score"] == 0 and out["label"] == "Neutral"
