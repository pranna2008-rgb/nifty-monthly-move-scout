/**
 * Site-wide settings. Edit here.
 */
export const SITE = {
  name: "Nifty 50 Monthly Mover Scanner",
  shortName: "Mover Scanner",
  description:
    "Free scanner that estimates which Nifty 50 stocks are likely to move at least 2% up or down by the end of the current month.",
  disclaimer:
    "For educational purposes only. Not investment advice. Not SEBI-registered. Markets involve risk; past performance does not guarantee future results.",
} as const;

/**
 * Where the daily JSON files live.
 *
 * - Default ("/data"): the files committed in public/data/ and shipped with the site.
 * - For a live site that refreshes every day WITHOUT redeploying, point this at the raw
 *   GitHub URL of your repository's public/data folder, e.g.
 *   "https://raw.githubusercontent.com/<your-user>/<your-repo>/main/public/data"
 *   (or set VITE_DATA_BASE_URL). The bundled /data copy stays as an automatic fallback.
 */
const REMOTE_DATA_URL = "https://raw.githubusercontent.com/pranna2008-rgb/nifty-monthly-move-scout/main/public/data";

export const DATA_BASE_URL = (
  (import.meta.env["VITE_DATA_BASE_URL"] as string | undefined) ||
  REMOTE_DATA_URL ||
  "/data"
).replace(/\/$/, "");

export const FALLBACK_DATA_URL = "/data";
