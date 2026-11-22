import { ShieldAlert } from "lucide-react";

import { SITE } from "@/config/site";

/** Prominent disclaimer strip shown under the header on every page. */
export function DisclaimerBanner() {
  return (
    <div role="note" className="border-b border-border bg-warning-soft">
      <div className="mx-auto flex max-w-7xl items-start gap-2 px-4 py-2 text-xs text-warning-foreground sm:px-6 sm:text-[13px]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p>
          <strong className="font-semibold">{SITE.disclaimer}</strong>{" "}
          <span className="opacity-80">Probabilities shown are model estimates, not guarantees.</span>
        </p>
      </div>
    </div>
  );
}
