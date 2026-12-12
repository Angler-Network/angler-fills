const MATCH_TITLE = "Headline matched";
/** A match seen on a visible tab stays in the title this long, or until the reader touches the page. */
const TITLE_SECONDS = 10;
const MS_PER_SECOND = 1000;

let asked = false;

/**
 * Asks once per tab, when the rule is armed, so a match can be told to a tab nobody is looking at. A permission that is
 * already decided, or a prompt that was dismissed, is not asked again. Never throws: the page works without it.
 */
export function askNotificationPermission(): void {
  if (asked || typeof Notification === "undefined" || Notification.permission !== "default") return;
  asked = true;
  try {
    void Notification.requestPermission().catch(() => undefined);
  } catch {
    // A browser that cannot ask is a browser that cannot notify: the title still changes.
  }
}

async function notify(headline: string): Promise<void> {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    // Some mobile browsers refuse `new Notification` and only show one through a service worker registration.
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration !== undefined) await registration.showNotification(MATCH_TITLE, { body: headline });
    else new Notification(MATCH_TITLE, { body: headline });
  } catch {
    // The title is the fallback; a match must never be lost to a notification.
  }
}

let restoreTitle: (() => void) | undefined;

/** Puts the match in the tab title, once, until the tab is looked at or touched. A second match does not stack the prefix. */
function markTitle(): void {
  restoreTitle?.();
  const original = document.title;
  document.title = `${MATCH_TITLE} · ${original}`;
  const controller = new AbortController();
  const timer = document.visibilityState === "visible" ? setTimeout(restore, TITLE_SECONDS * MS_PER_SECOND) : undefined;
  function restore() {
    clearTimeout(timer);
    controller.abort();
    document.title = original;
    restoreTitle = undefined;
  }
  restoreTitle = restore;
  const { signal } = controller;
  for (const type of ["pointerdown", "keydown"] as const) window.addEventListener(type, restore, { signal });
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && restore(), { signal });
}

/** Tells a match in the tab title and, with permission, in a notification. Never throws, and never loses the match. */
export function announceMatch(headline: string): void {
  try {
    markTitle();
  } catch {
    // The page keeps working without a changed title.
  }
  void notify(headline);
}
