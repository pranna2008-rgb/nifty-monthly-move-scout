/** Number and date formatting helpers (Indian locale, IST). */
import type { SignalLabel } from "@/lib/data";

type Num = number | null | undefined;

export const isNum = (v: Num): v is number => typeof v === "number" && Number.isFinite(v);

export function pct(v: Num, digits = 1, signed = true): string {
  if (!isNum(v)) return "—";
  const s = (v * 100).toFixed(digits);
  return `${signed && v > 0 ? "+" : ""}${s}%`;
}

export function prob(v: Num): string {
  if (!isNum(v)) return "—";
  return `${Math.round(v * 100)}%`;
}

export function price(v: Num): string {
  if (!isNum(v)) return "—";
  return v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fixed(v: Num, digits = 0): string {
  return isNum(v) ? v.toFixed(digits) : "—";
}

export function signedNum(v: Num, digits = 0): string {
  if (!isNum(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(digits)}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const monthShort = (m: number) => MONTHS[m - 1] ?? "";
export const monthLong = (m: number) => MONTHS_LONG[m - 1] ?? "";

/** "2026-11" -> "November 2026" */
export function periodLabel(p: string, short = false): string {
  const [y, m] = p.split("-");
  const mm = Number(m);
  return `${short ? monthShort(mm) : monthLong(mm)} ${y}`;
}

/** "2026-11-20" -> "20 Nov 2026" (date-only, no timezone shift). */
export function dateLabel(d: string): string {
  const [y, m, day] = d.split("-");
  return `${Number(day)} ${monthShort(Number(m))} ${y}`;
}

/** ISO timestamp -> "22 Nov 2026, 06:25 IST" */
export function istTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const fmt = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${fmt.format(d)} IST`;
}

/** ISO timestamp -> "11:45 IST" */
export function istTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const t = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return `${t} IST`;
}

/** Tone used for colouring: bull / bear / flat. */
export type Tone = "bull" | "bear" | "flat";

export function toneOf(v: Num): Tone {
  if (!isNum(v) || v === 0) return "flat";
  return v > 0 ? "bull" : "bear";
}

export function labelTone(label: SignalLabel): Tone {
  if (label.includes("Bullish")) return "bull";
  if (label.includes("Bearish")) return "bear";
  return "flat";
}

export const TONE_TEXT: Record<Tone, string> = {
  bull: "text-bull",
  bear: "text-bear",
  flat: "text-muted-foreground",
};
