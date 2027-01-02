import { Link } from "@tanstack/react-router";
import { Activity } from "lucide-react";

import { LastUpdated } from "@/components/layout/LastUpdated";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { SITE } from "@/config/site";

const NAV = [
  { to: "/", label: "Dashboard" },
  { to: "/alerts", label: "Alerts" },
  { to: "/backtest", label: "Backtest" },
  { to: "/methodology", label: "Methodology" },
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Activity className="h-4 w-4" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-display text-base font-semibold sm:hidden">
              {SITE.shortName}
            </span>
            <span className="hidden truncate font-display text-base font-semibold sm:block sm:text-lg">
              {SITE.name}
            </span>
            <LastUpdated compact className="hidden sm:inline-flex" />
          </span>
        </Link>
        <nav className="ml-auto hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.to === "/" }}
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:bg-secondary data-[status=active]:text-foreground"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto md:ml-2">
          <ThemeToggle />
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-t border-border px-4 py-1.5 md:hidden">
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            activeOptions={{ exact: n.to === "/" }}
            className="whitespace-nowrap rounded-md px-3 py-1 text-sm text-muted-foreground data-[status=active]:bg-secondary data-[status=active]:text-foreground"
          >
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
