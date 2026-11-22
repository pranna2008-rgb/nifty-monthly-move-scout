/** Semicircle gauge for the −100..+100 score plus the three probability bars. */
import type { StockDetail } from "@/lib/data";
import { prob, signedNum, labelTone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SignalBadge } from "@/components/common/ui-bits";

const BANDS: { from: number; to: number; cls: string }[] = [
  { from: -100, to: -40, cls: "stroke-bear" },
  { from: -40, to: -15, cls: "stroke-bear/50" },
  { from: -15, to: 15, cls: "stroke-flat/40" },
  { from: 15, to: 40, cls: "stroke-bull/50" },
  { from: 40, to: 100, cls: "stroke-bull" },
];

const CX = 110, CY = 105, R = 88;
const angle = (v: number) => Math.PI - ((v + 100) / 200) * Math.PI;
const pt = (v: number, r = R) => [CX + r * Math.cos(angle(v)), CY - r * Math.sin(angle(v))] as const;

function arc(from: number, to: number) {
  const [x1, y1] = pt(from);
  const [x2, y2] = pt(to);
  return `M${x1.toFixed(2)},${y1.toFixed(2)} A${R},${R} 0 0 1 ${x2.toFixed(2)},${y2.toFixed(2)}`;
}

export function SignalGauge({ stock }: { stock: StockDetail }) {
  const { score, label, confidence, confidence_label } = stock.signal;
  const [nx, ny] = pt(score, R - 18);
  const tone = labelTone(label);
  const probs = [
    { k: "≥ +2% up", v: stock.p_up, cls: "bg-bull", text: "text-bull" },
    { k: "within ±2%", v: stock.p_flat, cls: "bg-flat/60", text: "text-muted-foreground" },
    { k: "≤ −2% down", v: stock.p_down, cls: "bg-bear", text: "text-bear" },
  ];
  return (
    <div className="panel p-4 sm:p-5">
      <div className="eyebrow">Signal score</div>
      <svg viewBox="0 0 220 125" className="mx-auto mt-2 w-full max-w-[280px]" role="img" aria-label={`Score ${score}, ${label}`}>
        {BANDS.map((b) => (
          <path key={b.from} d={arc(b.from + 1, b.to - 1)} className={cn("fill-none", b.cls)} strokeWidth={14} strokeLinecap="butt" />
        ))}
        <line x1={CX} y1={CY} x2={nx} y2={ny} className="stroke-foreground" strokeWidth={2.5} strokeLinecap="round" />
        <circle cx={CX} cy={CY} r={5} className="fill-foreground" />
        <text x={14} y={122} className="fill-muted-foreground num" fontSize={9}>−100</text>
        <text x={190} y={122} className="fill-muted-foreground num" fontSize={9}>+100</text>
      </svg>
      <div className="-mt-1 text-center">
        <div className={cn("num text-4xl font-semibold", tone === "bull" ? "text-bull" : tone === "bear" ? "text-bear" : "")}>
          {signedNum(score)}
        </div>
        <div className="mt-1 flex items-center justify-center gap-2">
          <SignalBadge label={label} />
          <span className="text-xs text-muted-foreground">
            {confidence_label} confidence ({confidence}/100)
          </span>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <div className="eyebrow">Month-end probabilities (estimates)</div>
        {probs.map((p) => (
          <div key={p.k}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="text-muted-foreground">P(finish {p.k})</span>
              <span className={cn("num font-medium", p.text)}>{prob(p.v)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full", p.cls)} style={{ width: `${Math.max(1, p.v * 100)}%` }} />
            </div>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">
          Measured from this month's first close. With {stock.indicators.days_left} trading day
          {stock.indicators.days_left === 1 ? "" : "s"} left, the month-to-date move of the stock weighs heavily.
        </p>
      </div>
    </div>
  );
}
