import type { Meta, SignalLabel, StockRow } from "@/lib/data";
import { fixed, monthLong, pct, periodLabel, price, toneOf } from "@/lib/format";
import { Stat } from "@/components/common/ui-bits";

/** Headline strip: target month, days left, Nifty market context, selected signal breadth. */
export function MarketContext({ meta, stocks }: { meta: Meta; stocks: StockRow[] }) {
  const m = meta.market;
  const counts: Record<SignalLabel, number> = {
    "Strong Bullish": 0,
    Bullish: 0,
    Neutral: 0,
    Bearish: 0,
    "Strong Bearish": 0,
  };
  for (const stock of stocks) counts[stock.label] += 1;
  const bull = counts["Strong Bullish"] + counts.Bullish;
  const bear = counts["Strong Bearish"] + counts.Bearish;
  const neutral = counts.Neutral;
  const total = Math.max(1, stocks.length);
  const s = m.seasonality;

  return (
    <section className="bg-hero border-b border-border">
      <div className="mx-auto max-w-7xl px-4 pb-8 pt-8 sm:px-6 sm:pt-12">
        <div className="animate-rise">
          <div className="eyebrow">
            {meta.pre_month_forecast ? "Full-month forecast" : "Month-end outlook"} ·{" "}
            {periodLabel(meta.target_month)}
          </div>
          <h1 className="mt-2 max-w-3xl font-display text-3xl font-semibold leading-tight sm:text-5xl">
            Which Nifty 50 or Sensex stocks could move <span className="text-primary">±2%</span> by month-end?
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
            {meta.trading_days_left} trading day{meta.trading_days_left === 1 ? "" : "s"} left in{" "}
            {periodLabel(meta.target_month)}. Every stock is scored from −100 to +100 using
            technicals, monthly history, seasonality, relative strength and a walk-forward-tested model.
          </p>
        </div>

        <div className="panel mt-6 grid grid-cols-2 gap-x-6 gap-y-5 p-4 sm:grid-cols-3 sm:p-5 lg:grid-cols-6">
          <Stat
            label="Nifty 50"
            value={price(m.close)}
            sub={<span className={toneOf(m.change_1d) === "bear" ? "text-bear" : "text-bull"}>{pct(m.change_1d, 2)} today</span>}
          />
          <Stat label="Month to date" value={pct(m.mtd)} tone={toneOf(m.mtd)} sub="from first close" />
          <Stat label="Index trend" value={m.trend} sub={`RSI ${fixed(m.rsi14)}`} />
          <Stat
            label={`${monthLong(s.month)} history`}
            value={pct(s.avg)}
            tone={toneOf(s.avg)}
            sub={`avg over ${s.n} yrs`}
          />
          <Stat label="Stocks in view" value={stocks.length} sub="unique selected constituents" />
          <div className="min-w-0">
            <div className="eyebrow">Selected-universe signals</div>
            <div className="num mt-1 flex items-baseline gap-2 text-lg">
              <span className="text-bull">{bull}</span>
              <span className="text-muted-foreground">/</span>
              <span>{neutral}</span>
              <span className="text-muted-foreground">/</span>
              <span className="text-bear">{bear}</span>
            </div>
            <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="bg-bull" style={{ width: `${(bull / total) * 100}%` }} />
              <div className="bg-flat/50" style={{ width: `${(neutral / total) * 100}%` }} />
              <div className="bg-bear" style={{ width: `${(bear / total) * 100}%` }} />
            </div>
          </div>
        </div>
        {meta.failed.length > 0 && (
          <p className="mt-3 text-xs text-warning-foreground">
            Data unavailable today for: {meta.failed.join(", ")}. These stocks are skipped until the
            source recovers.
          </p>
        )}
      </div>
    </section>
  );
}
