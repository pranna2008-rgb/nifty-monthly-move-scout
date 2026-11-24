/**
 * Browser price alerts. The hourly pipeline run (pipeline/live_check.py) decides which
 * levels each bullish stock has reached; this module only picks the ones this visitor
 * wants and hasn't been told about yet. Settings live in this browser (no login).
 */
import type { LiveData } from "@/lib/data";
import { price } from "@/lib/format";

export type AlertLevel = "buy_zone" | "stop" | "target1" | "target2";

export const ALERT_LEVELS: { key: AlertLevel; label: string; help: string }[] = [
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
  levels: { buy_zone: true, stop: true, target1: true, target2: true },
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
    const reached: [AlertLevel, boolean, string][] = [
      ["buy_zone", p.in_buy_zone, `is in its buy zone (₹${price(L.entry_zone_low)}–₹${price(L.entry)})`],
      ["stop", p.stop_hit, `touched its stop loss of ₹${price(L.stop)}`],
      ["target1", p.target1_hit, `touched Target 1 of ₹${price(L.target1)}`],
      ["target2", p.target2_hit, `touched Target 2 of ₹${price(L.target2)}`],
    ];
    for (const [level, hit, text] of reached) {
      if (!hit || !prefs.levels[level]) continue;
      const key = `${live.plan_date}|${s.symbol}|${level}`;
      if (sent.has(key)) continue;
      out.push({
        key,
        symbol: s.symbol,
        slug: s.slug,
        level,
        title: `${s.symbol} ${text.split(" (")[0]}`,
        body: `${s.symbol} ${text}. Latest price ₹${price(s.price)}. Educational alert, not advice.`,
      });
    }
  }
  return out;
}
