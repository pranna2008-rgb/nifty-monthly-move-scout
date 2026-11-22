import { useQuery } from "@tanstack/react-query";
import { Clock } from "lucide-react";

import { metaQuery } from "@/lib/data";
import { dateLabel, istTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "Last updated" stamp shown on every page (header + footer). */
export function LastUpdated({ className, compact }: { className?: string; compact?: boolean }) {
  const { data, isError, isPending } = useQuery(metaQuery);
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {isPending ? (
        <span>Loading…</span>
      ) : isError || !data ? (
        <span>Last updated: unavailable</span>
      ) : (
        <span>
          Last updated <span className="num text-foreground">{istTimestamp(data.generated_at)}</span>
          {!compact && (
            <>
              {" · "}prices as of <span className="num">{dateLabel(data.data_as_of)}</span>
            </>
          )}
        </span>
      )}
    </span>
  );
}
