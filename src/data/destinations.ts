import {
  Activity,
  BrushCleaning,
  Cable,
  Camera,
  Copy,
  Download,
  Flag,
  Gamepad2,
  Gauge,
  Globe,
  HardDrive,
  ListTree,
  type LucideIcon,
  MemoryStick,
  PackageOpen,
  Power,
  Radar,
  RefreshCw,
  Rocket,
  Route,
  Router,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Thermometer,
  Trash2,
  Undo2,
  Wifi,
  Wrench,
  Zap,
} from "lucide-react";
import type { Route as Screen } from "@/components/shell/app-shell";
import type { I18nKey } from "@/lib/i18n";

/**
 * What people come to do, in their words, and the screen (and tab) that does it. Feeds the search
 * (Ctrl+K) and, with `goal`, the tiles on the dashboard. Text in `find.<id>`, search words in
 * `find.<id>.kw`.
 */
export type Destination = {
  id: string;
  route: Screen;
  tab?: string;
  icon: LucideIcon;
  goal?: boolean;
};

export const DESTINATIONS: Destination[] = [
  { id: "slow_pc", route: "boost", icon: Gauge, goal: true },
  { id: "slow_net", route: "network", tab: "diagnosis", icon: Radar, goal: true },
  { id: "full_disk", route: "cleanup", icon: BrushCleaning, goal: true },
  { id: "stutter", route: "games", icon: Gamepad2, goal: true },
  { id: "slow_browser", route: "boost", tab: "browser", icon: Globe, goal: true },
  { id: "hot", route: "hwmonitor", icon: Thermometer, goal: true },
  { id: "slow_boot", route: "boost", tab: "startup", icon: Power, goal: true },
  { id: "fresh", route: "setup", icon: Rocket, goal: true },
  { id: "ram_full", route: "boost", tab: "ram", icon: MemoryStick },
  { id: "uninstall", route: "apps", tab: "installed", icon: Trash2 },
  { id: "leftovers", route: "apps", tab: "orphans", icon: PackageOpen },
  { id: "install", route: "apps", tab: "install", icon: Download },
  { id: "update_all", route: "apps", tab: "updates", icon: RefreshCw },
  { id: "big_files", route: "disk", tab: "largest", icon: HardDrive },
  { id: "dupes", route: "disk", tab: "dupes", icon: Copy },
  { id: "speedtest", route: "network", tab: "scanner", icon: Gauge },
  { id: "game_ping", route: "network", tab: "games", icon: Gamepad2 },
  { id: "wifi", route: "network", tab: "wifi", icon: Wifi },
  { id: "who_net", route: "network", tab: "usage", icon: Activity },
  { id: "devices", route: "network", tab: "devices", icon: Router },
  { id: "dns", route: "boost", tab: "dns", icon: Globe },
  { id: "trace", route: "network", tab: "tools", icon: Route },
  { id: "ads", route: "debloat", icon: Flag },
  { id: "camera", route: "boost", tab: "privacy", icon: Camera },
  { id: "power", route: "boost", tab: "power", icon: Zap },
  { id: "procs", route: "boost", tab: "procs", icon: ListTree },
  { id: "undo", route: "profiles", tab: "restore", icon: Undo2 },
  { id: "fix_windows", route: "maintenance", icon: Wrench },
  { id: "exposed", route: "security", icon: ShieldAlert },
  { id: "ai_key", route: "connections", icon: Cable },
  { id: "checkup", route: "mypc", tab: "checkup", icon: Stethoscope },
  { id: "anticheat", route: "games", icon: ShieldCheck },
];

export const destLabel = (id: string) => `find.${id}` as I18nKey;
export const destWords = (id: string) => `find.${id}.kw` as I18nKey;
export const pageHint = (r: Screen) => `hint.${r}` as I18nKey;

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** How many words of the query start a word of the text (accents, case and "o", "de" aside). */
export function score(query: string, text: string): number {
  const split = (v: string) =>
    fold(v)
      .split(/[^a-z0-9:]+/)
      .filter(Boolean);
  const all = split(query);
  const asked = all.filter((q) => q.length > 2);
  const words = split(text);
  return (asked.length ? asked : all).filter((q) => words.some((w) => w.startsWith(q))).length;
}
