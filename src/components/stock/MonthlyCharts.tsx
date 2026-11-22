/** Historical monthly-return histogram and calendar-month seasonality. */
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { StockDetail } from "@/lib/data";
import { isNum, monthLong, monthShort, pct } from "@/lib/format";
import { Stat } from "@/components/common/ui-bits";

const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 6,
  fontSize: 12,
  color: "var(--popover-foreground)",
};

export function ReturnHistogram({ stock }: { stock: StockDetail }) {
  const m = stock.monthly;
  const data = m.histogram.map((b, i) => ({
    name:
      i === 0
        ? `≤${Math.round(b.to * 100)}%`
        : i === m.histogram.length - 1
          ? `≥${Math.round(b.from * 100)}%`
          : `${Math.round(b.from * 100)}…${Math.round(b.to * 100)}`,
    count: b.count,
    mid: (b.from + b.to) / 2,
  }));
  return (
    <div className="panel p-4 sm:p-5">
      <div className="eyebrow">Historical monthly returns</div>
      <p className="mt-1 text-sm text-muted-foreground">
        {m.n_months} complete months, first close → last close.
      </p>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Months ≥ +2%" value={pct(m.pct_up, 0, false)} tone="bull" />
        <Stat label="Months ≤ −2%" value={pct(m.pct_down, 0, false)} tone="bear" />
        <Stat label="Avg range" value={pct(m.avg_range, 1, false)} sub="high–low / first close" />
      </div>
      <div className="mt-4 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} interval={0} angle={-40} textAnchor="end" height={44} />
            <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--muted)" }} formatter={(v) => [`${v} months`, "Count"]} />
            <Bar dataKey="count" radius={[3, 3, 0, 0]}>
              {data.map((d) => (
                <Cell key={d.name} fill={d.mid >= 0.02 ? "var(--bull)" : d.mid <= -0.02 ? "var(--bear)" : "var(--flat)"} fillOpacity={0.85} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function SeasonalityCard({ stock }: { stock: StockDetail }) {
  const s = stock.seasonality;
  const data = s.by_month.map((b) => ({ name: monthShort(b.month), avg: isNum(b.avg) ? b.avg * 100 : 0, month: b.month, n: b.n }));
  return (
    <div className="panel p-4 sm:p-5">
      <div className="eyebrow">Seasonality</div>
      <p className="mt-1 text-sm text-muted-foreground">
        Average return by calendar month. {monthLong(s.month)} is highlighted.
      </p>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat label={`${monthShort(s.month)} average`} value={pct(s.avg)} tone={isNum(s.avg) && s.avg < 0 ? "bear" : "bull"} sub={`${s.n} years`} />
        <Stat label="Finished ≥ +2%" value={pct(s.pct_up, 0, false)} />
        <Stat label="Finished ≤ −2%" value={pct(s.pct_down, 0, false)} />
      </div>
      <div className="mt-4 h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} interval={0} />
            <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickFormatter={(v: number) => `${v.toFixed(0)}%`} />
            <ReferenceLine y={0} stroke="var(--border)" />
            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--muted)" }} formatter={(v: number) => [`${v.toFixed(2)}%`, "Avg return"]} />
            <Bar dataKey="avg" radius={[3, 3, 0, 0]}>
              {data.map((d) => (
                <Cell key={d.name} fill={d.avg >= 0 ? "var(--bull)" : "var(--bear)"} fillOpacity={d.month === s.month ? 1 : 0.35} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {s.years.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {s.years.map((y) => (
            <span key={y.year} className={`num rounded px-1.5 py-0.5 text-[11px] ${y.ret >= 0 ? "bg-bull-soft text-bull" : "bg-bear-soft text-bear"}`}>
              {monthShort(s.month)} {y.year}: {pct(y.ret)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
