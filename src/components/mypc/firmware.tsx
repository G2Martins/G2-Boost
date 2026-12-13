import { ShieldCheck } from "lucide-react";
import { rise } from "@/components/shell/page-header";
import { Card, CardTitle, Skeleton } from "@/components/ui/primitives";
import type { Firmware, Profile } from "@/lib/backend";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Item = {
  label: I18nKey;
  /** null = Windows cannot tell. */
  on: boolean | null;
  text: string;
  /** Better on than off: off is worth a look. The others are a matter of use. */
  wanted?: boolean;
};

/** The switches of the board, drawn as the little switch block they are. They show, never set. */
export function FirmwareCard({
  profile: p,
  fw,
  loading,
  index,
}: {
  profile: Profile | null;
  fw: Firmware | null;
  loading: boolean;
  index: number;
}) {
  const { t, locale } = useI18n();
  const yn = (v: boolean | null | undefined) =>
    v == null ? t("mypc.fw.unknown") : v ? t("settings.yes") : t("settings.no");
  const simple = (label: I18nKey, v: boolean | null | undefined, wanted = false): Item => ({
    label,
    on: v ?? null,
    text: yn(v),
    wanted,
  });
  const items: Item[] = [
    simple("mypc.secure_boot", p?.secure_boot, true),
    {
      label: "mypc.tpm",
      on: p ? p.tpm !== null : null,
      text: p ? (p.tpm ?? t("mypc.tpm.none")) : "—",
      wanted: true,
    },
    {
      label: "mypc.fw.boot",
      on: fw?.boot_mode ? fw.boot_mode === "uefi" : null,
      text: fw?.boot_mode ? t(`mypc.fw.boot.${fw.boot_mode}`) : t("mypc.fw.unknown"),
      wanted: true,
    },
    {
      label: "mypc.fw.disk_style",
      on: fw?.system_gpt ?? null,
      text:
        fw?.system_gpt == null
          ? t("mypc.fw.unknown")
          : t(fw.system_gpt ? "mypc.fw.gpt" : "mypc.fw.mbr"),
      wanted: true,
    },
    simple("mypc.fw.xmp", fw?.memory_at_rated_speed, true),
    {
      label: "mypc.fw.rebar",
      on: fw?.resizable_bar ?? null,
      text:
        fw?.resizable_bar == null
          ? t("mypc.fw.unknown")
          : `${yn(fw.resizable_bar)} (${fw.bar1_mb} MB)`,
      wanted: true,
    },
    {
      label: "mypc.fw.virt",
      on: fw ? fw.hypervisor_present || fw.virtualization_enabled : null,
      text: fw?.hypervisor_present ? t("mypc.fw.virt.hyperv") : yn(fw?.virtualization_enabled),
    },
    simple("mypc.fw.iommu", fw?.iommu),
    simple("mypc.fw.fast_startup", fw?.fast_startup),
    simple("mypc.fw.hibernation", fw?.hibernation),
  ];
  const known = items.filter((i) => i.wanted && i.on !== null);
  const facts: [I18nKey, string][] = [
    ["mypc.board", p?.board ?? "—"],
    ...(p?.system_model && p.system_model !== p.board
      ? ([["mypc.model", p.system_model]] as [I18nKey, string][])
      : []),
    ["mypc.bios", p?.bios ? `${p.bios.vendor} ${p.bios.version} (${p.bios.date})` : "—"],
    [
      "mypc.fw.bios_age",
      fw?.bios_age_days != null
        ? t("mypc.fw.years", {
            n: (fw.bios_age_days / 365).toLocaleString(locale, { maximumFractionDigits: 1 }),
          })
        : "—",
    ],
    ["mypc.type", p ? t(p.laptop ? "mypc.laptop" : "mypc.desktop") : "—"],
  ];
  return (
    <Card className="animate-rise flex flex-col" style={rise(index)}>
      <CardTitle
        help={t("mypc.fw.note")}
        right={
          known.length > 0 ? (
            <span className="text-xs text-muted-foreground tabular-nums">
              {t("mypc.fw.good", { n: known.filter((i) => i.on).length, total: known.length })}
            </span>
          ) : null
        }
      >
        <ShieldCheck className="size-4" />
        {t("mypc.board_bios")}
      </CardTitle>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-x-5 gap-y-4">
        {items.map((i) => (
          <li key={i.label} className="flex items-center gap-3">
            <span
              aria-hidden
              className={cn(
                "dip",
                i.on === null
                  ? "tone-neutral"
                  : i.wanted
                    ? i.on
                      ? "tone-success"
                      : "tone-warning"
                    : "tone-neutral",
              )}
              data-on={loading ? undefined : (i.on ?? undefined)}
            />
            <span className="min-w-0">
              <span className="block text-xs leading-snug text-muted-foreground">{t(i.label)}</span>
              {loading ? (
                <Skeleton className="mt-1 h-3.5 w-16" />
              ) : (
                <span
                  className={cn(
                    "block text-[13px] leading-snug font-semibold",
                    i.on === null && "font-normal text-muted-foreground",
                    i.on === false && i.wanted && "text-warning",
                  )}
                >
                  {i.text}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <dl className="mt-auto flex flex-wrap gap-x-7 gap-y-2 pt-5 text-xs">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[11px] text-muted-foreground">{t(label)}</dt>
            <dd className="font-semibold">{loading ? "…" : value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
