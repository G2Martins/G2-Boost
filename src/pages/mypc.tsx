import { FileDown, RefreshCw, ScrollText } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { BiosGuideCard } from "@/components/bios-guide";
import { CheckupTab } from "@/components/checkup";
import { DiskHealthCard } from "@/components/disk-health";
import { useErrorText } from "@/components/elevate-button";
import { AnticheatPanel } from "@/components/games/anticheat-panel";
import { LuliCard } from "@/components/luli-card";
import { FirmwareCard } from "@/components/mypc/firmware";
import { Portrait } from "@/components/mypc/portrait";
import { ScoreCard } from "@/components/mypc/scores";
import { PageBody, PageHeader, rise } from "@/components/shell/page-header";
import {
  Button,
  Card,
  CardTitle,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/primitives";
import {
  type AppInfo,
  backend,
  type DiskHealth,
  type Firmware,
  inTauri,
  type Profile,
  type WinSat,
} from "@/lib/backend";
import { takeStartTab } from "@/lib/boot";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { useLuli } from "@/lib/luli";
import { cn } from "@/lib/utils";

/** "Meu PC": the machine as a portrait, then its switches, its Windows scores and the full sheet. */
export function MyPc({ elevated }: { elevated: boolean }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const { report } = useLuli();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sat, setSat] = useState<WinSat | null>(null);
  const [fw, setFw] = useState<Firmware | null>(null);
  const [drives, setDrives] = useState<DiskHealth[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const started = useRef(false);

  const load = useCallback(async (refresh: boolean) => {
    setBusy(true);
    const [p, w] = await Promise.all([backend.systemProfile(refresh), backend.winsatLast()]);
    if (p) setProfile(p);
    if (w) setSat(w);
    const f = await backend.firmwareInfo();
    if (f) setFw(f);
    setBusy(false);
  }, []);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      void load(false);
      backend.diskHealth().then((d) => setDrives(d ?? []));
    }
  }, [load]);

  const saveReport = async () => {
    setMsg(null);
    try {
      const path = await backend.reportSave();
      setMsg(t("mypc.report_saved", { path }));
    } catch (e) {
      setMsg(errorText(e));
    }
  };
  const loading = inTauri && !profile;

  return (
    <>
      <Portrait
        profile={profile}
        report={report}
        health={drives}
        loading={loading}
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy || !inTauri}
              onClick={() => load(true)}
            >
              <RefreshCw className={cn("size-4", busy && "animate-spin")} />
              {t("mypc.refresh")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!inTauri || !profile}
              onClick={saveReport}
            >
              <FileDown className="size-4" />
              {t("mypc.save_report")}
            </Button>
          </div>
        }
      />
      {msg ? <p className="animate-rise text-xs text-foreground/90">{msg}</p> : null}
      <LuliCard
        findings={[
          "xmp_off",
          "single_channel",
          "ram_low",
          "vram_low",
          "rebar_off",
          "gpu_driver_old",
          "bios_old",
          "legacy_boot",
          "secure_boot_off",
          "tpm_missing",
          "anticheat_blocked",
          "iommu_off",
          "vuln_driver_blocklist_off",
          "hdd_system",
        ]}
        asks={[
          { label: "ai.quick.upgrade" },
          { label: "luli.ask.mypc.bios" },
          { label: "ai.quick.errors" },
        ]}
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
        <FirmwareCard profile={profile} fw={fw} loading={inTauri && !fw} index={2} />
        <ScoreCard sat={sat} elevated={elevated} index={3} />
        <SheetCard profile={profile} fw={fw} loading={loading} index={4} />
        <AnticheatPanel compact elevated={elevated} index={5} />
        <BiosGuideCard elevated={elevated} index={6} />
      </div>
      <DiskHealthCard drives={drives} elevated={elevated} />
    </>
  );
}

/** Every remaining value, exactly as Windows reports it. */
function SheetCard({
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
  const { t } = useI18n();
  const cpu = p?.cpu_detail;
  const hex = (n: number) => n.toString(16).toUpperCase();
  const yn = (v: boolean) => (v ? t("settings.yes") : t("settings.no"));
  const dimms = p?.memory.filter((m) => m.size_bytes > 0) ?? [];
  const configured = dimms.find((m) => m.configured_mts > 0)?.configured_mts;
  const rated = Math.max(0, ...dimms.map((m) => m.rated_mts ?? 0));
  const rows: [I18nKey, string][][] = [
    [
      ["mypc.cpu", p?.cpu ?? "—"],
      [
        "mypc.cpu_fms",
        cpu ? `${cpu.vendor} · ${hex(cpu.family)} / ${hex(cpu.model)} / ${hex(cpu.stepping)}` : "—",
      ],
      [
        "mypc.cores",
        p ? t("mypc.cores_value", { phys: p.cores_physical, logical: p.cores_logical }) : "—",
      ],
      ["mypc.ht", cpu ? yn(cpu.hyperthreading) : "—"],
      [
        "mypc.virtualization",
        fw?.hypervisor_present ? t("mypc.fw.virt.hyperv") : cpu ? yn(cpu.virtualization) : "—",
      ],
      ["mypc.microcode", cpu?.microcode ?? "—"],
    ],
    [
      ["mypc.computer", p?.computer ?? "—"],
      ["mypc.os", p?.os ?? "—"],
      [
        "mypc.uptime",
        p
          ? t("mypc.uptime_value", {
              h: Math.floor(p.uptime_secs / 3600),
              m: Math.floor((p.uptime_secs % 3600) / 60),
            })
          : "—",
      ],
      ["settings.elevated", p ? yn(p.elevated) : "—"],
      [
        "mypc.memory.speed_row",
        dimms.length > 0
          ? t("mypc.memory.speed", {
              configured: configured ?? "?",
              spd: dimms[0]?.speed_mts || "?",
            }) + (rated > 0 ? ` · ${t("mypc.memory.rated", { rated })}` : "")
          : "—",
      ],
    ],
  ];
  return (
    <Card className="animate-rise xl:col-span-2" style={rise(index)}>
      <CardTitle>
        <ScrollText className="size-4" />
        {t("mypc.sheet")}
      </CardTitle>
      <div className="grid gap-x-10 lg:grid-cols-2">
        {rows.map((col) => (
          <dl key={col[0]?.[0]} className="divide-y divide-border text-xs">
            {col.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-6 py-2.5">
                <dt className="shrink-0 text-muted-foreground">{t(label)}</dt>
                <dd className="min-w-0 text-right font-semibold tabular-nums">
                  {loading ? <Skeleton className="h-3.5 w-24" /> : value}
                </dd>
              </div>
            ))}
          </dl>
        ))}
      </div>
      {cpu && cpu.flags.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-1">
          <span className="mr-2 text-xs text-muted-foreground">{t("mypc.flags")}</span>
          {cpu.flags.map((f) => (
            <span
              key={f}
              className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
            >
              {f}
            </span>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

/** Meu PC route: the hardware sheet (+ disk health) and the Check-up. */
export function MyPcPage() {
  const { t } = useI18n();
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => {
    backend.appInfo().then(setInfo);
  }, []);
  const elevated = info?.elevated ?? false;
  // Controlled so a check-up row can send the user to the overview (BIOS guide, disk health).
  const [tab, setTab] = useState(() => (takeStartTab() === "checkup" ? "checkup" : "overview"));
  return (
    <PageHeader
      title={t("nav.mypc")}
      subtitle={t("mypc.subtitle")}
      tabs={
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="overview">{t("dash.tab.overview")}</TabsTrigger>
            <TabsTrigger value="checkup">{t("mypc.tab.checkup")}</TabsTrigger>
          </TabsList>
          <TabsContent value="overview">
            <PageBody className="px-0 pb-0">
              <MyPc elevated={elevated} />
            </PageBody>
          </TabsContent>
          <TabsContent value="checkup">
            <PageBody className="px-0 pb-0">
              <CheckupTab onOverview={() => setTab("overview")} />
            </PageBody>
          </TabsContent>
        </Tabs>
      }
    />
  );
}
