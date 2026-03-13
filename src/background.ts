const XHS_HOME_URL = "https://www.xiaohongshu.com/explore";
const WINDOW_ICON_URL = chrome.runtime.getURL("icons/icon-32.png");
const WINDOW_ID_KEY = "xhs_window_id";
const WINDOW_BOUNDS_KEY = "xhs_window_bounds";
const DEFAULT_WIDTH = 432;
const DEFAULT_HEIGHT = Math.round((DEFAULT_WIDTH * 16) / 9);

type StoredBounds = {
  left?: number;
  top?: number;
  width: number;
  height: number;
};

let cachedWindowId: number | null = null;

function runSafely(task: () => Promise<void>): void {
  void task().catch((error: unknown) => {
    console.error("[RedNoteChrome] Background task failed:", error);
  });
}

function isXhsUrl(url?: string): boolean {
  if (typeof url !== "string") return false;
  return /^https:\/\/([^/]+\.)?xiaohongshu\.(com|cn)\//.test(url);
}

function windowContainsXhsTab(win: chrome.windows.Window | null): boolean {
  return Boolean(win?.tabs?.some((tab) => isXhsUrl(tab.url)));
}

function normalizeBounds(data: unknown): StoredBounds {
  if (typeof data !== "object" || data === null) {
    return { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
  }

  const candidate = data as Partial<StoredBounds>;
  const width = typeof candidate.width === "number" ? candidate.width : DEFAULT_WIDTH;
  const height = typeof candidate.height === "number" ? candidate.height : DEFAULT_HEIGHT;

  return {
    left: typeof candidate.left === "number" ? candidate.left : undefined,
    top: typeof candidate.top === "number" ? candidate.top : undefined,
    width: Math.max(320, Math.round(width)),
    height: Math.max(568, Math.round(height))
  };
}

async function getTrackedWindowId(): Promise<number | null> {
  if (cachedWindowId !== null) return cachedWindowId;

  const result = await chrome.storage.local.get(WINDOW_ID_KEY);
  const value = result[WINDOW_ID_KEY];
  if (typeof value === "number") {
    cachedWindowId = value;
    return value;
  }

  return null;
}

async function setTrackedWindowId(windowId: number | null): Promise<void> {
  cachedWindowId = windowId;
  if (windowId === null) {
    await chrome.storage.local.remove(WINDOW_ID_KEY);
    return;
  }
  await chrome.storage.local.set({ [WINDOW_ID_KEY]: windowId });
}

async function getWindowById(windowId: number): Promise<chrome.windows.Window | null> {
  try {
    return await chrome.windows.get(windowId, { populate: true });
  } catch {
    return null;
  }
}

async function getStoredBounds(): Promise<StoredBounds> {
  const result = await chrome.storage.local.get(WINDOW_BOUNDS_KEY);
  return normalizeBounds(result[WINDOW_BOUNDS_KEY]);
}

async function saveBounds(win: chrome.windows.Window): Promise<void> {
  if (win.id === undefined || win.state !== "normal") return;
  if (typeof win.width !== "number" || typeof win.height !== "number") return;

  const bounds: StoredBounds = {
    width: win.width,
    height: win.height
  };
  if (typeof win.left === "number") bounds.left = win.left;
  if (typeof win.top === "number") bounds.top = win.top;

  await chrome.storage.local.set({ [WINDOW_BOUNDS_KEY]: bounds });
}

async function findFishWindow(): Promise<chrome.windows.Window | null> {
  const trackedId = await getTrackedWindowId();
  if (trackedId !== null) {
    const trackedWindow = await getWindowById(trackedId);
    if (trackedWindow) {
      return trackedWindow;
    }
    await setTrackedWindowId(null);
  }

  const popupWindows = await chrome.windows.getAll({
    populate: true,
    windowTypes: ["popup"]
  });
  const matched = popupWindows.find((win) => windowContainsXhsTab(win)) ?? null;
  if (matched?.id !== undefined) {
    await setTrackedWindowId(matched.id);
  }
  return matched;
}

async function focusWindow(win: chrome.windows.Window): Promise<void> {
  if (win.id === undefined) return;

  if (win.state === "minimized") {
    await chrome.windows.update(win.id, { state: "normal", focused: true });
    return;
  }

  await chrome.windows.update(win.id, { focused: true });
}

async function createFishWindow(): Promise<chrome.windows.Window | null> {
  const bounds = await getStoredBounds();
  const created = await chrome.windows.create({
    url: XHS_HOME_URL,
    type: "popup",
    focused: true,
    left: bounds.left,
    top: bounds.top,
    width: bounds.width,
    height: bounds.height
  });

  if (!created) return null;

  if (created.id !== undefined) {
    await setTrackedWindowId(created.id);
  }
  const createdTabId = created.tabs?.[0]?.id;
  if (createdTabId !== undefined) {
    await applyWindowIconToTab(createdTabId);
  }
  return created;
}

async function applyWindowIconToTab(tabId: number): Promise<void> {
  let tab: chrome.tabs.Tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch {
    return;
  }
  if (!isXhsUrl(tab.url)) return;

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      args: [WINDOW_ICON_URL],
      func: (iconUrl: string) => {
        if (!document.head) return;
        for (const link of document.querySelectorAll('link[rel*="icon"]')) {
          link.remove();
        }
        const icon = document.createElement("link");
        icon.rel = "icon";
        icon.type = "image/png";
        icon.href = iconUrl;
        document.head.appendChild(icon);
      }
    });
  } catch {
    // Best effort only: some pages may block or override favicon quickly.
  }
}

async function ensureXhsTabInWindow(windowId: number): Promise<number | null> {
  let tabs: chrome.tabs.Tab[];
  try {
    tabs = await chrome.tabs.query({ windowId });
  } catch {
    return null;
  }

  const xhsTab = tabs.find((tab) => isXhsUrl(tab.url));
  if (xhsTab?.id !== undefined) return xhsTab.id;

  const targetTab = tabs.find((tab) => tab.active) ?? tabs[0];
  if (targetTab?.id !== undefined) {
    try {
      const updated = await chrome.tabs.update(targetTab.id, { url: XHS_HOME_URL, active: true });
      return updated?.id ?? targetTab.id;
    } catch {
      // Tab may disappear between query and update; fallback to creating a new tab.
    }
  }

  try {
    const createdTab = await chrome.tabs.create({ windowId, url: XHS_HOME_URL, active: true });
    return createdTab.id ?? null;
  } catch {
    return null;
  }
}

async function openOrFocusFishWindow(): Promise<void> {
  const existing = await findFishWindow();
  if (existing?.id !== undefined) {
    await focusWindow(existing);
    const ensuredTabId = await ensureXhsTabInWindow(existing.id);
    if (ensuredTabId === null) {
      await setTrackedWindowId(null);
      await createFishWindow();
    } else {
      await applyWindowIconToTab(ensuredTabId);
    }
    return;
  }

  await createFishWindow();
}

async function toggleBossWindow(): Promise<void> {
  const existing = await findFishWindow();
  if (!existing || existing.id === undefined) {
    await openOrFocusFishWindow();
    return;
  }

  if (existing.state === "minimized") {
    await chrome.windows.update(existing.id, { state: "normal", focused: true });
    const ensuredTabId = await ensureXhsTabInWindow(existing.id);
    if (ensuredTabId === null) {
      await setTrackedWindowId(null);
      await createFishWindow();
    } else {
      await applyWindowIconToTab(ensuredTabId);
    }
    return;
  }

  await chrome.windows.update(existing.id, { state: "minimized" });
}

async function closeBossWindow(): Promise<void> {
  const existing = await findFishWindow();
  if (!existing || existing.id === undefined) return;
  await chrome.windows.remove(existing.id);
}

chrome.runtime.onInstalled.addListener(() => {
  runSafely(async () => {
    const existing = await chrome.storage.local.get(WINDOW_BOUNDS_KEY);
    if (existing[WINDOW_BOUNDS_KEY] === undefined) {
      await chrome.storage.local.set({
        [WINDOW_BOUNDS_KEY]: { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT } satisfies StoredBounds
      });
    }
    console.log("[RedNoteChrome] Extension installed.");
  });
});

chrome.action.onClicked.addListener(() => {
  runSafely(openOrFocusFishWindow);
});

chrome.commands.onCommand.addListener((command) => {
  runSafely(async () => {
    if (command === "boss-toggle") {
      await toggleBossWindow();
      return;
    }
    if (command === "boss-close") {
      await closeBossWindow();
    }
  });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  runSafely(async () => {
    if (changeInfo.status !== "complete") return;
    if (!isXhsUrl(tab.url)) return;
    const trackedId = await getTrackedWindowId();
    if (trackedId === null || tab.windowId !== trackedId) return;
    await applyWindowIconToTab(tabId);
  });
});

chrome.windows.onBoundsChanged.addListener((win) => {
  runSafely(async () => {
    const trackedId = await getTrackedWindowId();
    if (trackedId === null || win.id !== trackedId) return;

    await saveBounds(win);
  });
});

chrome.windows.onRemoved.addListener((windowId) => {
  runSafely(async () => {
    const trackedId = await getTrackedWindowId();
    if (trackedId === windowId) {
      await setTrackedWindowId(null);
    }
  });
});
