/** Thin wrapper around the browser Notification API, with in-page fallbacks. */

export type NotifyPermission = NotificationPermission | "unsupported";

export const notificationsSupported = () => typeof window !== "undefined" && "Notification" in window;

export function notifyPermission(): NotifyPermission {
  return notificationsSupported() ? Notification.permission : "unsupported";
}

/** True when the site runs inside another page (e.g. an editor preview), where browsers block the prompt. */
export const inFrame = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

/** Ask for permission and register the tiny worker some phones need to show notifications. */
export async function requestNotifications(): Promise<NotifyPermission> {
  if (!notificationsSupported()) return "unsupported";
  let result: NotificationPermission = Notification.permission;
  if (result === "default") {
    try {
      result = await Notification.requestPermission();
    } catch {
      result = Notification.permission;
    }
  }
  if (result === "granted" && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/alerts-sw.js").catch(() => undefined);
  }
  return result;
}

/** Show a system notification. Returns false if it could not be shown. */
export async function showNotification(title: string, body: string, url: string, tag: string): Promise<boolean> {
  if (notifyPermission() !== "granted") return false;
  const options = { body, tag, icon: "/favicon.ico", data: { url } };
  try {
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      window.location.assign(url);
      n.close();
    };
    return true;
  } catch {
    // Android Chrome only allows notifications through a service worker.
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (!reg) return false;
      await reg.showNotification(title, options);
      return true;
    } catch {
      return false;
    }
  }
}
