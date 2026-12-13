import { getCurrentWebview } from "@tauri-apps/api/webview";
import { LucideProvider, X } from "lucide-react";
import { lazy, Suspense, useEffect, useLayoutEffect, useState } from "react";
import { ActivityEffects } from "@/components/shell/activity";
import { AdminGate } from "@/components/shell/admin-gate";
import { AppShell, type Route } from "@/components/shell/app-shell";
import { PageBoundary } from "@/components/shell/page-boundary";
import { Button, TooltipProvider } from "@/components/ui/primitives";
import { Toaster, toast } from "@/components/ui/toast";
import { backend, inTauri } from "@/lib/backend";
import { boot } from "@/lib/boot";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { setHere, startJobs } from "@/lib/jobs";
import { LuliProvider } from "@/lib/luli";
import { emitDrop, navigate, onNavigate, openOrphans } from "@/lib/nav";
import { DashboardPage } from "@/pages/dashboard";

/** Every page but the first one shown is its own chunk: the window opens without parsing them. */
const LOAD = {
  disk: () => import("@/pages/disk").then((m) => ({ default: m.DiskPage })),
  cleanup: () => import("@/pages/cleanup").then((m) => ({ default: m.CleanupPage })),
  apps: () => import("@/pages/apps").then((m) => ({ default: m.AppsPage })),
  network: () => import("@/pages/network").then((m) => ({ default: m.NetworkPage })),
  games: () => import("@/pages/games").then((m) => ({ default: m.GamesPage })),
  boost: () => import("@/pages/boost").then((m) => ({ default: m.BoostPage })),
  console: () => import("@/pages/console").then((m) => ({ default: m.ConsolePage })),
  ai: () => import("@/pages/ai").then((m) => ({ default: m.AiPage })),
  connections: () => import("@/pages/connections").then((m) => ({ default: m.ConnectionsPage })),
  activity: () => import("@/pages/activity").then((m) => ({ default: m.ActivityPage })),
  settings: () => import("@/pages/settings").then((m) => ({ default: m.SettingsPage })),
  maintenance: () => import("@/pages/maintenance").then((m) => ({ default: m.MaintenancePage })),
  gpu: () => import("@/pages/gpu").then((m) => ({ default: m.GpuPage })),
  security: () => import("@/pages/security").then((m) => ({ default: m.SecurityPage })),
  mypc: () => import("@/pages/mypc").then((m) => ({ default: m.MyPcPage })),
  hwmonitor: () => import("@/pages/hwmonitor").then((m) => ({ default: m.HwMonitorPage })),
  setup: () => import("@/pages/setup").then((m) => ({ default: m.SetupPage })),
  debloat: () => import("@/pages/debloat").then((m) => ({ default: m.DebloatPage })),
  peripherals: () => import("@/pages/peripherals").then((m) => ({ default: m.PeripheralsPage })),
  profiles: () => import("@/pages/profiles").then((m) => ({ default: m.ProfilesPage })),
  overlay: () => import("@/pages/overlay").then((m) => ({ default: m.OverlayPage })),
  mousetest: () => import("@/pages/mousetest").then((m) => ({ default: m.MouseTestPage })),
  monitortest: () => import("@/pages/monitortest").then((m) => ({ default: m.MonitorTestPage })),
  packetloss: () => import("@/pages/packetloss").then((m) => ({ default: m.PacketLossPage })),
} satisfies Record<
  Exclude<Route, "dashboard">,
  () => Promise<{ default: () => React.JSX.Element }>
>;
const LAZY: Partial<Record<Route, React.ComponentType>> = Object.fromEntries(
  Object.entries(LOAD).map(([r, load]) => [r, lazy(load)]),
);
const PAGES = { ...LAZY, dashboard: DashboardPage } as Record<Route, React.ComponentType>;
/** Once the first page is up, fetch the others in the background: changing pages stays instant. */
const preload = () => {
  for (const load of Object.values(LOAD)) void load();
};

const isRoute = (r: string | null | undefined): r is Route => !!r && r in PAGES;

function RemovedBanner({
  name,
  onOpen,
  onClose,
}: {
  name: string;
  onOpen: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="animate-rise sticky top-0 z-40 flex items-center gap-3 border-b border-border-strong bg-surface/95 px-6 py-2.5 backdrop-blur">
      <span className="text-[13px]">{t("apps.removed_banner", { name })}</span>
      <Button size="sm" variant="primary" className="ml-auto" onClick={onOpen}>
        {t("apps.removed_banner.action")}
      </Button>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("common.cancel")}
        className="press flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/6 hover:text-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>("dashboard");
  const [visit, setVisit] = useState(0);
  const [version, setVersion] = useState("0.1.0");
  const [elevated, setElevated] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  // "Sempre abrir como administrador" from an unelevated launch: explain, then ask UAC.
  const [askAdmin, setAskAdmin] = useState(false);
  useEffect(() => {
    // Pointer halo/glare: one listener for the whole app; `.halo` cards and `.poster` covers only
    // read --mx/--my (posters also lean toward the pointer: --rx/--ry, used under a fine pointer).
    const move = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(".halo, .poster");
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      el.style.setProperty("--mx", `${x}px`);
      el.style.setProperty("--my", `${y}px`);
      if (el.classList.contains("poster")) {
        el.style.setProperty("--ry", `${((x / r.width - 0.5) * 9).toFixed(2)}deg`);
        el.style.setProperty("--rx", `${((0.5 - y / r.height) * 9).toFixed(2)}deg`);
      }
    };
    document.addEventListener("pointermove", move, { passive: true });
    return () => document.removeEventListener("pointermove", move);
  }, []);
  useEffect(() => {
    const id = window.setTimeout(preload, 1500);
    return () => window.clearTimeout(id);
  }, []);
  // r11:activity: jobs and the bell listen from boot, so leaving a page never loses its progress.
  useEffect(startJobs, []);
  // Layout effect: before the new page's own effects start any job.
  useLayoutEffect(() => setHere(route), [route]);
  useEffect(() => {
    backend.appInfo().then((i) => {
      if (i) {
        setVersion(i.version);
        setElevated(i.elevated);
        boot.elevated = i.elevated;
        if (i.start_tab) boot.startTab = i.start_tab;
        boot.autorun = i.autorun;
        if (i.scan_path) boot.scanPath = i.scan_path;
        if (isRoute(i.start_route)) setRoute(i.start_route);
        setAskAdmin(i.ask_admin);
      } else {
        // Browser (`bun run dev`, e2e tests): `#/route/tab` picks the page — dev aid only.
        const [r, tab] = window.location.hash.replace(/^#\/?/, "").split("/");
        if (tab) boot.startTab = tab;
        if (isRoute(r)) setRoute(r);
      }
      setReady(true);
    });
    return onNavigate((r) => {
      setRoute(r);
      // A tab was asked for: open the page again even when it is the current one (pages read the
      // tab on mount).
      if (boot.startTab) setVisit((v) => v + 1);
    });
  }, []);
  useEffect(() => {
    if (!inTauri) return;
    // An .exe/.lnk dropped anywhere on the window → the uninstaller finds its app.
    const off = getCurrentWebview().onDragDropEvent((e) => {
      if (e.payload.type !== "drop") return;
      const path = e.payload.paths[0];
      if (!path) return;
      // r11:luli: a SKILL.md or skill .zip goes to Conexões › Skills (the core holds the file).
      if (/\.(md|zip)$/i.test(path)) {
        setRoute("connections");
        return;
      }
      emitDrop(path);
      setRoute("apps");
    });
    return () => {
      void off.then((f) => f());
    };
  }, []);
  // SmartDelete: an app removed outside G2 Boost → offer its leftovers.
  const [removed, setRemoved] = useState<string | null>(null);
  useEffect(() => {
    const off = backend.on<{ id: string; name: string }>("apps:removed", (a) => setRemoved(a.name));
    return () => {
      void off.then((f) => f());
    };
  }, []);
  // New exposure seen by the background monitor → count on the Segurança icon.
  const [exposureAlerts, setExposureAlerts] = useState(0);
  useEffect(() => {
    backend.exposureAlerts().then((a) => a && setExposureAlerts(a.length));
    const off = backend.on<unknown[]>("exposure:alerts", (a) => setExposureAlerts(a.length));
    return () => {
      void off.then((f) => f());
    };
  }, []);
  const Page = PAGES[route];
  return (
    <I18nProvider>
      <LuliProvider>
        <TooltipProvider>
          <LucideProvider strokeWidth={1.5}>
            <AppShell
              route={route}
              onNavigate={setRoute}
              version={version}
              elevated={elevated}
              badges={{ security: exposureAlerts }}
            >
              {removed ? (
                <RemovedBanner
                  name={removed}
                  onOpen={() => {
                    setRemoved(null);
                    openOrphans();
                    setRoute("apps");
                  }}
                  onClose={() => setRemoved(null)}
                />
              ) : null}
              {ready ? (
                // Only the content area enters (200 ms, 4 px); the shell stays still.
                <div key={`${route}:${visit}`} className="route-enter min-h-full">
                  <PageBoundary>
                    <Suspense>
                      <Page />
                    </Suspense>
                  </PageBoundary>
                </div>
              ) : null}
            </AppShell>
            {askAdmin ? <AdminGate route={route} onSkip={() => setAskAdmin(false)} /> : null}
            <ToasterI18n />
            <ActivityEffects route={route} />
          </LucideProvider>
        </TooltipProvider>
      </LuliProvider>
    </I18nProvider>
  );
}

function ToasterI18n() {
  const { t } = useI18n();
  // One look at GitHub a few seconds after launch (when on in Settings): a toast if newer.
  useEffect(() => {
    if (!inTauri) return;
    const id = window.setTimeout(async () => {
      const s = await backend.settingsGet();
      if (!s?.update_auto_check) return;
      const u = await backend.updateCheck().catch(() => null);
      if (!u?.newer) return;
      toast(t("update.toast", { version: u.latest }), {
        tone: "accent",
        duration: 12000,
        action: { label: t("update.toast.action"), run: () => navigate("settings") },
      });
    }, 4000);
    return () => window.clearTimeout(id);
  }, [t]);
  return <Toaster closeLabel={t("common.close")} />;
}
