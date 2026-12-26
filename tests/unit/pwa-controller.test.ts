import { describe, expect, it, vi } from "vitest";
import { createPwaController } from "@/pwa/controller";
import { isIosSafari } from "@/pwa/platform";

class FakeWorker extends EventTarget {
  postMessage = vi.fn();
  constructor(public state: ServiceWorkerState) {
    super();
  }
}

/** A page, controlled by an active worker or on its first visit. */
async function setup({ controlled = true, waiting = false } = {}) {
  const registration = Object.assign(new EventTarget(), {
    installing: null as FakeWorker | null,
    waiting: waiting ? new FakeWorker("installed") : null,
    active: controlled ? new FakeWorker("activated") : null,
    update: vi.fn(async () => {}),
  });
  const container = Object.assign(new EventTarget(), {
    controller: registration.active,
    register: vi.fn(async () => registration),
  });
  const win = Object.assign(new EventTarget(), {
    navigator: { userAgent: "", maxTouchPoints: 0, serviceWorker: container },
    document: Object.assign(new EventTarget(), { readyState: "complete", visibilityState: "visible" }),
    matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
  });
  const reload = vi.fn();
  const pwa = createPwaController(win as unknown as Window, reload);
  pwa.start();
  await vi.waitFor(() => expect(container.register).toHaveBeenCalled());
  await Promise.resolve();
  const takeControl = () => {
    registration.active = registration.waiting ?? new FakeWorker("activated");
    registration.active.state = "activated";
    registration.waiting = null;
    container.controller = registration.active;
    container.dispatchEvent(new Event("controllerchange"));
  };
  return { pwa, win, registration, reload, takeControl };
}

describe("pwa controller", () => {
  it("first install: becomes offline ready, without an update notice or a reload", async () => {
    const { pwa, takeControl, reload } = await setup({ controlled: false });
    expect(pwa.getSnapshot()).toMatchObject({ offlineReady: false, updateReady: false });
    takeControl();
    expect(pwa.getSnapshot()).toMatchObject({ offlineReady: true, updateReady: false });
    expect(reload).not.toHaveBeenCalled();
  });

  it("does nothing if the drawing could not be saved", async () => {
    const { pwa, registration, reload } = await setup({ waiting: true });
    expect(pwa.getSnapshot().updateReady).toBe(true);
    await pwa.applyUpdate(async () => false);
    await pwa.applyUpdate(async () => Promise.reject(new Error("x")));
    expect(registration.waiting?.postMessage).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("saves, activates, saves again and reloads once", async () => {
    const { pwa, registration, reload, takeControl } = await setup({ waiting: true });
    const beforeReload = vi.fn(async () => true);
    registration.waiting!.postMessage.mockImplementation(() => queueMicrotask(takeControl));
    await Promise.all([pwa.applyUpdate(beforeReload), pwa.applyUpdate(beforeReload)]);
    expect(beforeReload).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("another tab applied the update: this tab is told, not reloaded, and can reload later", async () => {
    const { pwa, reload, takeControl } = await setup({ waiting: true });
    takeControl();
    expect(reload).not.toHaveBeenCalled();
    expect(pwa.getSnapshot().updateReady).toBe(true);
    await pwa.applyUpdate(async () => true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("captures the install prompt and uses it once", async () => {
    const { pwa, win } = await setup();
    const prompt = vi.fn(async () => {});
    win.dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt }));
    expect(pwa.getSnapshot().canInstall).toBe(true);
    await pwa.promptInstall();
    await pwa.promptInstall();
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(pwa.getSnapshot().canInstall).toBe(false);
  });
});

describe("iOS Safari detection", () => {
  const safari = "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  it.each([
    ["iPhone", `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${safari}`, 5, true],
    ["iPad as desktop", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15", 5, true],
    ["Mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15", 0, false],
    ["Chrome on iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1", 5, false],
    ["LINE on iPhone", `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${safari} Line/14.0`, 5, false],
    ["Android", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36", 5, false],
  ])("%s", (_name, userAgent, maxTouchPoints, expected) => {
    expect(isIosSafari({ userAgent, maxTouchPoints })).toBe(expected);
  });
});
