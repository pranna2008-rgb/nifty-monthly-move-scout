import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";

import { ErrorBlock, LoadingBlock, SectionTitle } from "@/components/common/ui-bits";
import { EntryRetests } from "@/components/dashboard/EntryRetests";
import { MarketContext } from "@/components/dashboard/MarketContext";
import { StockTable } from "@/components/dashboard/StockTable";
import { TopMovers } from "@/components/dashboard/TopMovers";
import { metaQuery, summaryQuery, universesQuery } from "@/lib/data";
import { isStockUniverse, stocksForUniverse, universeLabel, UNIVERSE_OPTIONS } from "@/lib/universes";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/")({
  validateSearch: zodValidator(
    z.object({ universe: fallback(z.string(), "nifty50").default("nifty50") }),
  ),
  head: () => ({
    meta: [
      { title: "Nifty 50 + Sensex Monthly Mover Scanner — Dashboard" },
      {
        name: "description",
        content:
          "Choose Nifty 50, Sensex or both to view unique stocks scored daily for estimated ±2% month-end moves. Free and educational.",
      },
      { property: "og:title", content: "Nifty 50 + Sensex Monthly Mover Scanner" },
      {
        property: "og:description",
        content: "Which Nifty 50 or Sensex stocks could move ±2% by month-end? Choose one or both indices.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { universe: requestedUniverse } = Route.useSearch();
  const universe = isStockUniverse(requestedUniverse) ? requestedUniverse : "nifty50";
  const navigate = Route.useNavigate();
  const meta = useQuery(metaQuery);
  const summary = useQuery(summaryQuery);
  const memberships = useQuery(universesQuery);

  if (meta.isPending || summary.isPending || memberships.isPending)
    return <LoadingBlock className="min-h-[50vh]" />;
  if (meta.isError || summary.isError || memberships.isError || !meta.data || !summary.data || !memberships.data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorBlock
          message={(meta.error ?? summary.error ?? memberships.error)?.message ?? "Unknown error"}
          onRetry={() => {
            void meta.refetch();
            void summary.refetch();
            void memberships.refetch();
          }}
        />
      </div>
    );
  }

  const stocks = stocksForUniverse(summary.data.stocks, universe, memberships.data);
  const selectedLabel = universeLabel(universe);
  return (
    <>
      <MarketContext meta={meta.data} stocks={stocks} />
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        <section className="panel grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center">
          <div className="min-w-0">
            <div className="eyebrow">{stocks.length} unique stocks · shareable selection</div>
            <h2 className="mt-1 font-display text-xl font-semibold">Choose stock universe</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Stocks in both indices appear once in the combined view.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="stock-universe">Stock universe</Label>
            <Select
              value={universe}
              onValueChange={(value) => {
                if (isStockUniverse(value)) {
                  void navigate({ search: (previous) => ({ ...previous, universe: value }) });
                }
              }}
            >
              <SelectTrigger id="stock-universe" aria-label="Stock universe">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UNIVERSE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </section>
        <EntryRetests stocks={stocks} />
        <TopMovers stocks={stocks} />
        <section>
          <SectionTitle eyebrow={`${stocks.length} unique constituents`} title={`${selectedLabel} scanner`} />
          <StockTable stocks={stocks} />
        </section>
      </div>
    </>
  );
}
