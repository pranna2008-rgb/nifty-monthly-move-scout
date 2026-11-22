import { useCallback, useEffect, useState } from "react";

export type Theme = "dark" | "light";

/** Reads/writes the theme class on <html>. The initial class is set by an inline
 * script in __root.tsx before first paint, so there is no flash. */
export function useTheme() {
  const [theme, setThemeState] = useState<Theme>("dark");

  useEffect(() => {
    const el = document.documentElement;
    const read = () => setThemeState(el.classList.contains("dark") ? "dark" : "light");
    read();
    const obs = new MutationObserver(read);
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const setTheme = useCallback((t: Theme) => {
    document.documentElement.classList.toggle("dark", t === "dark");
    try {
      localStorage.setItem("theme", t);
    } catch {
      /* storage may be blocked; theme still applies for this visit */
    }
  }, []);

  return { theme, setTheme, toggle: () => setTheme(theme === "dark" ? "light" : "dark") };
}
