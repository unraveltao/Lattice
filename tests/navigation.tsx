import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import "../src/styles.css";
import App from "../src/App";
import { useLattice } from "../src/platform/store";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const lines: string[] = [];
const log = (pass: boolean, message: string) => lines.push(`${pass ? "PASS" : "FAIL"} ${message}`);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const darkPreferenceQuery = "(prefers-color-scheme: dark)";
let osPrefersDark = false;
const systemPreferenceListeners = new Set<(event: MediaQueryListEvent) => void>();
const nativeMatchMedia = window.matchMedia.bind(window);
const darkPreferenceMedia = {
  get matches() {
    return osPrefersDark;
  },
  media: darkPreferenceQuery,
  onchange: null,
  addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
    if (typeof listener === "function") {
      systemPreferenceListeners.add(listener as (event: MediaQueryListEvent) => void);
    }
  },
  removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
    if (typeof listener === "function") {
      systemPreferenceListeners.delete(listener as (event: MediaQueryListEvent) => void);
    }
  },
} as unknown as MediaQueryList;

window.matchMedia = ((query: string) =>
  query === darkPreferenceQuery ? darkPreferenceMedia : nativeMatchMedia(query)) as typeof window.matchMedia;

function setSystemPreference(dark: boolean) {
  osPrefersDark = dark;
  const event = new MediaQueryListEvent("change", { media: darkPreferenceQuery, matches: dark });
  for (const listener of [...systemPreferenceListeners]) listener(event);
}

function pressShortcut(key: string, shiftKey = false) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey: true, shiftKey, bubbles: true }));
  });
}

async function run() {
  useLattice.setState({ sidebarExpanded: true, theme: "system", accentColor: null });
  const stableLayout = document.createElement("style");
  stableLayout.textContent = ".lattice-app-body { transition: none !important; }";
  document.head.append(stableLayout);
  const root = createRoot(document.querySelector<HTMLDivElement>("#app")!);
  await act(async () => {
    root.render(createElement(App));
  });
  await act(async () => wait(30));

  log(useLattice.getState().activeView === "dashboard", "new session opens Dashboard by default");

  const themeButton = document.querySelector<HTMLButtonElement>(
    '.lattice-topbar button[aria-label^="Switch to "]',
  );
  const systemLightIcon = themeButton?.querySelector("svg")?.innerHTML;
  log(
    themeButton?.getAttribute("aria-label") === "Switch to Dark theme" &&
      themeButton.title === "Theme: System — click for Dark",
    "System + OS Light icon and labels expose Dark as the next Topbar action",
  );
  await act(async () => useLattice.getState().setTheme("light"));
  await act(async () => themeButton?.click());
  log(
    useLattice.getState().theme === "dark" &&
      document.documentElement.dataset.theme === "dark" &&
      themeButton?.getAttribute("aria-label") === "Switch to Light theme",
    "Topbar switches Light directly to Dark and updates its accessible action",
  );
  await act(async () => themeButton?.click());
  log(
    useLattice.getState().theme === "light" && document.documentElement.dataset.theme === "light",
    "Topbar switches Dark directly back to Light",
  );

  await act(async () => useLattice.getState().setTheme("system"));
  await act(async () => setSystemPreference(true));
  const systemDarkIcon = themeButton?.querySelector("svg")?.innerHTML;
  log(
    useLattice.getState().theme === "system" &&
      document.documentElement.dataset.theme === "dark" &&
      themeButton?.getAttribute("aria-label") === "Switch to Light theme" &&
      themeButton.title === "Theme: System — click for Light" &&
      systemDarkIcon !== systemLightIcon,
    "System + OS Dark updates the icon and exposes Light in the tooltip and accessible name",
  );
  await act(async () => themeButton?.click());
  log(
    useLattice.getState().theme === "light" && document.documentElement.dataset.theme === "light",
    "Topbar exits System and switches System + OS Dark to Light",
  );

  await act(async () => {
    useLattice.getState().setTheme("system");
    setSystemPreference(false);
  });
  const systemLightAfterChangeIcon = themeButton?.querySelector("svg")?.innerHTML;
  log(
    document.documentElement.dataset.theme === "light" &&
      themeButton?.getAttribute("aria-label") === "Switch to Dark theme" &&
      themeButton.title === "Theme: System — click for Dark" &&
      systemLightAfterChangeIcon === systemLightIcon,
    "System + OS Light restores the icon and exposes Dark in the tooltip and accessible name",
  );
  await act(async () => themeButton?.click());
  log(
    useLattice.getState().theme === "dark" && document.documentElement.dataset.theme === "dark",
    "Topbar exits System and switches System + OS Light to Dark",
  );

  await act(async () => {
    useLattice.getState().setTheme("system");
    setSystemPreference(false);
  });
  await act(async () => document.querySelector<HTMLButtonElement>(".lattice-settings-trigger")?.click());
  await act(async () => {
    [...document.querySelectorAll<HTMLButtonElement>(".lattice-settings-nav-list button")]
      .find((button) => button.textContent?.trim() === "Appearance")
      ?.click();
  });
  const settingsSystemTheme = document.querySelector<HTMLButtonElement>(
    '.lattice-settings-form button[aria-label="System"]',
  );
  await act(async () => settingsSystemTheme?.click());
  log(
    useLattice.getState().theme === "system" &&
      settingsSystemTheme?.getAttribute("aria-pressed") === "true" &&
      document.documentElement.dataset.theme === "light",
    "Settings Appearance can select System independently",
  );
  await act(async () => setSystemPreference(true));
  log(
    useLattice.getState().theme === "system" && document.documentElement.dataset.theme === "dark",
    "System theme follows an OS change to Dark",
  );
  await act(async () => setSystemPreference(false));
  log(
    useLattice.getState().theme === "system" && document.documentElement.dataset.theme === "light",
    "System theme follows an OS change back to Light",
  );
  await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Close settings"]')?.click());
  const dashboardCards = [...document.querySelectorAll<HTMLElement>(".lattice-dashboard-card")];
  log(dashboardCards.length === 4, "Dashboard renders all four P0.2 sections");
  log(
    dashboardCards.map((card) => card.querySelector("h2")?.textContent?.trim()).join("|") ===
      "Quick Actions|My Widgets|Recent Projects|Agent Overview",
    "Dashboard section order matches the frozen design",
  );
  const dashboardGrid = document.querySelector<HTMLElement>(".lattice-dashboard-grid");
  const gridCards = dashboardGrid
    ? [...dashboardGrid.querySelectorAll<HTMLElement>(".lattice-dashboard-card")]
    : [];
  const firstCard = gridCards[0]?.getBoundingClientRect();
  const secondCard = gridCards[1]?.getBoundingClientRect();
  const renderedTwoColumns = Boolean(firstCard && secondCard && Math.abs(firstCard.top - secondCard.top) < 1);
  log(
    renderedTwoColumns === (window.innerWidth > 760),
    "Dashboard column count matches the narrow breakpoint at the actual browser viewport",
  );
  log(
    !document.querySelector(".lattice-dashboard")?.textContent?.includes("SAMPLE DATA") &&
      document.querySelector(".lattice-dashboard-card[aria-labelledby='dashboard-recent-projects']")?.textContent?.includes("No project data source is connected."),
    "Dashboard does not present sample widget or project records as real data",
  );
  log(
    document.querySelector(".lattice-dashboard-card[aria-labelledby='dashboard-agent-overview']")?.textContent?.includes("DEMO · NOT CONNECTED"),
    "Agent section is explicitly marked demo and not connected",
  );
  const canvas = document.querySelector<HTMLElement>(".lattice-canvas");
  log(canvas !== null, "Canvas is mounted inside Workspace");
  const originalCanvas = canvas;

  const quickAction = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>(".lattice-dashboard-actions button")]
      .find((button) => button.querySelector("b")?.textContent?.trim() === label);
  await act(async () => quickAction("Global Search")?.click());
  log(document.querySelector(".lattice-search-overlay") !== null, "Dashboard Global Search opens the existing Search Overlay");
  log(useLattice.getState().activeView === "dashboard", "Dashboard Global Search leaves the active page unchanged");
  log(document.querySelector(".lattice-canvas") === originalCanvas, "Dashboard Global Search preserves the Canvas DOM instance");
  await act(async () => document.querySelector<HTMLInputElement>(".lattice-search-field input")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  log(document.querySelector(".lattice-search-overlay") === null, "Escape closes the Search Overlay opened from Dashboard");

  pressShortcut("f", true);
  log(document.querySelector(".lattice-search-overlay") !== null, "Ctrl+Shift+F opens the existing Search Overlay");
  log(useLattice.getState().activeView === "dashboard", "Ctrl+Shift+F leaves the active page unchanged");
  log(document.querySelector(".lattice-canvas") === originalCanvas, "Ctrl+Shift+F preserves the Canvas DOM instance");
  pressShortcut("f", true);
  log(document.querySelector(".lattice-search-overlay") === null, "Ctrl+Shift+F closes the Search Overlay");

  await act(async () => quickAction("Open Assistant")?.click());
  log(document.querySelector(".lattice-assistant") !== null, "Dashboard Open Assistant opens the existing Assistant drawer");
  log(useLattice.getState().activeView === "dashboard", "Dashboard Open Assistant leaves the active page unchanged");
  log(document.querySelector(".lattice-canvas") === originalCanvas, "Dashboard Open Assistant preserves the Canvas DOM instance");
  pressShortcut("k");
  log(document.querySelector(".lattice-assistant") === null, "Ctrl+K closes the Assistant drawer");

  pressShortcut("k");
  log(document.querySelector(".lattice-assistant") !== null, "Ctrl+K opens the existing Assistant drawer");
  log(useLattice.getState().activeView === "dashboard", "Ctrl+K leaves the active page unchanged");
  log(document.querySelector(".lattice-canvas") === originalCanvas, "Ctrl+K preserves the Canvas DOM instance");
  pressShortcut("k");
  log(document.querySelector(".lattice-assistant") === null, "Ctrl+K closes the Assistant drawer after reopening it");

  const openWorkspaceAction = dashboardCards[0]?.querySelector<HTMLButtonElement>(".lattice-dashboard-action");
  await act(async () => openWorkspaceAction?.click());
  log(useLattice.getState().activeView === "workspace", "Dashboard Open Workspace action navigates to Workspace");
  log(document.querySelector(".lattice-canvas") === originalCanvas, "Dashboard Open Workspace action preserves the Canvas DOM instance");

  await act(async () => {
    [...document.querySelectorAll<HTMLButtonElement>(".lattice-nav-item")]
      .find((button) => button.textContent?.trim() === "Workspace")
      ?.click();
  });
  const workspace = document.querySelector<HTMLElement>('.lattice-page-layer[aria-label="Workspace"]');
  const dashboard = document.querySelector<HTMLElement>('.lattice-page-layer[aria-label="Dashboard"]');
  log(document.querySelector(".lattice-canvas") === originalCanvas, "Canvas DOM instance survives navigation to Workspace");
  log(Boolean(canvas && canvas.getBoundingClientRect().height > 0), "hidden Workspace retains a non-zero Canvas size");
  log(workspace?.getAttribute("aria-hidden") === "false" && !workspace.hasAttribute("inert"), "active Workspace is exposed and interactive");
  log(dashboard?.getAttribute("aria-hidden") === "true" && dashboard.hasAttribute("inert"), "inactive Dashboard is hidden from assistive tech and interaction");

  await act(async () => {
    [...document.querySelectorAll<HTMLButtonElement>(".lattice-nav-item")]
      .find((button) => button.textContent?.trim() === "Dashboard")
      ?.click();
  });
  log(document.querySelector(".lattice-canvas") === originalCanvas, "Canvas DOM instance survives navigation back to Dashboard");
  log(workspace?.getAttribute("aria-hidden") === "true" && workspace.hasAttribute("inert"), "inactive Workspace cannot receive interaction");

  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
  await act(async () => {
    window.dispatchEvent(new Event("resize"));
    await wait(0);
  });
  const appBody = document.querySelector<HTMLElement>(".lattice-app-body")!;
  const workspaceMain = document.querySelector<HTMLElement>(".lattice-main")!;
  const assertLayoutAt = async (width: number, expectedRail: number, responsive: boolean) => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
    await act(async () => {
      window.dispatchEvent(new Event("resize"));
      await wait(0);
    });
    const rail = Number.parseFloat(getComputedStyle(appBody).gridTemplateColumns.split(/\s+/)[0]);
    const columns = getComputedStyle(workspaceMain).gridTemplateColumns.split(/\s+/);
    log(rail === expectedRail, `${width}px Sidebar uses ${expectedRail}px`);
    log(
      document.querySelector(".lattice-shell")?.classList.contains("is-responsive-rail") === responsive &&
        useLattice.getState().sidebarExpanded,
      `${width}px responsive rail is ${responsive ? "compact" : "expanded"} without changing the manual preference`,
    );
    log(
      columns.length === 3 &&
        Number.parseFloat(columns[0]) === 280 &&
        Number.parseFloat(columns[2]) === 320,
      `${width}px Workspace retains Library, Canvas, and Inspector tracks`,
    );
  };
  await assertLayoutAt(1121, 224, false);
  await assertLayoutAt(1120, 56, true);
  await assertLayoutAt(1119, 56, true);
  await assertLayoutAt(1280, 224, false);
  await act(async () => document.querySelector<HTMLButtonElement>(".lattice-sidebar-toggle")?.click());
  await act(async () => wait(0));
  const saved = localStorage.getItem("lattice.platform.v1");
  const persisted = saved ? JSON.parse(saved).state : null;
  log(Number.parseFloat(getComputedStyle(appBody).gridTemplateColumns.split(/\s+/)[0]) === 56, "collapsed sidebar uses the 56px rail");
  log(persisted?.sidebarExpanded === false, "manual sidebar preference is persisted");
  log(!persisted || !("activeView" in persisted), "active page is not persisted");
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 980 });
  await act(async () => {
    window.dispatchEvent(new Event("resize"));
    await wait(220);
  });
  log(!useLattice.getState().sidebarExpanded, "responsive rail leaves the manual sidebar preference unchanged");
  log(
    document.querySelector(".lattice-shell")?.classList.contains("is-responsive-rail") === true,
    "responsive rail follows window width independently of the manual preference",
  );
  log(
    Number.parseFloat(getComputedStyle(appBody).gridTemplateColumns.split(/\s+/)[0]) === 56,
    "narrow window uses the 56px responsive rail",
  );

  await act(async () => useLattice.getState().setAccentColor("invalid-color"));
  log(useLattice.getState().accentColor === null, "accent color rejects values outside #RRGGBB");
  await act(async () => document.querySelector<HTMLButtonElement>(".lattice-settings-trigger")?.click());
  await act(async () => {
    [...document.querySelectorAll<HTMLButtonElement>(".lattice-settings-nav-list button")]
      .find((button) => button.textContent?.trim() === "Appearance")
      ?.click();
  });
  const accentPicker = document.querySelector<HTMLInputElement>('[aria-label="Choose an accent color"]');
  const nativeValueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    if (accentPicker && nativeValueSetter) nativeValueSetter.call(accentPicker, "#3366cc");
    accentPicker?.dispatchEvent(new Event("input", { bubbles: true }));
    accentPicker?.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => wait(50));
  const accentDisk = localStorage.getItem("lattice.platform.v1");
  const accentPersisted = accentDisk ? JSON.parse(accentDisk).state : null;
  log(
    useLattice.getState().accentColor === "#3366cc" &&
      document.documentElement.style.getPropertyValue("--lattice-accent") === "#3366cc",
    "Appearance picker applies a validated accent color",
  );
  log(accentPersisted?.accentColor === "#3366cc", "accent color persists in platform state");
  await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Reset accent color"]')?.click());
  await act(async () => wait(30));
  const resetDisk = localStorage.getItem("lattice.platform.v1");
  const resetPersisted = resetDisk ? JSON.parse(resetDisk).state : null;
  log(
    useLattice.getState().accentColor === null &&
      document.documentElement.style.getPropertyValue("--lattice-accent") === "",
    "Reset restores the theme default accent",
  );
  log(resetPersisted?.accentColor === null, "Reset persists the default accent preference");

  document.querySelector<HTMLElement>("#out")!.textContent = lines.join("\n");
  await act(async () => root.unmount());
  window.matchMedia = nativeMatchMedia;
}

void run();
