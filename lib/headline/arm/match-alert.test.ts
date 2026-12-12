import { afterEach, beforeEach, expect, it, vi } from "vitest";

const TITLE = "Angler Fills";
const MATCHED = `Headline matched · ${TITLE}`;

type Listener = () => void;

function stubBrowser(notification: unknown) {
  const document = {
    title: TITLE,
    visibilityState: "visible",
    addEventListener: vi.fn((_type: string, _listener: Listener) => undefined),
  };
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", { addEventListener: vi.fn() });
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("Notification", notification);
  return document;
}

async function load() {
  vi.resetModules();
  return import("./match-alert");
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("puts a match in the title once, however many come, and puts the title back after ten seconds on a visible tab", async () => {
  const document = stubBrowser(undefined);
  const { announceMatch } = await load();
  announceMatch("first");
  announceMatch("second");
  expect(document.title).toBe(MATCHED);
  vi.advanceTimersByTime(10_000);
  expect(document.title).toBe(TITLE);
});

it("does not lose a match to a browser that refuses to build a notification", async () => {
  class Refusing {
    static permission = "granted";
    constructor() {
      throw new TypeError("Illegal constructor");
    }
  }
  const document = stubBrowser(Refusing);
  const { announceMatch } = await load();
  expect(() => announceMatch("a headline")).not.toThrow();
  await vi.advanceTimersByTimeAsync(0);
  expect(document.title).toBe(MATCHED);
});

it("asks for the notification permission once per tab, and not when it is already decided", async () => {
  const requestPermission = vi.fn(async () => "default");
  stubBrowser({ permission: "default", requestPermission });
  const { askNotificationPermission } = await load();
  askNotificationPermission();
  askNotificationPermission();
  expect(requestPermission).toHaveBeenCalledTimes(1);

  const decided = vi.fn(async () => "granted");
  stubBrowser({ permission: "denied", requestPermission: decided });
  const again = await load();
  again.askNotificationPermission();
  expect(decided).not.toHaveBeenCalled();
});
