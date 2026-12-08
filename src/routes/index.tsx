import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { ErrorBlock, LoadingBlock, SectionTitle } from "@/components/common/ui-bits";
import { EntryRetests } from "@/components/dashboard/EntryRetests";
import { MarketContext } from "@/components/dashboard/MarketContext";
import { StockTable } from "@/components/dashboard/StockTable";
import { TopMovers } from "@/components/dashboard/TopMovers";
import { metaQuery, summaryQuery } from "@/lib/data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nifty 50 Monthly Mover Scanner — Dashboard" },
      {
        name: "description",
        content:
          "All 50 Nifty 50 stocks scored daily: probability of a ±2% move by month-end, signal score, RSI and trend. Free and educational.",
      },
      { property: "og:title", content: "Nifty 50 Monthly Mover Scanner" },
      {
        property: "og:description",
        content: "Which Nifty 50 stocks could move ±2% by month-end? Daily probabilities and signals.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const meta = useQuery(metaQuery);
  const summary = useQuery(summaryQuery);

  if (meta.isPending || summary.isPending) return <LoadingBlock className="min-h-[50vh]" />;
  if (meta.isError || summary.isError || !meta.data || !summary.data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorBlock
          message={(meta.error ?? summary.error)?.message ?? "Unknown error"}
          onRetry={() => {
            void meta.refetch();
            void summary.refetch();
          }}
        />
      </div>
    );
  }

  const stocks = summary.data.stocks;
  return (
    <>
      <MarketContext meta={meta.data} />
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        <EntryRetests stocks={stocks} />
        <TopMovers stocks={stocks} />
        <section>
          <SectionTitle eyebrow="All constituents" title="Nifty 50 scanner" />
          <StockTable stocks={stocks} />
        </section>
      </div>
    </>
  );
}
