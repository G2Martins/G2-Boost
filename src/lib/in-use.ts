import type { InUse } from "@/lib/backend";
import type { useI18n } from "@/lib/i18n";

/** What stayed because a program has it open, and what to do about it ("" when nothing did). */
export function inUseText(t: ReturnType<typeof useI18n>["t"], items: InUse[]): string {
  if (items.length === 0) return "";
  const each = items.map((x) =>
    t("recycle.in_use", { apps: x.by.join(", "), path: x.path.split("\\").slice(-2).join("\\") }),
  );
  return [...each, t("recycle.in_use.close")].join(" ");
}
