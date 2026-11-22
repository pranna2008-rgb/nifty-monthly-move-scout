import { Link } from "@tanstack/react-router";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import type { StockRow } from "@/lib/data";
import { pct, price, prob, signedNum, toneOf } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ProbBar, SignalBadge, Sparkline } from "@/components/common/ui-bits";

function MoverCard({ s, side, rank }: { s: StockRow; side: "bull" | "bear"; rank: number }) {
  return (
    <Link
      to="/stock/$symbol"
      params={{ symbol: s.slug }}
      className="panel group block p-4 transition-colors hover:border-primary/50 animate-rise"
      style={{ animationDelay: `${rank * 50}ms` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="num text-xs text-muted-foreground">#{rank + 1}</span>
            <span className="truncate font-semibold">{s.symbol}</span>
          </div>
          <div className="truncate text-xs text-muted-foreground">{s.name}</div>
        </div>
        <div className={cn("num text-xl font-semibold", side === "bull" ? "text-bull" : "text-bear")}>
          {signedNum(s.score)}
        </div>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div>
          <div className="num text-sm">₹{price(s.price)}</div>
          <div className={cn("num text-xs", toneOf(s.mtd) === "bear" ? "text-bear" : "text-bull")}>
            {pct(s.mtd)} MTD
          </div>
        </div>
        <Sparkline values={s.spark} tone={toneOf(s.mtd)} />
      </div>
      <ProbBar className="mt-3" pDown={s.p_down} pFlat={s.p_flat} pUp={s.p_up} />
      <div className="num mt-1.5 flex justify-between text-[11px] text-muted-foreground">
        <span>▼ {prob(s.p_down)}</span>
        <span>◆ {prob(s.p_flat)}</span>
        <span>▲ {prob(s.p_up)}</span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <SignalBadge label={s.label} />
        <span className="text-[11px] text-muted-foreground">{s.confidence_label} conf.</span>
      </div>
    </Link>
  );
}

export function TopMovers({ stocks }: { stocks: StockRow[] }) {
  const sorted = [...stocks].sort((a, b) => b.score - a.score);
  const bulls = sorted.slice(0, 5);
  const bears = sorted.slice(-5).reverse();
  return (
    <div className="space-y-8">
      <div>
        <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-semibold">
          <ArrowUpRight className="h-5 w-5 text-bull" /> Top 5 bullish
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {bulls.map((s, i) => (
            <MoverCard key={s.symbol} s={s} side="bull" rank={i} />
          ))}
        </div>
      </div>
      <div>
        <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-semibold">
          <ArrowDownRight className="h-5 w-5 text-bear" /> Top 5 bearish
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {bears.map((s, i) => (
            <MoverCard key={s.symbol} s={s} side="bear" rank={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
