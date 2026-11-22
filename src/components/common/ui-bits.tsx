/** Small shared display components. */
import { AlertTriangle, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

import type { SignalLabel } from "@/lib/data";
import { isNum, labelTone, prob, type Tone } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE_CHIP: Record<Tone, string> = {
  bull: "bg-bull-soft text-bull",
  bear: "bg-bear-soft text-bear",
  flat: "bg-flat-soft text-flat",
};

export function SignalBadge({ label, className }: { label: SignalLabel; className?: string }) {
  const tone = labelTone(label);
  const strong = label.startsWith("Strong");
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        TONE_CHIP[tone],
        strong && "ring-1 ring-current/30",
        className,
      )}
    >
      <span aria-hidden>{tone === "bull" ? "▲" : tone === "bear" ? "▼" : "◆"}</span>
      {label}
    </span>
  );
}

export function ToneChip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={cn("inline-flex rounded px-1.5 py-0.5 text-xs font-medium", TONE_CHIP[tone])}>
      {children}
    </span>
  );
}

/** Stacked bar of P(down) / P(flat) / P(up). */
export function ProbBar({
  pDown,
  pFlat,
  pUp,
  className,
}: {
  pDown: number;
  pFlat: number;
  pUp: number;
  className?: string;
}) {
  return (
    <div
      className={cn("flex h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
      role="img"
      aria-label={`Down ${prob(pDown)}, flat ${prob(pFlat)}, up ${prob(pUp)}`}
    >
      <div className="bg-bear" style={{ width: `${pDown * 100}%` }} />
      <div className="bg-flat/50" style={{ width: `${pFlat * 100}%` }} />
      <div className="bg-bull" style={{ width: `${pUp * 100}%` }} />
    </div>
  );
}

export function Sparkline({ values, tone }: { values: (number | null)[]; tone: Tone }) {
  const pts = values.filter(isNum);
  if (pts.length < 2) return null;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const w = 72;
  const h = 22;
  const d = pts
    .map((v, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - ((v - min) / (max - min || 1)) * h;
      return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="overflow-visible">
      <path
        d={d}
        fill="none"
        strokeWidth={1.5}
        className={tone === "bull" ? "stroke-bull" : tone === "bear" ? "stroke-bear" : "stroke-flat"}
      />
    </svg>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
}) {
  return (
    <div className="min-w-0">
      <div className="eyebrow">{label}</div>
      <div
        className={cn(
          "num mt-1 truncate text-lg font-medium",
          tone === "bull" && "text-bull",
          tone === "bear" && "text-bear",
        )}
      >
        {value}
      </div>
      {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

export function LoadingBlock({ label = "Loading data…", className }: { label?: string; className?: string }) {
  return (
    <div className={cn("flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground", className)}>
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      {label}
    </div>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="panel flex flex-col items-center gap-3 px-6 py-12 text-center">
      <AlertTriangle className="h-6 w-6 text-warning" aria-hidden />
      <div>
        <p className="font-medium">We couldn't load the latest data</p>
        <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          The daily update may still be running, or the data source is temporarily unavailable.
        </p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function SectionTitle({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
        <h2 className="font-display text-xl font-semibold sm:text-2xl">{title}</h2>
      </div>
      {children}
    </div>
  );
}

export function EstimateNote({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      Probabilities are model estimates from historical patterns — not guarantees. Moves are measured
      from each month's first trading-day close.
    </p>
  );
}
