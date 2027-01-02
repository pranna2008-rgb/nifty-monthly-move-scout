import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ErrorBlock, LoadingBlock, SectionTitle, SignalBadge, Stat } from "@/components/common/ui-bits";
import { backtestQuery, metaQuery, type BacktestMiss } from "@/lib/data";
import { pct, periodLabel, prob, signedNum, toneOf, TONE_TEXT } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/backtest")({
  head: () => ({
    meta: [
      { title: "Backtest — Nifty 50 + Sensex Monthly Mover Scanner" },
      { name: "description", content: "How the scanner's signals would have performed in past months: win rates, average returns and the cases where it was wrong." },
      { property: "og:title", content: "Backtest — Nifty 50 + Sensex Monthly Mover Scanner" },
      { property: "og:description", content: "Out-of-sample win rates, returns and misses of past monthly signals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BacktestPage,
});

function Misses({ title, rows }: { title: string; rows: BacktestMiss[] }) {
  return (
    <div className="panel overflow-x-auto p-4">
      <h3 className="mb-3 font-medium">{title}</h3>
      <table className="w-full min-w-[420px] text-sm">
        <thead className="text-left text-xs uppercase text-muted-foreground">
          <tr><th className="py-1">Stock</th><th>Month</th><th>Signal</th><th className="text-right">Score</th><th className="text-right">Actual</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.symbol}-${r.period}`} className="border-t border-border/60">
              <td className="py-1.5 font-medium">{r.symbol}</td>
              <td className="text-muted-foreground">{periodLabel(r.period, true)}</td>
              <td><SignalBadge label={r.label} /></td>
              <td className="num text-right">{signedNum(r.score)}</td>
              <td className={cn("num text-right", TONE_TEXT[toneOf(r.ret)])}>{pct(r.ret)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BacktestPage() {
  const q = useQuery(backtestQuery);
  const meta = useQuery(metaQuery);
  if (q.isPending) return <LoadingBlock className="min-h-[50vh]" />;
  if (q.isError || !q.data) return <div className="mx-auto max-w-3xl px-4 py-16"><ErrorBlock message={q.error?.message ?? "No data"} onRetry={() => void q.refetch()} /></div>;
  const b = q.data;
  if (!b.available) return <p className="py-20 text-center text-muted-foreground">Backtest not available yet.</p>;
  const sc = meta.data?.model.scorecard;
  const curve = (b.months ?? []).map((m) => ({
    month: periodLabel(m.month, true),
    "Top 5 bullish": +(m.equity.top5_bull * 100 - 100).toFixed(1),
    "Top 5 bearish": +(m.equity.top5_bear * 100 - 100).toFixed(1),
    "All unique stocks (equal weight)": +(m.equity.universe * 100 - 100).toFixed(1),
    "Nifty 50": +(m.equity.nifty * 100 - 100).toFixed(1),
  }));

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6">
      <div>
        <div className="eyebrow">Out-of-sample · signal on the {b.signal_day}</div>
        <h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">How past signals actually did</h1>
        <p className="mt-3 max-w-3xl text-muted-foreground">
          Each month, the model was trained only on earlier months, every stock was scored on the month's first
          trading day, and the result was compared with where the stock really finished. No hindsight, no costs included.
        </p>
      </div>

      <div className="panel grid grid-cols-2 gap-6 p-5 lg:grid-cols-4">
        <Stat label="Directional win rate" value={prob(b.directional?.win_rate)} sub={`${b.directional?.n ?? 0} bullish/bearish calls`} />
        <Stat label="Avg return per call" value={pct(b.directional?.avg_signed_ret, 2)} tone={toneOf(b.directional?.avg_signed_ret)} sub="shorts counted as −return" />
        <Stat label="“Likely mover” hit rate" value={prob(b.movers?.hit_rate)} sub={`vs ${prob(b.movers?.base_rate)} for all stocks`} />
        <Stat label="Start-of-month accuracy" value={prob(sc?.start_of_month?.accuracy)} sub={`naive baseline ${prob(sc?.start_of_month?.baseline_accuracy)}`} />
      </div>
      <p className="-mt-6 text-sm text-warning-foreground">
        Honest read: at the start of a month the signals have been close to a coin flip. Accuracy improves later in
        the month mainly because the month-to-date move is already known.
      </p>

      <section>
        <SectionTitle title="Results by signal" />
        <div className="panel overflow-x-auto p-4">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs uppercase text-muted-foreground">
              <tr><th className="py-1">Signal</th><th className="text-right">Calls</th><th className="text-right">Win rate</th><th className="text-right">Hit ±2%</th><th className="text-right">Avg return</th><th className="text-right">Median</th></tr>
            </thead>
            <tbody>
              {(b.by_label ?? []).map((r) => (
                <tr key={r.label} className="border-t border-border/60">
                  <td className="py-2"><SignalBadge label={r.label} /></td>
                  <td className="num text-right">{r.n}</td>
                  <td className="num text-right">{prob(r.win_rate)}</td>
                  <td className="num text-right">{prob(r.hit_2pct)}</td>
                  <td className={cn("num text-right", TONE_TEXT[toneOf(r.avg_ret)])}>{pct(r.avg_ret, 2)}</td>
                  <td className={cn("num text-right", TONE_TEXT[toneOf(r.median_ret)])}>{pct(r.median_ret, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted-foreground">Win = bullish month closed up, bearish closed down, neutral stayed within ±2%.</p>
        </div>
      </section>

      <section>
        <SectionTitle title="Cumulative return (%)" />
        <div className="panel h-80 p-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={curve} margin={{ left: -10, right: 8 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
              <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
              <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line dataKey="Top 5 bullish" stroke="var(--bull)" dot={false} strokeWidth={2} />
              <Line dataKey="Top 5 bearish" stroke="var(--bear)" dot={false} strokeWidth={2} />
        <Line dataKey="All unique stocks (equal weight)" stroke="var(--chart-2)" dot={false} />
              <Line dataKey="Nifty 50" stroke="var(--chart-4)" dot={false} strokeDasharray="4 3" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {b.trade_plan?.available && (
        <section>
          <SectionTitle eyebrow="Bullish signals only" title="ATR trade plan results" />
          <div className="panel p-5">
            <p className="text-sm text-muted-foreground">
              Every past Bullish / Strong Bullish signal was bought at the month's first close, with a stop 1.5× ATR
              below and Target 1 at 1.5× ATR above. If a day touched both, we counted the stop. Trades still open
              were closed at the month's last close.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-6 lg:grid-cols-5">
              <Stat label="Trades" value={b.trade_plan.n ?? 0} />
              <Stat label="Hit Target 1 first" value={prob(b.trade_plan.target1_rate)} tone="bull" />
              <Stat label="Stopped out" value={prob(b.trade_plan.stop_rate)} tone="bear" />
              <Stat label="Closed at month-end" value={prob(b.trade_plan.month_end_rate)} />
              <Stat
                label="Avg result"
                value={`${(b.trade_plan.avg_r ?? 0) >= 0 ? "+" : ""}${(b.trade_plan.avg_r ?? 0).toFixed(2)}R`}
                tone={toneOf(b.trade_plan.avg_r)}
                sub={`${pct(b.trade_plan.avg_ret, 2)} per trade`}
              />
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Reached Target 2 before the stop: {prob(b.trade_plan.target2_rate)}. R = result divided by the amount
              risked (entry − stop). No brokerage, taxes or slippage included.
            </p>
          </div>
        </section>
      )}

      <section>
        <SectionTitle title="Where it was wrong" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Misses title="Bullish calls that fell the most" rows={b.worst_bullish ?? []} />
          <Misses title="Bearish calls that rose the most" rows={b.worst_bearish ?? []} />
        </div>
      </section>
    </div>
  );
}
