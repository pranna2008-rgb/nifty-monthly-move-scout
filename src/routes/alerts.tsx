import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, BellOff, BellRing, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { LevelChips } from "@/components/alerts/LevelChips";
import { ErrorBlock, LoadingBlock, SignalBadge } from "@/components/common/ui-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { setAlertPrefs, useAlertPrefs } from "@/hooks/use-alert-prefs";
import { ALERT_LEVELS } from "@/lib/alerts";
import { liveQuery, summaryQuery, type LiveData, type LivePlanStatus } from "@/lib/data";
import { dateLabel, istTimestamp, pct, price, toneOf, TONE_TEXT } from "@/lib/format";
import { inFrame, notifyPermission, requestNotifications, showNotification, type NotifyPermission } from "@/lib/notify";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/alerts")({
  head: () => ({
    meta: [
      { title: "Price alerts — Nifty 50 + Sensex Monthly Mover Scanner" },
      { name: "description", content: "Free browser alerts when a bullish Nifty 50 or Sensex stock retests its entry or reaches its stop loss or targets, checked about every 15 minutes in market hours." },
      { property: "og:title", content: "Price alerts — Nifty 50 + Sensex Monthly Mover Scanner" },
      { property: "og:description", content: "Browser notifications for entry, stop loss and target levels across the unique Nifty 50 and Sensex stocks." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AlertsPage,
});

function LiveTable({ live }: { live: LiveData }) {
  const rows = live.stocks
    .filter((s) => s.plan)
    .sort((a, b) => Number(b.plan?.entry_retest) - Number(a.plan?.entry_retest));
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr className="border-b border-border">
            <th className="px-3 py-2.5">Stock</th>
            <th className="px-3 py-2.5 text-right">Latest</th>
            <th className="px-3 py-2.5 text-right">Today</th>
            <th className="px-3 py-2.5 text-right">Entry zone</th>
            <th className="px-3 py-2.5 text-right">Stop · Entry · T1 · T2</th>
            <th className="px-3 py-2.5">Levels reached</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const p = s.plan as LivePlanStatus;
            return (
              <tr key={s.symbol} className="border-b border-border/60 last:border-0">
                <td className="px-3 py-2">
                  <Link to="/stock/$symbol" params={{ symbol: s.slug }} className="font-semibold hover:text-primary">
                    {s.symbol}
                  </Link>
                </td>
                <td className="num px-3 py-2 text-right">{price(s.price)}</td>
                <td className={cn("num px-3 py-2 text-right", TONE_TEXT[toneOf(s.change_1d)])}>{pct(s.change_1d)}</td>
                <td className="num whitespace-nowrap px-3 py-2 text-right text-xs">
                  {price(p.levels.entry_zone_low)}–{price(p.levels.entry)}
                </td>
                <td className="num whitespace-nowrap px-3 py-2 text-right text-xs">
                  <span className="text-bear">{price(p.levels.stop)}</span> · {price(p.levels.entry)} ·{" "}
                  <span className="text-bull">{price(p.levels.target1)}</span> ·{" "}
                  <span className="text-bull">{price(p.levels.target2)}</span>
                </td>
                <td className="px-3 py-2"><LevelChips p={p} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AlertsPage() {
  const prefs = useAlertPrefs();
  const summary = useQuery(summaryQuery);
  const live = useQuery({ ...liveQuery, refetchInterval: 5 * 60 * 1000 });
  const [perm, setPerm] = useState<NotifyPermission>("default");
  const [framed, setFramed] = useState(false);

  useEffect(() => {
    setPerm(notifyPermission());
    setFramed(inFrame());
  }, []);

  const bullish = (summary.data?.stocks ?? []).filter((s) => s.trade_plan);

  async function turnOn() {
    const result = await requestNotifications();
    setPerm(result);
    setAlertPrefs((p) => ({ ...p, enabled: true }));
    toast(result === "granted" ? "Alerts are on" : "Alerts are on (on this page only)", {
      description:
        result === "granted"
          ? "You'll get a notification when a watched stock reaches a level."
          : "Notifications are blocked, so alerts will pop up inside the site instead.",
    });
  }

  async function testAlert() {
    const ok = await showNotification("Test alert", "Price alerts are working. Educational only, not advice.", "/alerts", "test");
    toast("Test alert", { description: ok ? "A notification was sent to your device too." : "Shown inside the site (notifications are not allowed)." });
  }

  if (summary.isPending) return <LoadingBlock className="min-h-[50vh]" />;
  if (summary.isError)
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorBlock message={summary.error.message} onRetry={() => void summary.refetch()} />
      </div>
    );

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <header>
        <div className="eyebrow mb-1">Free browser notifications</div>
        <h1 className="font-display text-3xl font-semibold">Price alerts</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Get a notification when a Bullish or Strong Bullish stock retests its entry, enters the buy zone, or reaches its stop loss or targets.
        </p>
      </header>

      {/* ------------------------------------------------ On / off */}
      <div className="panel space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {prefs.enabled ? <BellRing className="h-6 w-6 text-bull" aria-hidden /> : <BellOff className="h-6 w-6 text-muted-foreground" aria-hidden />}
            <div>
              <div className="font-medium">{prefs.enabled ? "Alerts are on" : "Alerts are off"}</div>
              <div className="text-sm text-muted-foreground">
                {perm === "granted" && "Notifications allowed in this browser."}
                {perm === "default" && "Your browser will ask permission to show notifications."}
                {perm === "denied" && "Notifications are blocked for this site, so alerts pop up inside the page. Allow them in your browser's site settings to get system notifications."}
                {perm === "unsupported" && "This browser can't show notifications, so alerts pop up inside the page."}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            {prefs.enabled && (
              <Button variant="outline" size="sm" onClick={() => void testAlert()}>
                Send test alert
              </Button>
            )}
            {prefs.enabled ? (
              <Button variant="secondary" size="sm" onClick={() => setAlertPrefs((p) => ({ ...p, enabled: false }))}>
                Turn off
              </Button>
            ) : (
              <Button size="sm" onClick={() => void turnOn()}>
                <Bell className="h-4 w-4" /> Turn on alerts
              </Button>
            )}
          </div>
        </div>
        {framed && (
          <p className="rounded-md bg-warning-soft p-3 text-sm text-warning-foreground">
            You're viewing the site inside another page, where browsers block notification requests. Open the site in
            its own tab to allow notifications.
          </p>
        )}
        <div className="flex gap-2 rounded-md bg-secondary/60 p-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p>
            Prices are checked about every 15 minutes while NSE is open (roughly 9:35 AM to 3:50 PM IST, Monday to Friday).
            Yahoo data and the free GitHub scheduler can be delayed, so these are not real-time alerts. Alerts only arrive
            while this site is open in a browser tab — it can be in the background. Each level alerts once per day. Levels
            are reset after each day's close.
          </p>
        </div>
      </div>

      {/* ------------------------------------------------ Settings */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="panel space-y-3 p-4 sm:p-5">
          <h2 className="font-medium">Alert me when</h2>
          {ALERT_LEVELS.map((l) => (
            <div key={l.key} className="flex items-center justify-between gap-3">
              <Label htmlFor={`lvl-${l.key}`} className="flex flex-col items-start gap-0.5">
                <span>{l.label}</span>
                <span className="text-xs font-normal text-muted-foreground">{l.help}</span>
              </Label>
              <Switch
                id={`lvl-${l.key}`}
                checked={prefs.levels[l.key]}
                onCheckedChange={(v) => setAlertPrefs((p) => ({ ...p, levels: { ...p.levels, [l.key]: v } }))}
              />
            </div>
          ))}
        </div>

        <div className="panel space-y-3 p-4 sm:p-5">
          <h2 className="font-medium">Which stocks</h2>
          <RadioGroup
            value={prefs.watchAll ? "all" : "picked"}
            onValueChange={(v) => setAlertPrefs((p) => ({ ...p, watchAll: v === "all" }))}
          >
            <div className="flex items-center gap-2">
              <RadioGroupItem value="all" id="watch-all" />
              <Label htmlFor="watch-all">All bullish stocks ({bullish.length} today)</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="picked" id="watch-picked" />
              <Label htmlFor="watch-picked">Only stocks I pick ({prefs.symbols.length})</Label>
            </div>
          </RadioGroup>
          {!prefs.watchAll && (
            <div className="grid max-h-64 grid-cols-2 gap-x-3 gap-y-2 overflow-y-auto rounded-md border border-border p-3 sm:grid-cols-3">
              {bullish.map((s) => (
                <label key={s.symbol} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={prefs.symbols.includes(s.symbol)}
                    onCheckedChange={(v) =>
                      setAlertPrefs((p) => ({
                        ...p,
                        symbols: v ? [...p.symbols, s.symbol] : p.symbols.filter((x) => x !== s.symbol),
                      }))
                    }
                  />
                  {s.symbol}
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ------------------------------------------------ Latest check */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="font-display text-xl font-semibold">Latest level check</h2>
          {live.data && (
            <span className="text-xs text-muted-foreground">
              Checked {istTimestamp(live.data.checked_at)} · {live.data.market_open ? "market open" : "market closed"} ·
              levels from the {dateLabel(live.data.plan_date)} close
            </span>
          )}
        </div>
        {live.isPending ? (
          <LoadingBlock />
        ) : live.data ? (
          <LiveTable live={live.data} />
        ) : (
          <p className="panel p-4 text-sm text-muted-foreground">
            No intraday check yet for today's levels. The first one runs about 20 minutes after the market opens. Today's
            bullish stocks: {bullish.map((s) => s.symbol).join(", ") || "none"}.
          </p>
        )}
        {bullish.length > 0 && (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            Only <SignalBadge label="Bullish" /> and <SignalBadge label="Strong Bullish" /> stocks have levels.
          </p>
        )}
      </section>
    </div>
  );
}
