import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { HelpHint } from "@/components/ui/primitives";
import { formatSensor, type HeatTone, type HwLive, WINDOW } from "@/lib/hw";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * The moving shapes of the hardware monitor. One idea for all of them: a sheet of paper one
 * minute wide that slides one step per sample (`.hw-paper`, transform only, on the compositor),
 * while the pen at its right edge glides to the new value in the same second. No timers and no
 * animation loops here: without a new sample nothing moves.
 */

/** Alternating names restart the slide on each sample without re-mounting the drawing. */
const beat = (seq: number) => (seq % 2 ? "a" : "b");
const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** `d` of a line over the window (x: one unit per sample, y: 0 top, 100 bottom). */
function line(values: number[], y: (v: number) => number): string {
  const first = WINDOW - values.length;
  return values.map((v, i) => `${i ? "L" : "M"}${first + i},${y(v).toFixed(1)}`).join("");
}
const under = (d: string, n: number, base: number) =>
  d ? `${d}L${WINDOW - 1},${base}L${WINDOW - n},${base}Z` : "";

/** One minute of a reading. `lo`/`hi` fix the scale; without them it fits what was seen. */
export function Spark({
  values,
  seq,
  lo,
  hi,
  fit = 0,
  tone = "accent",
  className,
}: {
  values: number[];
  seq: number;
  lo?: number;
  hi?: number;
  /** Smallest span of an auto scale, so a steady reading draws a steady line. */
  fit?: number;
  tone?: HeatTone | "neutral";
  className?: string;
}) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max(0, fit - (max - min)) / 2;
  const from = lo ?? min - pad;
  const to = Math.max(from + 1e-9, hi ?? max + pad);
  const y = (v: number) => 96 - clamp((v - from) / (to - from)) * 92;
  const d = line(values, y);
  return (
    <div aria-hidden className={cn("hw-lane", `tone-${tone}`, className)}>
      <svg
        className="hw-paper"
        data-beat={beat(seq)}
        viewBox={`0 0 ${WINDOW - 1} 100`}
        preserveAspectRatio="none"
        role="presentation"
      >
        <path d={under(d, values.length, 100)} className="wash" />
        <path d={d} className="ink" />
      </svg>
      <span className="hw-pen" style={{ transform: `translateY(${y(values.at(-1) ?? from)}%)` }} />
    </div>
  );
}

/** Two flows on one scale, mirrored at the middle: in above, out below. */
export function Wave({
  up,
  down,
  seq,
  floor,
  className,
}: {
  up: number[];
  down: number[];
  seq: number;
  /** The scale never shrinks below this, so idle noise stays a flat line. */
  floor: number;
  className?: string;
}) {
  const top = Math.max(floor, ...up, ...down);
  const a = line(up, (v) => 50 - (v / top) * 47);
  const b = line(down, (v) => 50 + (v / top) * 47);
  return (
    <div aria-hidden className={cn("hw-lane hw-wave tone-accent", className)}>
      <svg
        className="hw-paper"
        data-beat={beat(seq)}
        viewBox={`0 0 ${WINDOW - 1} 100`}
        preserveAspectRatio="none"
        role="presentation"
      >
        <path d={under(a, up.length, 50)} className="wash" />
        <path d={a} className="ink" />
        <path d={under(b, down.length, 50)} className="wash out" />
        <path d={b} className="ink out" />
      </svg>
    </div>
  );
}

/** Where a reading is on its scale; the lowest and the highest seen stay as marks. */
export function Scale({
  value,
  min,
  max,
  lo = 0,
  hi,
  tone = "accent",
  hot,
  className,
}: {
  value: number;
  min?: number;
  max?: number;
  lo?: number;
  hi: number;
  tone?: HeatTone | "neutral";
  /** Where the scale starts to mean trouble: that stretch is tinted. */
  hot?: number;
  className?: string;
}) {
  const at = (v: number) => clamp((v - lo) / Math.max(1e-9, hi - lo));
  return (
    <span aria-hidden className={cn("hw-scale", `tone-${tone}`, className)}>
      <span className="track">
        {hot === undefined ? null : <span className="hot" style={{ left: pct(at(hot)) }} />}
        <span className="fill" style={{ transform: `translateX(${pct(at(value) - 1)})` }} />
      </span>
      {min === undefined || max === undefined ? null : (
        <>
          <span className="seen" style={{ left: pct(at(min)) }} />
          <span className="seen" style={{ left: pct(at(max)) }} />
        </>
      )}
    </span>
  );
}

/** One instrument: name, value, its last minute, and the scale with the lowest and highest marks. */
export function Reading({
  live,
  id,
  label,
  help,
  lo = 0,
  hi,
  fit,
  tone = "accent",
  hot,
  note,
}: {
  live: HwLive;
  /** Sensor id; null = this PC does not report it: said as unknown, never drawn. */
  id: string | null;
  label: string;
  help?: string;
  lo?: number;
  hi: number;
  fit?: number;
  tone?: HeatTone | "neutral";
  hot?: number;
  /** Small text after the value ("de 12 GB"). */
  note?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const s = id ? live.sensor(id) : undefined;
  const stat = s && live.stats.get(s.id);
  if (!s || !stat)
    return (
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {label}
          {help ? <HelpHint text={help} /> : null}
          <span className="ml-auto font-semibold">{t("hw.live.unknown")}</span>
        </p>
        <span aria-hidden className="hw-blank mt-1.5 block h-11 rounded" />
      </div>
    );
  const text = (v: number) => formatSensor(v, s.unit, locale);
  return (
    // Secondary readings stay in ink; the ember is for the pen, and the tone for what matters.
    <div className={cn("min-w-0", tone === "accent" && "hw-quiet")}>
      <p className="flex items-baseline gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
        {label}
        <span
          className={cn(
            "ml-auto font-display text-[15px] leading-none font-semibold text-foreground tabular-nums",
            tone === "warning" && "text-warning",
            tone === "danger" && "text-destructive",
          )}
        >
          {text(s.value)}
        </span>
        {note ? <span className="text-[11px]">{note}</span> : null}
      </p>
      <Spark
        values={live.history(s.id)}
        seq={live.snap?.seq ?? 0}
        fit={fit ?? (hi - lo) * 0.25}
        tone={tone}
        className="mt-1.5 h-7"
      />
      <div
        className="mt-1.5 flex items-center gap-2 text-[10px] text-muted-foreground tabular-nums"
        title={t("hw.live.range", { min: text(stat.min), max: text(stat.max) })}
      >
        <span>{text(stat.min)}</span>
        <Scale
          value={s.value}
          min={stat.min}
          max={stat.max}
          lo={lo}
          hi={hi}
          tone={tone}
          hot={hot}
          className="flex-1"
        />
        <span>{text(stat.max)}</span>
      </div>
    </div>
  );
}

/** Rows this tall carry their number and value; a 64-thread strip is read by shape and hover. */
const LABELLED = 16;

/**
 * Every thread for the last minute: one row each, one cell per second, the stronger the ember the
 * busier. The bars at the right edge are the same rows now. Drawn once per sample.
 */
export function ThreadTape({ live, ids }: { live: HwLive; ids: string[] }) {
  const { t, locale } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [over, setOver] = useState<{ row: number; ago: number } | null>(null);
  const snap = live.snap;
  const rows = ids.length;
  // As tall as the readings beside it, but few threads do not become fat bands.
  const height = rows <= LABELLED ? Math.min(300, rows * 34) : Math.min(360, rows * 9);

  useLayoutEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !snap) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(c.clientWidth * dpr);
    const h = Math.round(height * dpr);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    } else ctx.clearRect(0, 0, w, h);
    // Read from the token on every sample: the theme can change while the page is open.
    const ink = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim();
    ctx.fillStyle = `hsl(${ink})`;
    const cw = w / (WINDOW + 1);
    const rh = h / rows;
    const gap = rh > 10 * dpr ? 2 * dpr : 1;
    ids.forEach((id, r) => {
      const past = live.history(id);
      past.forEach((v, i) => {
        ctx.globalAlpha = 0.07 + 0.93 * clamp(v / 100) ** 1.3;
        ctx.fillRect((WINDOW + 1 - past.length + i) * cw, r * rh, cw - gap, rh - gap);
      });
    });
  }, [snap, ids, live, height, rows]);

  const at = over && live.history(ids[over.row] ?? "").at(-1 - over.ago);
  const value = (v: number) => formatSensor(v, "%", locale);
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
        {over && at != null ? (
          <span className="text-foreground">
            {over.ago === 0
              ? t("hw.live.cell.now", { n: over.row, value: value(at) })
              : t("hw.live.cell", { n: over.row, value: value(at), s: over.ago })}
          </span>
        ) : (
          <>
            {t("hw.live.threads")}
            <HelpHint text={t("hw.live.threads.help")} />
          </>
        )}
        <span aria-hidden className="ml-auto flex items-center gap-1.5 text-[10px] tabular-nums">
          0%
          <span className="hw-ramp" />
          100%
        </span>
      </div>
      <div className="flex gap-3">
        <div
          role="img"
          aria-label={t("hw.live.threads")}
          className="hw-lane min-w-0 flex-1"
          style={{ height }}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setOver({
              row: Math.min(rows - 1, Math.floor(((e.clientY - r.top) / r.height) * rows)),
              ago: Math.max(0, Math.floor(((r.right - e.clientX) / r.width) * WINDOW)),
            });
          }}
          onPointerLeave={() => setOver(null)}
        >
          <canvas
            ref={canvas}
            className="hw-paper tape"
            data-beat={beat(snap?.seq ?? 0)}
            style={{ "--cols": WINDOW } as CSSProperties}
          />
        </div>
        <ol
          aria-hidden
          className={cn("flex shrink-0 flex-col", rows <= LABELLED ? "w-32" : "w-20")}
          style={{ height }}
        >
          {ids.map((id, i) => {
            const v = live.sensor(id)?.value ?? 0;
            return (
              <li key={id} className="flex min-h-0 flex-1 items-center gap-2 tabular-nums">
                {rows <= LABELLED ? (
                  <span className="w-4 text-right text-[10px] text-muted-foreground">{i}</span>
                ) : null}
                <span className="hw-bar tone-accent flex-1">
                  <span style={{ transform: `translateX(${pct(clamp(v / 100) - 1)})` }} />
                </span>
                {rows <= LABELLED ? (
                  <span className="w-8 text-right text-[11px] font-semibold">{Math.round(v)}%</span>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
      <div
        aria-hidden
        className="mt-1.5 flex justify-between text-[10px] text-muted-foreground"
        style={{ paddingRight: rows <= LABELLED ? "8.75rem" : "5.75rem" }}
      >
        <span>{t("hw.live.ago")}</span>
        <span>{t("hw.live.now")}</span>
      </div>
    </div>
  );
}

/**
 * How one whole splits right now, as one tall bar: each part starts where the one before ends and
 * what is left is the empty track. The names and sizes below are the legend.
 */
export function Tank({
  parts,
  rest,
  total,
  format,
  tone = "accent",
}: {
  parts: { name: string; value: number; soft?: boolean }[];
  rest: { name: string; value: number };
  total: number;
  format: (v: number) => string;
  tone?: HeatTone | "neutral";
}) {
  let end = 0;
  const ends = parts.map((p) => {
    end += p.value / Math.max(1, total);
    return clamp(end);
  });
  return (
    <div className={`tone-${tone}`}>
      <div aria-hidden className="hw-tank">
        {/* The longest first: each shorter one covers its start. */}
        {parts
          .map((p, i) => (
            <span
              key={p.name}
              data-soft={p.soft}
              style={{ transform: `translateX(${pct((ends[i] ?? 0) - 1)})` }}
            />
          ))
          .reverse()}
      </div>
      <dl className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {[...parts, { ...rest, soft: undefined, rest: true }].map((p) => (
          <div key={p.name} className="flex items-center gap-1.5">
            <span aria-hidden className="hw-key" data-soft={p.soft} data-rest={"rest" in p} />
            <dt className="text-muted-foreground">{p.name}</dt>
            <dd className="font-semibold tabular-nums">{format(p.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
