/**
 * ATR-based entry / stop loss / targets for Bullish and Strong Bullish stocks.
 * Educational, mechanical levels computed by the daily pipeline (pipeline/trade_plan.py).
 */
import { Link } from "@tanstack/react-router";
import { Crosshair } from "lucide-react";

import type { StockDetail } from "@/lib/data";
import { pct, price } from "@/lib/format";
import { cn } from "@/lib/utils";

function Level({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "bull" | "bear" }) {
  return (
    <div className={cn("rounded-md border border-border p-3", tone === "bull" && "bg-bull-soft", tone === "bear" && "bg-bear-soft")}>
      <div className="eyebrow">{label}</div>
      <div className={cn("num mt-1 text-xl font-semibold", tone === "bull" && "text-bull", tone === "bear" && "text-bear")}>₹{value}</div>
      <div className="num mt-0.5 text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}

export function TradePlanCard({ stock }: { stock: StockDetail }) {
  const p = stock.trade_plan;
  if (!p) {
    return (
      <div className="panel flex items-start gap-3 p-4 text-sm text-muted-foreground">
        <Crosshair className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p>
          Entry, stop loss and targets are shown only for stocks rated Bullish or Strong Bullish. {stock.symbol} is
          currently {stock.signal.label}.
        </p>
      </div>
    );
  }
  const m = p.multiples;
  // Position of each level on a simple horizontal ladder (stop at 0%, Target 2 at 100%).
  const span = p.target2 - p.stop;
  const at = (v: number) => `${((v - p.stop) / span) * 100}%`;

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="eyebrow flex items-center gap-1.5">
            <Crosshair className="h-3.5 w-3.5" aria-hidden /> ATR trade plan (educational)
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Based on ATR(14) of ₹{price(p.atr)} — the stock's average daily range.
          </p>
        </div>
        <span className="num rounded bg-secondary px-2 py-1 text-xs">
          Reward : risk 1:{p.rr1.toFixed(1)} / 1:{p.rr2.toFixed(1)}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Level
          label="Entry"
          value={price(p.entry)}
          sub={`last close · dip zone to ₹${price(p.entry_zone_low)}`}
        />
        <Level label="Stop loss" value={price(p.stop)} sub={`${pct(p.stop_pct)} · ${m.stop_atr}× ATR below`} tone="bear" />
        <Level label="Target 1" value={price(p.target1)} sub={`${pct(p.target1_pct)} · ${m.target1_atr}× ATR`} tone="bull" />
        <Level label="Target 2" value={price(p.target2)} sub={`${pct(p.target2_pct)} · ${m.target2_atr}× ATR`} tone="bull" />
      </div>

      <div className="relative mt-6 h-2 rounded-full bg-gradient-to-r from-bear via-flat/40 to-bull" aria-hidden>
        {[
          { v: p.stop, l: "SL" },
          { v: p.entry_zone_low, l: "" },
          { v: p.entry, l: "Entry" },
          { v: p.target1, l: "T1" },
          { v: p.target2, l: "T2" },
        ].map((x, i) => (
          <div key={i} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: at(x.v) }}>
            <div className={cn("h-4 w-0.5 bg-foreground", !x.l && "h-3 opacity-50")} />
            {x.l && <div className="num absolute left-1/2 top-5 -translate-x-1/2 text-[10px] text-muted-foreground">{x.l}</div>}
          </div>
        ))}
      </div>

      <p className={cn("mt-8 text-sm", p.t1_within_reach ? "text-muted-foreground" : "text-warning-foreground")}>
        {p.t1_within_reach
          ? `Target 1 is within the typical move left this month (about ₹${price(p.typical_move_left)} over ${stock.indicators.days_left} trading days).`
          : `Target 1 is further than the typical move left this month (about ₹${price(p.typical_move_left)} over ${stock.indicators.days_left} trading days), so it may take longer than this month.`}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Mechanical levels from a simple rule, not a recommendation. Gaps can jump past a stop. See how these levels did
        in past months on the{" "}
        <Link to="/backtest" className="underline hover:text-foreground">
          backtest page
        </Link>
        .
      </p>
    </div>
  );
}
