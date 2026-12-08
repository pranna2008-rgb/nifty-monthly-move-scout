"""Tests for intraday entry retests, buy zone, stop loss and targets."""
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from live_check import level_status  # noqa: E402

PLAN = {"entry": 100.0, "entry_zone_low": 95.0, "stop": 85.0, "target1": 115.0, "target2": 130.0, "atr": 10.0}


def bars(rows):
    idx = pd.date_range("2026-11-23 09:15", periods=len(rows), freq="15min", tz="Asia/Kolkata")
    return pd.DataFrame(rows, columns=["High", "Low", "Close"], index=idx)


def test_price_inside_buy_zone_is_flagged():
    s = level_status(PLAN, bars([(101, 97, 98)]))
    assert s["in_buy_zone"] and not s["stop_hit"] and not s["target1_hit"]


def test_price_above_entry_is_not_in_buy_zone():
    assert not level_status(PLAN, bars([(103, 101, 102)]))["in_buy_zone"]


def test_stop_touched_by_intraday_low_even_if_price_recovers():
    s = level_status(PLAN, bars([(99, 84.5, 90), (96, 94, 96)]))
    assert s["stop_hit"] and s["stop_hit_at"].startswith("2026-11-23T09:15")
    assert not s["in_buy_zone"]   # a stopped-out plan is no longer a buy


def test_target1_and_target2_touched_by_intraday_high():
    s = level_status(PLAN, bars([(116, 100, 112), (131, 112, 125)]))
    assert s["target1_hit"] and s["target2_hit"]
    assert s["target1_hit_at"] < s["target2_hit_at"]


def test_target1_not_hit_just_below_level():
    assert not level_status(PLAN, bars([(114.9, 100, 110)]))["target1_hit"]


def test_return_to_entry_zone_after_close_above_is_a_retest():
    s = level_status(PLAN, bars([(104, 100, 103), (100, 96, 98)]))
    assert s["entry_retest"] and s["in_buy_zone"]
    assert s["entry_retest_at"].startswith("2026-11-23T09:30")


def test_starting_inside_entry_zone_is_not_a_retest():
    s = level_status(PLAN, bars([(100, 96, 98)]))
    assert s["in_buy_zone"] and not s["entry_retest"]
    assert s["entry_retest_at"] is None


def test_retest_time_remains_after_price_bounces_back_above_entry():
    s = level_status(PLAN, bars([(104, 100, 103), (100, 96, 98), (106, 101, 104)]))
    assert not s["entry_retest"]
    assert s["entry_retest_at"] is not None


def test_near_entry_is_limited_to_quarter_atr_above_entry():
    assert level_status(PLAN, bars([(103, 100, 102)]))["near_entry"]
    assert not level_status(PLAN, bars([(105, 102, 103)]))["near_entry"]


def test_stopped_plan_is_not_a_current_entry_retest():
    s = level_status(PLAN, bars([(104, 100, 103), (100, 96, 98), (96, 84, 90)]))
    assert s["stop_hit"] and not s["entry_retest"] and not s["in_buy_zone"]
