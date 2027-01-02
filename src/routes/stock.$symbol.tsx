import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { EstimateNote, ErrorBlock, LoadingBlock, SignalBadge } from "@/components/common/ui-bits";
import { ModelDrivers, WhyThisSignal } from "@/components/stock/Explanation";
import { IndicatorGrid } from "@/components/stock/IndicatorGrid";
import { ReturnHistogram, SeasonalityCard } from "@/components/stock/MonthlyCharts";
import { PriceChart } from "@/components/stock/PriceChart";
import { SignalGauge } from "@/components/stock/SignalGauge";
import { TradePlanCard } from "@/components/stock/TradePlanCard";
import { useLiveMap } from "@/hooks/use-live";
import { stockQuery } from "@/lib/data";
import { dateLabel, istTime, pct, price, toneOf, TONE_TEXT } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/stock/$symbol")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.symbol} — month-end move probabilities | Nifty + Sensex Scanner` },
      { name: "description", content: `Signal score, ±2% month-end probabilities, chart and plain-English explanation for ${params.symbol}.` },
      { property: "og:title", content: `${params.symbol} — Nifty 50 + Sensex Monthly Mover Scanner` },
      { property: "og:description", content: `Why ${params.symbol} has its current signal, with chart, RSI, MACD and seasonality.` },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StockPage,
});

function StockPage() {
  const { symbol } = Route.useParams();
  const q = useQuery(stockQuery(symbol));
  const liveMap = useLiveMap();

  if (q.isPending) return <LoadingBlock className="min-h-[50vh]" />;
  if (q.isError || !q.data)
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorBlock message={q.error?.message ?? `No data for ${symbol}`} onRetry={() => void q.refetch()} />
      </div>
    );

  const s = q.data;
  const live = liveMap.get(s.symbol);
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All stocks
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
        <div className="eyebrow">{s.sector} · prices as of {dateLabel(s.as_of)}</div>
          <h1 className="mt-1 font-display text-3xl font-semibold sm:text-4xl">{s.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="num text-muted-foreground">NSE: {s.symbol}</span>
            <SignalBadge label={s.signal.label} />
            {s.indices?.map((indexName) => (
              <span key={indexName} className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
                {indexName}
              </span>
            ))}
          </div>
        </div>
        <div className="text-right">
          <div className="num text-3xl font-semibold">₹{price(live?.price ?? s.price)}</div>
          <div className="num text-sm">
            <span className={TONE_TEXT[toneOf(live?.change_1d ?? s.change_1d)]}>{pct(live?.change_1d ?? s.change_1d, 2)} 1D</span>
            {" · "}
            <span className={cn(TONE_TEXT[toneOf(s.mtd)])}>{pct(s.mtd)} MTD</span>
          </div>
          {live?.bar_time && <div className="num text-xs text-muted-foreground">latest price {istTime(live.bar_time)}</div>}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="panel p-3 sm:p-4">
          <PriceChart chart={s.chart} />
        </div>
        <SignalGauge stock={s} />
      </div>
      <TradePlanCard stock={s} />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <WhyThisSignal stock={s} />
        <ModelDrivers stock={s} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ReturnHistogram stock={s} />
        <SeasonalityCard stock={s} />
      </div>
      <IndicatorGrid stock={s} />
      <EstimateNote />
    </div>
  );
}
