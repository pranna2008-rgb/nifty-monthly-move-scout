import type { StockDetail } from "@/lib/data";
import { fixed, isNum, pct, price, toneOf } from "@/lib/format";
import { Stat } from "@/components/common/ui-bits";

export function IndicatorGrid({ stock }: { stock: StockDetail }) {
  const i = stock.indicators;
  const rs = stock.relative_strength;
  const rsiNote = isNum(i.rsi14) ? (i.rsi14 >= 70 ? "overbought" : i.rsi14 <= 30 ? "oversold" : "neutral zone") : "";
  const vsMa = (ma: number | null) => (isNum(ma) && isNum(stock.price) ? stock.price / ma - 1 : null);
  return (
    <div className="panel p-4 sm:p-5">
      <div className="eyebrow">Technical snapshot</div>
      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
        <Stat label="RSI (14)" value={fixed(i.rsi14)} sub={rsiNote} />
        <Stat label="MACD hist." value={fixed(i.macd_hist, 2)} tone={toneOf(i.macd_hist)} sub={`MACD ${fixed(i.macd, 2)} / sig ${fixed(i.macd_signal, 2)}`} />
        <Stat label="ADX (14)" value={fixed(i.adx)} sub={`+DI ${fixed(i.plus_di)} · −DI ${fixed(i.minus_di)}`} />
        <Stat label="ATR (14)" value={price(i.atr14)} sub={`${pct(i.atr_pct, 1, false)} of price / day`} />
        <Stat label="vs 20-DMA" value={pct(vsMa(i.sma20))} tone={toneOf(vsMa(i.sma20))} sub={`₹${price(i.sma20)}`} />
        <Stat label="vs 50-DMA" value={pct(vsMa(i.sma50))} tone={toneOf(vsMa(i.sma50))} sub={`₹${price(i.sma50)}`} />
        <Stat label="vs 200-DMA" value={pct(vsMa(i.sma200))} tone={toneOf(vsMa(i.sma200))} sub={`₹${price(i.sma200)}`} />
        <Stat label="Bollinger %B" value={fixed(i.bb_pctb, 2)} sub={`₹${price(i.bb_low)} – ₹${price(i.bb_up)}`} />
        <Stat label="Volume trend" value={isNum(i.vol_ratio) ? `${i.vol_ratio.toFixed(2)}×` : "—"} sub="20d avg vs 50d avg" />
        <Stat label="From 52w high" value={pct(i.dist_high52)} tone="bear" sub={`high ₹${price(i.high52)}`} />
        <Stat label="From 52w low" value={pct(i.dist_low52)} tone="bull" sub={`low ₹${price(i.low52)}`} />
        <Stat label="Trend" value={stock.trend} />
      </div>
      <div className="mt-6 border-t border-border pt-4">
        <div className="eyebrow">Relative strength vs Nifty 50</div>
        <div className="mt-3 grid grid-cols-3 gap-4">
          {(["1m", "3m", "6m"] as const).map((k) => (
            <Stat
              key={k}
              label={k.toUpperCase()}
              value={pct(rs[k])}
              tone={toneOf(rs[k])}
              sub={`stock ${pct(rs[`ret_${k}`])}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
