import { describe, expect, it } from "vitest";

import { DEFAULT_PREFS, pendingAlerts, type AlertPrefs } from "@/lib/alerts";
import type { LiveData, LivePlanStatus } from "@/lib/data";

const levels = { entry: 100, entry_zone_low: 95, stop: 85, target1: 115, target2: 130 };
const status = (over: Partial<LivePlanStatus>): LivePlanStatus => ({
  in_buy_zone: false, entry_retest: false, entry_retest_at: null, near_entry: false,
  stop_hit: false, target1_hit: false, target2_hit: false,
  stop_hit_at: null, target1_hit_at: null, target2_hit_at: null,
  high_since_plan: 100, low_since_plan: 100, volume_surge_ratio: null, rvol_today: null,
  breakout_confirmed: false, bar_is_bullish: false, volume_confirmed: false, levels, ...over,
});
const live = (plans: Record<string, Partial<LivePlanStatus> | null>): LiveData => ({
  checked_at: "2026-11-24T10:50+05:30", plan_date: "2026-11-23", last_bar: "2026-11-24T10:45+05:30",
  market_open: true, nifty: null,
  stocks: Object.entries(plans).map(([symbol, p]) => ({
    symbol, slug: symbol, price: 100, change_1d: 0, bar_time: null, plan: p ? status(p) : null,
  })),
});
const on: AlertPrefs = { ...DEFAULT_PREFS, enabled: true };
const none = new Set<string>();

describe("price alerts", () => {
  it("alerts when a bullish stock reaches its entry, stop loss and targets", () => {
    const ev = pendingAlerts(live({ A: { in_buy_zone: true }, B: { stop_hit: true }, C: { target1_hit: true, target2_hit: true } }), on, none);
    expect(ev.map((e) => `${e.symbol}:${e.level}`)).toEqual(["A:buy_zone", "B:stop", "C:target1", "C:target2"]);
  });

  it("sends nothing while alerts are turned off", () => {
    expect(pendingAlerts(live({ A: { stop_hit: true } }), DEFAULT_PREFS, none)).toEqual([]);
  });

  it("skips stocks without a trade plan (not bullish)", () => {
    expect(pendingAlerts(live({ A: null }), on, none)).toEqual([]);
  });

  it("skips levels the visitor switched off", () => {
    const prefs = { ...on, levels: { ...on.levels, buy_zone: false } };
    expect(pendingAlerts(live({ A: { in_buy_zone: true } }), prefs, none)).toEqual([]);
  });

  it("only watches picked stocks when not watching all", () => {
    const prefs = { ...on, watchAll: false, symbols: ["B"] };
    const ev = pendingAlerts(live({ A: { stop_hit: true }, B: { stop_hit: true } }), prefs, none);
    expect(ev.map((e) => e.symbol)).toEqual(["B"]);
  });

  it("alerts once per stock, level and day", () => {
    const sent = new Set(["2026-11-23|A|stop"]);
    expect(pendingAlerts(live({ A: { stop_hit: true } }), on, sent)).toEqual([]);
  });

  it("sends one retest alert, not a duplicate buy-zone alert", () => {
    const ev = pendingAlerts(live({ A: {
      in_buy_zone: true,
      entry_retest: true,
      entry_retest_at: "2026-11-24T10:15+05:30",
    } }), on, none);
    expect(ev.map((e) => e.level)).toEqual(["retest"]);
    expect(ev[0]?.body).toContain("Stop ₹85.00");
  });

  it("never sends an entry retest after the stop was hit", () => {
    const ev = pendingAlerts(live({ A: {
      entry_retest_at: "2026-11-24T10:15+05:30",
      stop_hit: true,
    } }), on, none);
    expect(ev.map((e) => e.level)).toEqual(["stop"]);
  });
});
