import { Link } from "@tanstack/react-router";

import { LastUpdated } from "@/components/layout/LastUpdated";
import { SITE } from "@/config/site";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-sm sm:px-6 md:grid-cols-[2fr_1fr]">
        <div className="space-y-3">
          <p className="font-display text-lg">{SITE.name}</p>
          <p className="max-w-2xl text-muted-foreground">{SITE.disclaimer}</p>
          <p className="max-w-2xl text-xs text-muted-foreground">
            Data: Yahoo Finance (free, delayed, may contain errors). Refreshed once each trading day
            after the 3:30 PM IST close. Probabilities are statistical estimates and can be wrong.
          </p>
          <LastUpdated />
        </div>
        <nav className="flex flex-col gap-2 md:items-end">
          <Link to="/" className="text-muted-foreground hover:text-foreground">Dashboard</Link>
          <Link to="/backtest" className="text-muted-foreground hover:text-foreground">Backtest</Link>
          <Link to="/methodology" className="text-muted-foreground hover:text-foreground">Methodology & limitations</Link>
        </nav>
      </div>
    </footer>
  );
}
