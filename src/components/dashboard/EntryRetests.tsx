/** Bullish stocks currently retesting their entry, or close enough to inspect. */
import { Link } from "@tanstack/react-router";
import { Crosshair } from "lucide-react";

import { SectionTitle, SignalBadge } from "@/components/common/ui-bits";
import { Button } from "@/components/ui/button";
import { useLive } from "@/hooks/use-live";
import type { StockRow } from "@/lib/data";
import { istTime, istTimestamp, price } from "@/lib/format";

export function EntryRetests({ stocks }: { stocks: StockRow[] }) {
  const live = useLive();
  const bySymbol = new Map(stocks.map((s) => [s.symbol, s]));
  const rows = (live?.stocks ?? [])
    .filter((s) => s.plan && (s.plan.entry_retest || s.plan.near_entry))
    .sort((a, b) => Number(b.plan?.entry_retest) - Number(a.plan?.entry_retest));

  return (
    <section aria-labelledby="entry-retests-title">
      <SectionTitle eyebrow="Intraday entry watch" title="Bullish stocks near entry">
        <Button asChild variant="outline" size="sm">
          <Link to="/alerts">Alert settings</Link>
        </Button>
      </SectionTitle>
      <div className="panel overflow-hidden">
        <div className="flex items-start gap-3 border-b border-border p-4 text-sm text-muted-foreground">
          <Crosshair className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          <p>
            A <strong className="font-medium text-foreground">retest</strong> means price closed above entry earlier,
            then returned to the entry zone. <strong className="font-medium text-foreground">Near entry</strong> means
            it is no more than 0.25×ATR above entry. These are levels to inspect, not buy confirmations.
          </p>
        </div>
        {!live ? (
          <p className="p-4 text-sm text-muted-foreground">
            No intraday check is available for today's trade levels yet. Checks run about every 15 minutes on market
            days; the daily update clears the previous day's prices after market close.
          </p>
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            No bullish stock is retesting its entry or within 0.25×ATR above it in the latest check.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-sm">
              <thead className="bg-surface text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2.5">Stock</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Latest</th>
                  <th className="px-3 py-2.5 text-right">Entry zone</th>
                  <th className="px-3 py-2.5 text-right">Stop</th>
                  <th className="px-3 py-2.5 text-right">Target 1</th>
                  <th className="px-3 py-2.5 text-right">Vol surge</th>
                  <th className="px-3 py-2.5 text-right">Price time</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => {
                  const p = s.plan!;
                  const stock = bySymbol.get(s.symbol);
                  return (
                    <tr key={s.symbol} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-3">
                        <Link to="/stock/$symbol" params={{ symbol: s.slug }} className="font-semibold hover:text-primary">
                          {s.symbol}
                        </Link>
                        {stock && <div className="mt-1"><SignalBadge label={stock.label} /></div>}
                      </td>
                      <td className="px-3 py-3">
                        <span className={p.entry_retest ? "font-medium text-bull" : "text-muted-foreground"}>
                          {p.entry_retest ? "Retesting now" : "Near entry"}
                        </span>
                      </td>
                      <td className="num px-3 py-3 text-right">₹{price(s.price)}</td>
                      <td className="num whitespace-nowrap px-3 py-3 text-right">
                        ₹{price(p.levels.entry_zone_low)}–₹{price(p.levels.entry)}
                      </td>
                      <td className="num px-3 py-3 text-right text-bear">₹{price(p.levels.stop)}</td>
                      <td className="num px-3 py-3 text-right text-bull">₹{price(p.levels.target1)}</td>
                      <td className="px-3 py-3 text-right">
                        {p.volume_confirmed ? (
                          <span className="inline-flex items-center rounded-full bg-bull/10 px-2 py-0.5 text-xs font-semibold text-bull" title="Volume-confirmed: bar volume ≥ 2× average">
                            {p.volume_surge_ratio != null ? `${p.volume_surge_ratio.toFixed(1)}×` : "✓"}
                          </span>
                        ) : p.volume_surge_ratio != null ? (
                          <span className="text-xs text-muted-foreground" title="Volume surge ratio (need ≥ 2× for email alert)">{p.volume_surge_ratio.toFixed(1)}×</span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="num whitespace-nowrap px-3 py-3 text-right text-xs text-muted-foreground">
                        {s.bar_time ? istTime(s.bar_time) : "—"}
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
