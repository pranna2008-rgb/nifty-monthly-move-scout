"""Rules for the ATR trade plan: stop 1.5x ATR below entry, targets 1.5x and 3x above."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pandas as pd  # noqa: E402

from trade_plan import make_plan, simulate  # noqa: E402

CFG = {"entry_dip_atr": 0.5, "stop_atr": 1.5, "target1_atr": 1.5, "target2_atr": 3.0}


def test_levels_from_atr():
    p = make_plan("Bullish", close=1000, atr=20, days_left=6, cfg=CFG)
    assert p["entry"] == 1000
    assert p["entry_zone_low"] == 990
    assert p["stop"] == 970
    assert p["target1"] == 1030
    assert p["target2"] == 1060
    assert p["rr1"] == 1.0 and p["rr2"] == 2.0


def test_only_bullish_stocks_get_a_plan():
    assert make_plan("Neutral", 1000, 20, 6, CFG) is None
    assert make_plan("Bearish", 1000, 20, 6, CFG) is None
    assert make_plan("Strong Bullish", 1000, 20, 6, CFG) is not None


def test_missing_atr_gives_no_plan():
    assert make_plan("Bullish", 1000, float("nan"), 6, CFG) is None


def _path(highs, lows, closes):
    return pd.DataFrame({"High": highs, "Low": lows, "Close": closes})


def test_target_before_stop():
    r = simulate(_path([1010, 1035], [995, 1000], [1005, 1030]), 1000, 970, 1030, 1060)
    assert r["outcome"] == "target1" and abs(r["r_multiple"] - 1.0) < 1e-9


def test_same_day_touch_counts_as_stop():
    r = simulate(_path([1040], [960], [1000]), 1000, 970, 1030, 1060)
    assert r["outcome"] == "stop" and abs(r["r_multiple"] + 1.0) < 1e-9


def test_unresolved_exits_at_month_end():
    r = simulate(_path([1010, 1012], [990, 995], [1005, 1010]), 1000, 970, 1030, 1060)
    assert r["outcome"] == "month_end" and abs(r["ret"] - 0.01) < 1e-9
