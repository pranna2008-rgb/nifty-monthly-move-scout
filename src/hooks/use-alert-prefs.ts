/**
 * Alert settings saved in this browser (localStorage). A tiny external store so the
 * alerts page, stock pages and the background watcher all share the same settings.
 */
import { useSyncExternalStore } from "react";

import { DEFAULT_PREFS, type AlertPrefs } from "@/lib/alerts";

const KEY = "alert-prefs";
const SENT_KEY = "alert-sent";
const listeners = new Set<() => void>();
let cache: AlertPrefs | null = null;

function read(): AlertPrefs {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<AlertPrefs>) : {};
    cache = { ...DEFAULT_PREFS, ...parsed, levels: { ...DEFAULT_PREFS.levels, ...parsed.levels } };
  } catch {
    cache = DEFAULT_PREFS;
  }
  return cache;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage); // keep other open tabs in sync
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function setAlertPrefs(update: (p: AlertPrefs) => AlertPrefs) {
  cache = update(read());
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage full or blocked: keep in memory for this visit */
  }
  listeners.forEach((l) => l());
}

export function useAlertPrefs(): AlertPrefs {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_PREFS);
}

/** Keys of alerts already shown, kept only for the current trading plan date. */
export function loadSentAlerts(planDate: string): Set<string> {
  try {
    const keys = JSON.parse(localStorage.getItem(SENT_KEY) ?? "[]") as string[];
    return new Set(keys.filter((k) => k.startsWith(`${planDate}|`)));
  } catch {
    return new Set();
  }
}

export function saveSentAlerts(keys: Set<string>) {
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify([...keys]));
  } catch {
    /* ignore */
  }
}
