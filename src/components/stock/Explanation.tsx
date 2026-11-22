/** Plain-English "why" — the top factors behind the score, and what the model weighed. */
import type { StockDetail } from "@/lib/data";
import { signedNum } from "@/lib/format";
import { cn } from "@/lib/utils";

export function WhyThisSignal({ stock }: { stock: StockDetail }) {
  const factors = stock.signal.factors.filter((f) => Math.abs(f.points) >= 0.5).slice(0, 5);
  const maxAbs = Math.max(10, ...stock.signal.factors.map((f) => Math.abs(f.points)));
  const lead =
    stock.signal.label === "Neutral"
      ? `${stock.symbol} looks neutral: the evidence is mixed or weak.`
      : `${stock.symbol} is rated ${stock.signal.label} mainly because of the factors below.`;
  return (
    <div className="panel p-4 sm:p-5">
      <div className="eyebrow">Why this signal</div>
      <p className="mt-2 text-sm">{lead}</p>
      <ol className="mt-4 space-y-4">
        {factors.map((f, i) => (
          <li key={f.key} className="grid grid-cols-[1.5rem_1fr_auto] gap-x-3">
            <span className="num text-sm text-muted-foreground">{i + 1}.</span>
            <div className="min-w-0">
              <div className="font-medium">{f.title}</div>
              <p className="mt-0.5 text-sm text-muted-foreground">{f.detail}</p>
              <div className="relative mt-2 h-1.5 rounded-full bg-muted">
                <div className="absolute inset-y-0 left-1/2 w-px bg-border" />
                <div
                  className={cn("absolute inset-y-0 rounded-full", f.points >= 0 ? "left-1/2 bg-bull" : "right-1/2 bg-bear")}
                  style={{ width: `${(Math.abs(f.points) / maxAbs) * 50}%` }}
                />
              </div>
            </div>
            <span className={cn("num text-sm font-medium", f.points >= 0 ? "text-bull" : "text-bear")}>
              {signedNum(f.points, 1)}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
        The score is the sum of all factor points (shown as +/− contributions), capped at ±100.
      </p>
    </div>
  );
}

export function ModelDrivers({ stock }: { stock: StockDetail }) {
  const drivers = stock.model_drivers;
  if (!drivers.length) return null;
  const maxAbs = Math.max(0.1, ...drivers.map((d) => Math.abs(d.contribution)));
  return (
    <div className="panel p-4 sm:p-5">
      <div className="eyebrow">Inside the model</div>
      <p className="mt-2 text-sm text-muted-foreground">
        Inputs that pushed the logistic-regression model most towards “up” (green) or “down” (red) today.
      </p>
      <ul className="mt-3 space-y-2.5">
        {drivers.map((d) => (
          <li key={d.feature}>
            <div className="flex justify-between gap-2 text-sm">
              <span className="truncate">{d.label}</span>
              <span className={cn("num", d.contribution >= 0 ? "text-bull" : "text-bear")}>
                {d.contribution >= 0 ? "▲ up" : "▼ down"}
              </span>
            </div>
            <div className="mt-1 h-1 rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full", d.contribution >= 0 ? "bg-bull" : "bg-bear")}
                style={{ width: `${(Math.abs(d.contribution) / maxAbs) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
