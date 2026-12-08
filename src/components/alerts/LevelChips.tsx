/** Small chips showing which trade-plan levels a stock has reached (from the intraday check). */
import type { LivePlanStatus } from "@/lib/data";
import { cn } from "@/lib/utils";

function Chip({ on, tone, children }: { on: boolean; tone: "bull" | "bear" | "flat"; children: string }) {
  return (
    <span
      className={cn(
        "inline-flex whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium",
        !on && "text-muted-foreground/50",
        on && tone === "bull" && "bg-bull-soft text-bull",
        on && tone === "bear" && "bg-bear-soft text-bear",
        on && tone === "flat" && "bg-flat-soft text-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function LevelChips({ p }: { p: LivePlanStatus }) {
  const retested = Boolean(p.entry_retest_at) && !p.stop_hit;
  return (
    <span className="flex flex-wrap gap-1">
      <Chip on={retested} tone="flat">{p.entry_retest ? "Retesting now" : retested ? "Retested" : "Retest"}</Chip>
      <Chip on={p.in_buy_zone} tone="flat">{p.in_buy_zone ? "In buy zone" : "Buy zone"}</Chip>
      <Chip on={p.stop_hit} tone="bear">{p.stop_hit ? "Stop hit" : "Stop"}</Chip>
      <Chip on={p.target1_hit} tone="bull">{p.target1_hit ? "T1 hit" : "T1"}</Chip>
      <Chip on={p.target2_hit} tone="bull">{p.target2_hit ? "T2 hit" : "T2"}</Chip>
    </span>
  );
}

