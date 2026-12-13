import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import type { CSSProperties, ReactNode } from "react";
import type { Tone } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const TILE: Record<Tone, string> = {
  neutral: "bg-foreground/6 text-muted-foreground",
  accent: "bg-primary/12 text-primary",
  success: "bg-success/12 text-success",
  warning: "bg-warning/12 text-warning",
  danger: "bg-destructive/12 text-destructive",
};

/** The finding in one sentence, above the chart that proves it. */
export function Story({
  icon,
  tone = "neutral",
  children,
  note,
  className,
}: {
  icon: ReactNode;
  tone?: Tone;
  children: ReactNode;
  note?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span
        aria-hidden
        className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", TILE[tone])}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="font-display text-[15px] leading-snug font-semibold">{children}</p>
        {note ? <p className="mt-0.5 text-xs text-muted-foreground">{note}</p> : null}
      </div>
    </div>
  );
}

export type Bar = {
  id: string;
  icon?: ReactNode;
  name: ReactNode;
  sub?: ReactNode;
  /** null = no reading: no bar, only the text. */
  value: number | null;
  text: string;
  /** The bar the story is about (accent); the others stay neutral. A tone wins over it. */
  focus?: boolean;
  tone?: Tone;
  title?: string;
  /** Badge or button at the end of the row. */
  end?: ReactNode;
};

/** Horizontal bars on one shared scale, the value at the tip of each. */
export function BarList({
  rows,
  max: scale = 0,
  className,
}: {
  rows: Bar[];
  /** Shared scale when one chart is split over several lists. */
  max?: number;
  className?: string;
}) {
  const max = Math.max(1e-9, scale, ...rows.map((r) => r.value ?? 0));
  return (
    <ul className={cn("bars", className)}>
      {rows.map((r) => (
        <li key={r.id} title={r.title}>
          <span className="flex min-w-0 items-center gap-2.5">
            {r.icon}
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold">{r.name}</span>
              {r.sub ? (
                <span className="num block truncate text-[11px] text-muted-foreground">
                  {r.sub}
                </span>
              ) : null}
            </span>
          </span>
          <span className="flex min-w-0 items-center gap-2">
            {r.value === null ? null : (
              <span
                aria-hidden
                className={cn("bar", `tone-${r.tone ?? (r.focus ? "accent" : "neutral")}`)}
                style={{ "--v": r.value / max } as CSSProperties}
              />
            )}
            <span
              className={cn(
                "num shrink-0 text-xs",
                r.value === null
                  ? "text-muted-foreground"
                  : r.focus
                    ? "font-semibold"
                    : "text-foreground/85",
              )}
            >
              {r.text}
            </span>
          </span>
          <span className="flex shrink-0 items-center justify-end gap-2">{r.end}</span>
        </li>
      ))}
    </ul>
  );
}

export type Column = { id: string; value: number; tip: ReactNode; focus?: boolean };

/** Columns over time, oldest first. The story above names the focus; hover tells each one. */
export function Columns({ data, label }: { data: Column[]; label: string }) {
  const max = Math.max(1e-9, ...data.map((d) => d.value));
  return (
    <div role="img" aria-label={label} className="columns-chart">
      {data.map((d) => (
        <TooltipPrimitive.Root key={d.id} delayDuration={60}>
          <TooltipPrimitive.Trigger asChild>
            <span className="slot">
              <span
                className={cn("col", d.focus ? "tone-accent" : "tone-neutral")}
                style={{ "--v": d.value / max } as CSSProperties}
              />
            </span>
          </TooltipPrimitive.Trigger>
          <TooltipPrimitive.Portal>
            <TooltipPrimitive.Content
              sideOffset={6}
              className="z-50 rounded-md border border-border bg-surface px-3 py-2 text-xs leading-relaxed shadow-xl"
            >
              {d.tip}
            </TooltipPrimitive.Content>
          </TooltipPrimitive.Portal>
        </TooltipPrimitive.Root>
      ))}
    </div>
  );
}
