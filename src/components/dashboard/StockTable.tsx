import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { useLiveMap } from "@/hooks/use-live";
import { SIGNAL_LABELS, type SignalLabel, type StockRow } from "@/lib/data";
import { fixed, isNum, istTime, pct, price, prob, signedNum, toneOf, TONE_TEXT } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EstimateNote, SignalBadge } from "@/components/common/ui-bits";

type SortKey =
  | "symbol"
  | "price"
  | "change_1d"
  | "mtd"
  | "score"
  | "p_up"
  | "p_down"
  | "p_flat"
  | "p_move"
  | "rsi"
  | "trend"
  | "confidence";

const COLUMNS: { key: SortKey; label: string; align?: "right"; title?: string }[] = [
  { key: "symbol", label: "Stock" },
  { key: "price", label: "Price", align: "right" },
  { key: "change_1d", label: "1D", align: "right" },
  { key: "mtd", label: "MTD", align: "right", title: "Change since this month's first close" },
  { key: "score", label: "Signal", title: "Score from −100 to +100" },
  { key: "p_up", label: "P(≥+2%)", align: "right", title: "Estimated probability of finishing the month at least 2% up" },
  { key: "p_down", label: "P(≤−2%)", align: "right", title: "Estimated probability of finishing the month at least 2% down" },
  { key: "p_flat", label: "P(±2%)", align: "right", title: "Estimated probability of staying within ±2%" },
  { key: "rsi", label: "RSI", align: "right" },
  { key: "trend", label: "Trend" },
  { key: "confidence", label: "Conf.", align: "right" },
];
// Non-sortable column for the ATR trade plan (bullish stocks only).
const PLAN_TITLE = "ATR plan for bullish stocks: stop 1.5×ATR below last close, Target 1 1.5×ATR above";

const selectCls =
  "h-9 rounded-md border border-input bg-card px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

export function StockTable({ stocks }: { stocks: StockRow[] }) {
  const [query, setQuery] = useState("");
  const [signal, setSignal] = useState<"all" | SignalLabel>("all");
  const [sector, setSector] = useState("all");
  const [moversOnly, setMoversOnly] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "score", dir: -1 });

  const sectors = useMemo(() => Array.from(new Set(stocks.map((s) => s.sector))).sort(), [stocks]);

  const live = useLiveMap();
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = stocks.filter(
      (s) =>
        (!q || s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) &&
        (signal === "all" || s.label === signal) &&
        (sector === "all" || s.sector === sector) &&
        (!moversOnly || s.p_move >= 0.6),
    );
    const val = (s: StockRow) => s[sort.key];
    return filtered.sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      if (typeof va === "string" || typeof vb === "string")
        return String(va).localeCompare(String(vb)) * sort.dir;
      if (!isNum(va as number)) return 1;
      if (!isNum(vb as number)) return -1;
      return ((va as number) - (vb as number)) * sort.dir;
    });
  }, [stocks, query, signal, sector, moversOnly, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "symbol" || key === "trend" ? 1 : -1 }));

  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <label className="relative min-w-[180px] flex-1">
          <span className="sr-only">Search stocks</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol or company"
            className="h-9 w-full rounded-md border border-input bg-card pl-8 pr-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
        <select aria-label="Filter by signal" value={signal} onChange={(e) => setSignal(e.target.value as typeof signal)} className={selectCls}>
          <option value="all">All signals</option>
          {SIGNAL_LABELS.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
        <select aria-label="Filter by sector" value={sector} onChange={(e) => setSector(e.target.value)} className={selectCls}>
          <option value="all">All sectors</option>
          {sectors.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <label className="inline-flex h-9 cursor-pointer select-none items-center gap-2 rounded-md border border-input bg-card px-3 text-sm">
          <input type="checkbox" checked={moversOnly} onChange={(e) => setMoversOnly(e.target.checked)} className="accent-primary" />
          Likely movers (P(±2% move) ≥ 60%)
        </label>
        <span className="num ml-auto text-xs text-muted-foreground">{rows.length} / {stocks.length}</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] text-sm">
          <thead>
            <tr className="border-b border-border bg-surface text-left">
              {COLUMNS.map((c, i) => {
                const active = sort.key === c.key;
                const Icon = !active ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    title={c.title}
                    aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
                    className={cn(
                      "whitespace-nowrap px-3 py-2.5 font-medium",
                      c.align === "right" && "text-right",
                      i === 0 && "sticky left-0 z-10 bg-surface",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(c.key)}
                      className={cn(
                        "inline-flex items-center gap-1 text-xs uppercase tracking-wide",
                        active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {c.label}
                      <Icon className="h-3 w-3" />
                    </button>
                  </th>
                );
              })}
              <th scope="col" title={PLAN_TITLE} className="whitespace-nowrap px-3 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Stop → T1
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.symbol} className="group border-b border-border/60 last:border-0 hover:bg-muted/50">
                <td className="sticky left-0 z-10 bg-card px-3 py-2.5 group-hover:bg-muted">
                  <Link to="/stock/$symbol" params={{ symbol: s.slug }} className="block min-w-[150px]">
                    <span className="font-semibold hover:text-primary">{s.symbol}</span>
                    <span className="block max-w-[170px] truncate text-xs text-muted-foreground">{s.name}</span>
                  </Link>
                </td>
                <td
                  className="num px-3 py-2.5 text-right"
                  title={live.get(s.symbol)?.bar_time ? `Latest price at ${istTime(live.get(s.symbol)?.bar_time ?? "")}` : "Last close"}
                >
                  {price(live.get(s.symbol)?.price ?? s.price)}
                </td>
                <td className={cn("num px-3 py-2.5 text-right", TONE_TEXT[toneOf(live.get(s.symbol)?.change_1d ?? s.change_1d)])}>
                  {pct(live.get(s.symbol)?.change_1d ?? s.change_1d)}
                </td>
                <td className={cn("num px-3 py-2.5 text-right", TONE_TEXT[toneOf(s.mtd)])}>{pct(s.mtd)}</td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className={cn("num w-9 text-right font-medium", TONE_TEXT[toneOf(s.score)])}>{signedNum(s.score)}</span>
                    <SignalBadge label={s.label} />
                  </div>
                </td>
                <td className="num px-3 py-2.5 text-right text-bull">{prob(s.p_up)}</td>
                <td className="num px-3 py-2.5 text-right text-bear">{prob(s.p_down)}</td>
                <td className="num px-3 py-2.5 text-right text-muted-foreground">{prob(s.p_flat)}</td>
                <td className={cn("num px-3 py-2.5 text-right", isNum(s.rsi) && s.rsi >= 70 ? "text-bear" : isNum(s.rsi) && s.rsi <= 30 ? "text-bull" : "")}>{fixed(s.rsi)}</td>
                <td className={cn("px-3 py-2.5", s.trend === "Uptrend" ? "text-bull" : s.trend === "Downtrend" ? "text-bear" : "text-muted-foreground")}>{s.trend}</td>
                <td className="num px-3 py-2.5 text-right text-muted-foreground" title={`${s.confidence_label} confidence`}>{s.confidence}</td>
                <td className="num whitespace-nowrap px-3 py-2.5 text-right text-xs">
                  {s.trade_plan ? (
                    <>
                      <span className="text-bear">{price(s.trade_plan.stop)}</span>
                      <span className="text-muted-foreground"> → </span>
                      <span className="text-bull">{price(s.trade_plan.target1)}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length + 1} className="px-3 py-10 text-center text-muted-foreground">
                  No stocks match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="border-t border-border p-3">
        <EstimateNote />
      </div>
    </div>
  );
}
