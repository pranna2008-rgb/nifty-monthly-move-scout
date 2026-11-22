/**
 * Candlestick chart with 20/50/200-DMA and Bollinger Bands, plus RSI and MACD panes.
 * Uses TradingView's free lightweight-charts, loaded only in the browser.
 */
import { useEffect, useRef, useState } from "react";

import { useTheme } from "@/hooks/use-theme";
import { tokenColor } from "@/lib/chart-colors";
import type { StockDetail } from "@/lib/data";
import { cn } from "@/lib/utils";

type Overlay = "sma20" | "sma50" | "sma200" | "bb";
const OVERLAYS: { key: Overlay; label: string; swatch: string }[] = [
  { key: "sma20", label: "20-DMA", swatch: "bg-chart-1" },
  { key: "sma50", label: "50-DMA", swatch: "bg-chart-2" },
  { key: "sma200", label: "200-DMA", swatch: "bg-chart-3" },
  { key: "bb", label: "Bollinger (20,2)", swatch: "bg-chart-4" },
];

export function PriceChart({ chart }: { chart: StockDetail["chart"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();
  const [show, setShow] = useState<Record<Overlay, boolean>>({ sma20: true, sma50: true, sma200: true, bb: true });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    import("lightweight-charts")
      .then(({ createChart, CandlestickSeries, LineSeries, HistogramSeries, LineStyle }) => {
        if (disposed || !ref.current) return;
        const c = tokenColor;
        const api = createChart(ref.current, {
          autoSize: true,
          layout: {
            background: { color: "transparent" },
            textColor: c("--muted-foreground"),
            fontFamily: "IBM Plex Mono, monospace",
            fontSize: 11,
            panes: { separatorColor: c("--border"), enableResize: false },
            attributionLogo: false,
          },
          grid: { vertLines: { color: c("--border", 0.4) }, horzLines: { color: c("--border", 0.4) } },
          rightPriceScale: { borderColor: c("--border") },
          timeScale: { borderColor: c("--border") },
        });

        const d = chart.dates;
        const line = (vals: (number | null)[]) =>
          vals.flatMap((v, i) => (v === null ? [] : [{ time: d[i] as string, value: v }]));

        const candles = api.addSeries(CandlestickSeries, {
          upColor: c("--bull"),
          downColor: c("--bear"),
          wickUpColor: c("--bull"),
          wickDownColor: c("--bear"),
          borderVisible: false,
        });
        candles.setData(
          d.flatMap((t, i) => {
            const o = chart.open[i], h = chart.high[i], l = chart.low[i], cl = chart.close[i];
            return o == null || h == null || l == null || cl == null ? [] : [{ time: t, open: o, high: h, low: l, close: cl }];
          }),
        );

        const lineOpts = { lineWidth: 1 as const, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
        if (show.bb) {
          for (const k of ["bb_up", "bb_low"] as const)
            api.addSeries(LineSeries, { ...lineOpts, color: c("--chart-4", 0.8), lineStyle: LineStyle.Dashed }).setData(line(chart[k]));
        }
        if (show.sma20) api.addSeries(LineSeries, { ...lineOpts, color: c("--chart-1") }).setData(line(chart.sma20));
        if (show.sma50) api.addSeries(LineSeries, { ...lineOpts, color: c("--chart-2") }).setData(line(chart.sma50));
        if (show.sma200) api.addSeries(LineSeries, { ...lineOpts, lineWidth: 2, color: c("--chart-3") }).setData(line(chart.sma200));

        // RSI pane
        const rsi = api.addSeries(LineSeries, { ...lineOpts, color: c("--chart-5"), lastValueVisible: true }, 1);
        rsi.setData(line(chart.rsi));
        for (const lvl of [70, 30])
          rsi.createPriceLine({ price: lvl, color: c("--muted-foreground", 0.6), lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: "" });

        // MACD pane
        api.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, 2).setData(
          chart.macd_hist.flatMap((v, i) =>
            v === null ? [] : [{ time: d[i] as string, value: v, color: v >= 0 ? c("--bull", 0.6) : c("--bear", 0.6) }],
          ),
        );
        api.addSeries(LineSeries, { ...lineOpts, color: c("--chart-2") }, 2).setData(line(chart.macd));
        api.addSeries(LineSeries, { ...lineOpts, color: c("--chart-1") }, 2).setData(line(chart.macd_signal));

        const panes = api.panes();
        panes[1]?.setHeight(90);
        panes[2]?.setHeight(100);
        api.timeScale().fitContent();
        cleanup = () => api.remove();
      })
      .catch(() => setFailed(true));
    return () => {
      disposed = true;
      cleanup();
    };
  }, [chart, theme, show]);

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {OVERLAYS.map((o) => (
          <button
            key={o.key}
            type="button"
            aria-pressed={show[o.key]}
            onClick={() => setShow((s) => ({ ...s, [o.key]: !s[o.key] }))}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-opacity",
              show[o.key] ? "border-border bg-secondary" : "border-transparent opacity-50",
            )}
          >
            <span className={cn("h-0.5 w-3 rounded", o.swatch)} />
            {o.label}
          </button>
        ))}
      </div>
      {failed ? (
        <p className="py-20 text-center text-sm text-muted-foreground">Chart failed to load.</p>
      ) : (
        <div ref={ref} className="h-[440px] w-full sm:h-[540px]" />
      )}
      <div className="mt-1 flex gap-4 text-[11px] text-muted-foreground">
        <span>Panes: price · RSI(14) with 70/30 · MACD(12,26,9)</span>
      </div>
    </div>
  );
}
