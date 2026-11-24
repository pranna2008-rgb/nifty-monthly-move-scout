/** Latest hourly prices (null until the first hourly check of the day). */
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { liveQuery, type LiveStock } from "@/lib/data";

export function useLiveMap(): Map<string, LiveStock> {
  const { data } = useQuery(liveQuery);
  return useMemo(() => new Map((data?.stocks ?? []).map((s) => [s.symbol, s])), [data]);
}

export function useLive() {
  return useQuery(liveQuery).data ?? null;
}
