/** Intraday trade tracker — all bullish stocks with any notable level event today. */
import { Link } from "@tanstack/react-router";
import { Activity } from "lucide-react";

import { SectionTitle, SignalBadge } from "@/components/common/ui-bits";
import { Button } from "@/components/ui/button";
import { useLive } from "@/hooks/use-live";
import type { LivePlanStatus, LiveStock, StockRow } from "@/lib/data";
import { istTime, istTimestamp, price } from "@/lib/format";

type StatusInfo = { label: string; cls: string; time: string | null };

function tradeStatus(p: LivePlanStatus, barTime: string | null): StatusInfo {
  if (p.target2_hit)
    return { label: "T2 Hit ✓", cls: "text-amber-600 bg-amber-100 dark:text-amber-300 dark:bg-amber-900/30", time: p.target2_hit_at };
  if (p.target1_hit)
    return { label: "T1 Hit ✓", cls: "text-bull bg-bull/10", time: p.target1_hit_at };
  if (p.stop_hit)
    return { label: "Stop Hit", cls: "text-bear bg-bear/10", time: p.stop_hit_at };
  if (p.entry_retest)
    return { label: "Retesting now", cls: "text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-900/20", time: p.entry_retest_at };
  if (p.in_buy_zone)
    return { label: "In buy zone", cls: "text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-900/20", time: barTime };
  if (p.entry_retest_at)
    return { label: "Retest done ↑", cls: "text-bull bg-bull/5", time: p.entry_retest_at };
  if (p.near_entry)
    return { label: "Near entry", cls: "text-muted-foreground bg-surface", time: barTime };
  return { label: "Watching", cls: "text-muted-foreground", time: barTime };
}

function statusPriority(p: LivePlanStatus): number {
  if (p.target2_hit)    return 7;
  if (p.target1_hit)    return 6;
  if (p.stop_hit)       return 5;
  if (p.entry_retest)   return 4;
  if (p.in_buy_zone)    return 3;
  if (p.entry_retest_at) return 2;
  if (p.near_entry)     return 1;
  return 0;
}

export function EntryRetests({ stocks }: { stocks: StockRow[] }) {
  const live = useLive();
  const bySymbol = new Map(stocks.map((s) => [s.symbol, s]));

  const rows = (live?.stocks ?? [])
    .filter(
      (s: LiveStock) =>
        bySymbol.has(s.symbol) &&
        s.plan &&
        (s.plan.target2_hit ||
          s.plan.target1_hit ||
          s.plan.stop_hit ||
          s.plan.entry_retest ||
          s.plan.in_buy_zone ||
          s.plan.entry_retest_at !== null ||
          s.plan.near_entry),
    )
    .sort((a, b) => statusPriority(b.plan!) - statusPriority(a.plan!));

  return (
    <section aria-labelledby="entry-retests-title">
      <SectionTitle eyebrow="Live market status" title="Intraday trade tracker">
        <Button asChild variant="outline" size="sm">
          <Link to="/alerts">Alert settings</Link>
        </Button>
      </SectionTitle>
      <div className="panel overflow-hidden">
        <div className="flex items-start gap-3 border-b border-border p-4 text-sm text-muted-foreground">
          <Activity className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          <p>
            Live status for bullish stocks in the selected universe with a trade plan today.{" "}
            <strong className="font-medium text-foreground">Retesting now</strong> = price is back in the entry zone (VPA setup).{" "}
            <strong className="font-medium text-foreground">Retest done ↑</strong> = price retested the entry zone and bounced back above it.{" "}
            <strong className="font-medium text-foreground">In buy zone</strong> = price is at the entry zone for the first time.{" "}
            <strong className="font-medium text-foreground">Near entry</strong> = within 0.25×ATR above entry.
          </p>
        </div>
        {!live ? (
          <p className="p-4 text-sm text-muted-foreground">
            No intraday check is available yet for today. Checks run about every 15 minutes on market days; the daily
            update clears the previous day's prices after market close.
          </p>
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            No bullish stock has reached a notable level in today's intraday checks yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-surface text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2.5">Stock</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Price</th>
                  <th className="px-3 py-2.5 text-right">Entry zone</th>
                  <th className="px-3 py-2.5 text-right">Stop</th>
                  <th className="px-3 py-2.5 text-right">T1</th>
                  <th className="px-3 py-2.5 text-right">T2</th>
                  <th className="px-3 py-2.5 text-right">Vol surge</th>
                  <th className="px-3 py-2.5 text-right">Time</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => {
                  const p = s.plan!;
                  const stock = bySymbol.get(s.symbol);
                  const st = tradeStatus(p, s.bar_time);
                  return (
                    <tr key={s.symbol} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-3">
                        <Link
                          to="/stock/$symbol"
                          params={{ symbol: s.slug }}
                          className="font-semibold hover:text-primary"
                        >
                          {s.symbol}
                        </Link>
                        {stock && (
                          <div className="mt-1">
                            <SignalBadge label={stock.label} />
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${st.cls}`}
                        >
                          {st.label}
                        </span>
                        {p.volume_confirmed && p.entry_retest && (
                          <div className="mt-1 text-[10px] font-medium text-bull">Vol confirmed ✓</div>
                        )}
                      </td>
                      <td className="num px-3 py-3 text-right">₹{price(s.price)}</td>
                      <td className="num whitespace-nowrap px-3 py-3 text-right text-muted-foreground">
                        ₹{price(p.levels.entry_zone_low)}–₹{price(p.levels.entry)}
                      </td>
                      <td className="num px-3 py-3 text-right text-bear">₹{price(p.levels.stop)}</td>
                      <td className="num px-3 py-3 text-right text-bull">₹{price(p.levels.target1)}</td>
                      <td className="num px-3 py-3 text-right text-bull">₹{price(p.levels.target2)}</td>
                      <td className="px-3 py-3 text-right">
                        {p.volume_confirmed ? (
                          <span
                            className="inline-flex items-center rounded-full bg-bull/10 px-2 py-0.5 text-xs font-semibold text-bull"
                            title="Volume-confirmed: bar volume ≥ 2× average"
                          >
                            {p.volume_surge_ratio != null ? `${p.volume_surge_ratio.toFixed(1)}×` : "✓"}
                          </span>
                        ) : p.volume_surge_ratio != null ? (
                          <span
                            className="text-xs text-muted-foreground"
                            title="Need ≥ 2× for volume confirmation"
                          >
                            {p.volume_surge_ratio.toFixed(1)}×
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="num whitespace-nowrap px-3 py-3 text-right text-xs text-muted-foreground">
                        {st.time ? istTime(st.time) : s.bar_time ? istTime(s.bar_time) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
          {live
            ? `Checked ${istTimestamp(live.checked_at)}. Yahoo prices and GitHub checks can be delayed; this is not real-time data.`
            : "Free Yahoo prices and GitHub checks are delayed; this is not a real-time feed."}
        </div>
      </div>
    </section>
  );
}
