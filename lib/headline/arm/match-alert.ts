const MATCH_TITLE = "Headline matched";

/** Asks once, when the rule is armed, so a match can be told to a tab nobody is looking at. Never throws: the page works without it. */
export function askNotificationPermission(): void {
  if (typeof Notification === "undefined" || Notification.permission !== "default") return;
  void Notification.requestPermission().catch(() => undefined);
}

/** Puts the match in the tab title (until the tab is looked at again) and, with permission, in a notification. */
export function announceMatch(headline: string): void {
  const original = document.title;
  document.title = `${MATCH_TITLE} · ${original}`;
  const restore = () => {
    if (document.visibilityState !== "visible") return;
    document.title = original;
    document.removeEventListener("visibilitychange", restore);
  };
  document.addEventListener("visibilitychange", restore);
  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    new Notification(MATCH_TITLE, { body: headline });
  }
}
