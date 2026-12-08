/**
 * Browser price alerts. The 15-minute pipeline run (pipeline/live_check.py) decides which
 * levels each bullish stock has reached; this module only picks the ones this visitor
 * wants and hasn't been told about yet. Settings live in this browser (no login).
 */
import type { LiveData } from "@/lib/data";
import { istTime, price } from "@/lib/format";

export type AlertLevel = "retest" | "buy_zone" | "stop" | "target1" | "target2";

export const ALERT_LEVELS: { key: AlertLevel; label: string; help: string }[] = [
  { key: "retest", label: "Entry retest", help: "Price was above entry, then returned to the entry zone" },
  { key: "buy_zone", label: "Entry (buy zone)", help: "Price is between the entry and the buy-on-dip level" },
  { key: "stop", label: "Stop loss", help: "Price touched the stop loss" },
  { key: "target1", label: "Target 1", help: "Price touched Target 1" },
  { key: "target2", label: "Target 2", help: "Price touched Target 2" },
];

export interface AlertPrefs {
  enabled: boolean;
  levels: Record<AlertLevel, boolean>;
  /** true = every Bullish / Strong Bullish stock; false = only `symbols`. */
  watchAll: boolean;
  symbols: string[];
}

export const DEFAULT_PREFS: AlertPrefs = {
  enabled: false,
  levels: { retest: true, buy_zone: true, stop: true, target1: true, target2: true },
  watchAll: true,
  symbols: [],
};

export interface AlertEvent {
  key: string;
  symbol: string;
  slug: string;
  level: AlertLevel;
  title: string;
  body: string;
}

/** Alerts that are due: level reached, wanted by the visitor, and not sent before. */
export function pendingAlerts(live: LiveData, prefs: AlertPrefs, sent: ReadonlySet<string>): AlertEvent[] {
  if (!prefs.enabled) return [];
  const out: AlertEvent[] = [];
  for (const s of live.stocks) {
    const p = s.plan;
    if (!p) continue;
    if (!prefs.watchAll && !prefs.symbols.includes(s.symbol)) continue;
    const L = p.levels;
    const retestDue = Boolean(p.entry_retest_at) && !p.stop_hit;
    const reached: [AlertLevel, boolean, string][] = [
      ["retest", retestDue, `retested its entry zone (₹${price(L.entry_zone_low)}–₹${price(L.entry)})`],
      // Do not send both a retest and a generic buy-zone alert for the same move.
      ["buy_zone", p.in_buy_zone && !(retestDue && prefs.levels.retest), `is in its buy zone (₹${price(L.entry_zone_low)}–₹${price(L.entry)})`],
      ["stop", p.stop_hit, `touched its stop loss of ₹${price(L.stop)}`],
      ["target1", p.target1_hit, `touched Target 1 of ₹${price(L.target1)}`],
      ["target2", p.target2_hit, `touched Target 2 of ₹${price(L.target2)}`],
    ];
    for (const [level, hit, text] of reached) {
      if (!hit || !prefs.levels[level]) continue;
      const key = `${live.plan_date}|${s.symbol}|${level}`;
      if (sent.has(key)) continue;
      const priceTime = s.bar_time ? ` Price time ${istTime(s.bar_time)}.` : "";
      const riskDetail = level === "retest"
        ? ` Stop ₹${price(L.stop)}; Target 1 ₹${price(L.target1)}.`
        : "";
      out.push({
        key,
        symbol: s.symbol,
        slug: s.slug,
        level,
        title: `${s.symbol} ${text.split(" (")[0]}`,
        body: `${s.symbol} ${text}. Latest price ₹${price(s.price)}.${riskDetail}${priceTime} Educational alert, not advice.`,
      });
    }
  }
  return out;
}
