import type { StockUniverse, UniverseData } from "@/lib/data";

export const UNIVERSE_OPTIONS: { value: StockUniverse; label: string }[] = [
  { value: "nifty50", label: "Nifty 50" },
  { value: "sensex", label: "Sensex" },
  { value: "both", label: "Both indices" },
];

export function isStockUniverse(value: string): value is StockUniverse {
  return value === "nifty50" || value === "sensex" || value === "both";
}

export function universeLabel(value: StockUniverse): string {
  return UNIVERSE_OPTIONS.find((option) => option.value === value)?.label ?? "Nifty 50";
}

/** Filters a stock list by index membership and guarantees one row per symbol. */
export function stocksForUniverse<T extends { symbol: string }>(
  stocks: T[],
  universe: StockUniverse,
  memberships: UniverseData,
): T[] {
  const allowed = new Set(memberships[universe]);
  const seen = new Set<string>();
  const selected: T[] = [];

  for (const stock of stocks) {
    if (!allowed.has(stock.symbol) || seen.has(stock.symbol)) continue;
    seen.add(stock.symbol);
    selected.push(stock);
  }

  return selected;
}