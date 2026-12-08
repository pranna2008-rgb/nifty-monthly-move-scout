/**
 * Runs on every page while alerts are on: re-reads the latest level check every
 * 5 minutes (also in a background tab) and notifies about newly reached levels.
 */
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

import { loadSentAlerts, saveSentAlerts, useAlertPrefs } from "@/hooks/use-alert-prefs";
import { pendingAlerts } from "@/lib/alerts";
import { liveQuery } from "@/lib/data";
import { showNotification } from "@/lib/notify";

const MAX_SEPARATE = 3; // more than this at once → one summary notification

export function AlertWatcher() {
  const prefs = useAlertPrefs();
  const { data: live } = useQuery({
    ...liveQuery,
    enabled: prefs.enabled,
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: true,
  });

  useEffect(() => {
    if (!prefs.enabled || !live) return;
    const sent = loadSentAlerts(live.plan_date);
    const events = pendingAlerts(live, prefs, sent);
    if (!events.length) return;
    events.forEach((e) => sent.add(e.key));
    saveSentAlerts(sent);

    for (const e of events) {
      toast(e.title, { description: e.body, duration: 15000 });
    }
    if (events.length <= MAX_SEPARATE) {
      for (const e of events) void showNotification(e.title, e.body, `/stock/${e.slug}`, e.key);
    } else {
      const names = events.map((e) => `${e.symbol} (${e.title.replace(`${e.symbol} `, "")})`);
      void showNotification(
        `${events.length} price alerts`,
        `${names.slice(0, 6).join(", ")}${names.length > 6 ? "…" : ""}`,
        "/alerts",
        `summary-${live.last_bar}`,
      );
    }
  }, [live, prefs]);

  return null;
}
