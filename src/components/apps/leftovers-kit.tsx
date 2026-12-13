import { Cog, Database, File as FileIcon, Folder, Link2 } from "lucide-react";
import type { ReactNode } from "react";
import { AdminBadge } from "@/components/elevate-button";
import { ExeIcon, IconTile, useIcon } from "@/components/ui/exe-icon";
import { Badge } from "@/components/ui/primitives";
import { backend, type Leftover } from "@/lib/backend";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { APPS_REMOVED } from "@/lib/nav";
import type { LeftoverGroup } from "@/lib/ram-apps";
import { cn, formatBytes } from "@/lib/utils";

/** Shared by the Installed tab (what one app left) and the Leftovers tab (what all of them left). */

const KIND_ICON = {
  folder: Folder,
  file: FileIcon,
  shortcut: Link2,
  registry: Database,
  service: Cog,
} as const;

const CONF_TONE = { high: "success", medium: "warning", low: "neutral" } as const;
/** The core's placeholder id for the folder-first sweep (`apps::SWEEP_ID`). */
export const SWEEP_ID = "sweep:unowned";

/** The app's own icon (extracted natively, PNG; kept by the core so it survives the uninstall),
 *  else the biggest program left in its folder, else its initial on a tinted tile. */
export function AppIcon({
  id,
  name,
  size = "size-8",
  fallbackExe,
}: {
  id: string;
  name: string;
  size?: string;
  fallbackExe?: string | null;
}) {
  const own = useIcon(`app:${id}`, () => backend.appsIcon(id));
  const left = useIcon(!own && fallbackExe ? `exe:${fallbackExe.toLowerCase()}` : null, () =>
    backend.exeIcon(fallbackExe ?? ""),
  );
  return <IconTile src={own ?? left} name={name} className={cn(size, "rounded-md text-[13px]")} />;
}

export function appsError(
  e: unknown,
  t: ReturnType<typeof useI18n>["t"],
  fallback: (e: unknown) => string,
) {
  const m = e instanceof Error ? e.message : String(e);
  if (m === "protected_app") return t("apps.error.protected");
  if (m.startsWith("app_running:")) return t("apps.error.running", { exe: m.slice(12) });
  if (m === "uninstaller_blocked") return t("apps.error.blocked");
  if (m === "uninstaller_missing") return t("apps.error.missing");
  if (m === "still_installed") return t("apps.error.still_installed");
  if (m === "unknown_app" || m === "unknown_item") return t("apps.error.stale");
  return fallback(e);
}

/** Leftovers of one app: reasons + confidence, checkboxes, confirmed removal (token in the core). */
/** Apps this one's installer added and that are still installed (Parsec → its drivers). */
/** Put the last removal back; every list listening to APPS_REMOVED looks again. */
export async function undoLast(
  t: ReturnType<typeof useI18n>["t"],
  errorText: (e: unknown) => string,
) {
  try {
    const o = await backend.appsUndo();
    return t("apps.undo.done", { files: o.files, keys: o.keys, failed: o.failed });
  } catch (e) {
    return errorText(e);
  } finally {
    window.dispatchEvent(new Event(APPS_REMOVED));
  }
}

/** One owner (the app, or a folder name in the sweep): icon, total, "all of it", then each item. */
export function LeftoverGroupRow({
  g,
  picked,
  onToggle,
  icon,
}: {
  g: LeftoverGroup;
  picked: Set<number>;
  onToggle: (ids: number[], on: boolean) => void;
  icon: ReactNode;
}) {
  const { t, locale } = useI18n();
  const ids = g.items.map((x) => x.id);
  const all = ids.every((id) => picked.has(id));
  const some = !all && ids.some((id) => picked.has(id));
  return (
    <li className="rounded-md border border-border/70">
      <div className="flex items-center gap-3 border-b border-border/70 bg-foreground/3 px-3 py-2">
        <input
          type="checkbox"
          checked={all}
          ref={(el) => {
            if (el) el.indeterminate = some;
          }}
          onChange={() => onToggle(ids, !all)}
          aria-label={t("apps.group.select", { name: g.name })}
          className="size-4 accent-primary"
        />
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{g.name}</span>
          <span className="num block text-[11px] text-muted-foreground">
            {t("apps.group.total", { n: g.items.length, size: formatBytes(g.bytes, locale) })}
          </span>
        </span>
      </div>
      <LeftoverItems items={g.items} picked={picked} onToggle={onToggle} />
    </li>
  );
}

/** Each thing found, with why it is here and how sure we are. */
export function LeftoverItems({
  items,
  picked,
  onToggle,
}: {
  items: Leftover[];
  picked: Set<number>;
  onToggle: (ids: number[], on: boolean) => void;
}) {
  const { t, locale } = useI18n();
  return (
    <ul className="divide-y divide-border/70 px-3">
      {items.map((x) => {
        const Icon = KIND_ICON[x.kind];
        const kind = <Icon className="size-4 text-muted-foreground" />;
        return (
          <li key={x.id} className="flex items-start gap-3 py-2.5">
            <input
              type="checkbox"
              checked={picked.has(x.id)}
              onChange={() => onToggle([x.id], !picked.has(x.id))}
              aria-label={x.path}
              className="mt-1 size-4 accent-primary"
            />
            <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
              {x.icon ? (
                <ExeIcon
                  path={x.icon}
                  name={x.path}
                  className="size-4 bg-transparent"
                  fallback={kind}
                />
              ) : (
                kind
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono text-[12px]" title={x.path}>
                {x.path}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <Badge tone={CONF_TONE[x.confidence]}>
                  {t(`apps.conf.${x.confidence}` as I18nKey)}
                </Badge>
                {t(`apps.reason.${x.reason}` as I18nKey)}
                {x.idle_days !== undefined ? (
                  <span>{t("apps.idle", { n: x.idle_days })}</span>
                ) : null}
                {x.precious ? <Badge tone="warning">{t("apps.precious")}</Badge> : null}
                {x.needs_admin ? <AdminBadge /> : null}
              </p>
            </div>
            <span className="num shrink-0 text-xs text-muted-foreground">
              {x.bytes ? formatBytes(x.bytes, locale) : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
