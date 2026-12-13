import { ShieldCheck } from "lucide-react";
import { useCallback, useState } from "react";
import { Badge, Button } from "@/components/ui/primitives";
import { backend } from "@/lib/backend";
import { boot } from "@/lib/boot";
import { useI18n } from "@/lib/i18n";

/** Error codes from the Rust core → i18n. */
export function useErrorText() {
  const { t } = useI18n();
  return useCallback(
    (e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === "needs_admin") return t("boost.error.needs_admin");
      if (msg === "cancelled") return t("boost.error.cancelled");
      if (msg === "blocked") return t("boost.error.blocked");
      if (msg === "not_ours") return t("boost.error.not_ours");
      if (msg === "bad_token") return t("cleanup.error.bad_token");
      if (msg === "background") return t("cleanup.error.background");
      if (msg === "protected_item") return t("boost.startup.protected");
      if (msg === "protected_path") return t("disk.recycle.protected");
      if (msg === "scan_running") return t("disk.recycle.scan_running");
      if (msg === "unsupported_windows") return t("boost.error.unsupported_windows");
      return t("boost.error.generic", { error: msg });
    },
    [t],
  );
}

/** "Needs administrator" next to what is locked now; nothing once the app is elevated. */
export function AdminBadge() {
  const { t } = useI18n();
  return boot.elevated ? null : <Badge tone="warning">{t("common.admin_required")}</Badge>;
}

/** Relaunch the app elevated (UAC) on `route` (and `tab`); this instance exits on success. */
export function ElevateButton({
  route,
  tab,
  size = "sm",
}: {
  route: string;
  tab?: string;
  size?: "sm" | "md";
}) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        variant="outline"
        size={size}
        onClick={() => backend.relaunchElevated(route, tab).catch((e) => setErr(errorText(e)))}
      >
        <ShieldCheck className="size-4" />
        {t("boost.elevate")}
      </Button>
      {err ? <span className="text-xs text-destructive">{err}</span> : null}
    </span>
  );
}
