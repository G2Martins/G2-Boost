import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { Check, CircleHelp, TriangleAlert, X } from "lucide-react";
import {
  type ComponentProps,
  type CSSProperties,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { reducedMotion } from "@/components/ui/count-up";
import { cn } from "@/lib/utils";

/* ---------- Button ---------- */
type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "danger";
export function Button({
  variant = "secondary",
  size = "md",
  tactile,
  className,
  ...props
}: ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  /** The page's one hero CTA (primary only): sits on a base and sinks when pressed. */
  tactile?: boolean;
}) {
  const raised = tactile && variant === "primary";
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-[background-color,border-color,color,filter,translate] duration-200 ease-out-expo disabled:pointer-events-none disabled:opacity-40",
        raised ? "tactile" : "press",
        size === "sm" && "h-8 px-3 text-xs",
        size === "md" && "h-10 px-4 text-[13px]",
        size === "lg" && "h-11 px-5 text-sm",
        variant === "primary" && "sheen bg-primary text-primary-foreground hover:brightness-110",
        variant === "primary" &&
          !raised &&
          "shadow-[inset_0_1px_0_hsl(0_0%_100%/0.18),0_0_0_1px_hsl(var(--primary)/0.5)]",
        variant === "secondary" && "bg-foreground/7 text-foreground hover:bg-foreground/11",
        variant === "danger" &&
          "bg-destructive text-primary-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.16)] hover:brightness-110",
        variant === "outline" &&
          "border border-border-strong bg-transparent text-foreground hover:bg-foreground/5",
        variant === "ghost" &&
          "bg-transparent text-muted-foreground hover:bg-foreground/6 hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

/** Native `<select>` styled like the inputs (keyboard + screen readers for free). */
export const selectClass =
  "h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-ring disabled:opacity-50";

/* ---------- Card ---------- */
export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("panel p-5", className)} {...props} />;
}

export function CardTitle({
  children,
  help,
  right,
  className,
}: {
  children: ReactNode;
  help?: string;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn("mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2", className)}
    >
      <h3 className="flex min-w-0 flex-1 basis-40 items-center gap-2 font-display text-[15px] font-semibold tracking-wide">
        {children}
        {help ? <HelpHint text={help} /> : null}
      </h3>
      {right}
    </header>
  );
}

/* ---------- HelpHint (the ExitLag "?" bubble) ---------- */
export function HelpHint({ text }: { text: string }) {
  return (
    <TooltipPrimitive.Root delayDuration={150}>
      <TooltipPrimitive.Trigger asChild>
        <button
          type="button"
          aria-label={text}
          className="inline-flex size-4 items-center justify-center rounded-full text-muted-foreground/70 transition-colors hover:text-foreground"
        >
          <CircleHelp className="size-4" />
        </button>
      </TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          sideOffset={6}
          className="z-50 max-w-72 rounded-md border border-border bg-surface px-3 py-2 text-xs leading-relaxed text-foreground shadow-xl"
        >
          {text}
          <TooltipPrimitive.Arrow className="fill-surface" />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

export const TooltipProvider = TooltipPrimitive.Provider;

/* ---------- Tabs (underline style) ---------- */
export const Tabs = TabsPrimitive.Root;
export const TabsContent = TabsPrimitive.Content;

export function TabsList({
  className,
  children,
  ...props
}: ComponentProps<typeof TabsPrimitive.List>) {
  // One ink line glides under whichever tab is active (measured; re-placed on resize/switch).
  const listRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    const ink = inkRef.current;
    if (!list || !ink) return;
    const place = () => {
      const active = list.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
      ink.style.opacity = active ? "1" : "0";
      if (!active) return;
      ink.style.width = `${active.offsetWidth}px`;
      ink.style.translate = `${active.offsetLeft}px 0`;
      // Tabs that do not fit scroll: keep the active one in view, with a piece of its neighbours.
      const { offsetLeft: from, offsetWidth: w } = active;
      if (from - 48 < list.scrollLeft) list.scrollLeft = from - 48;
      else if (from + w + 48 > list.scrollLeft + list.clientWidth)
        list.scrollLeft = from + w + 48 - list.clientWidth;
      if (!ink.dataset.ready) requestAnimationFrame(() => (ink.dataset.ready = "1"));
    };
    place();
    const mo = new MutationObserver(place);
    mo.observe(list, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
    const ro = new ResizeObserver(place);
    ro.observe(list);
    const wheel = (e: WheelEvent) => {
      if (list.scrollWidth <= list.clientWidth || !e.deltaY || e.ctrlKey) return;
      e.preventDefault();
      list.scrollLeft += e.deltaY;
    };
    list.addEventListener("wheel", wheel, { passive: false });
    return () => {
      list.removeEventListener("wheel", wheel);
      mo.disconnect();
      ro.disconnect();
    };
  }, []);
  return (
    <TabsPrimitive.List
      ref={listRef}
      className={cn("tabs-strip relative flex items-end gap-1 border-b border-border", className)}
      {...props}
    >
      {children}
      <span ref={inkRef} aria-hidden className="tab-ink" />
    </TabsPrimitive.List>
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "press shrink-0 rounded-t-md px-4 py-2.5 text-[13px] font-semibold whitespace-nowrap text-muted-foreground transition-colors duration-200 ease-out-expo hover:text-foreground data-[state=active]:bg-well data-[state=active]:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

/* ---------- Meter (lit-tip bar; value 0..1) ---------- */
export type Tone = "neutral" | "accent" | "success" | "warning" | "danger";
export function Meter({
  value,
  tone = "accent",
  className,
  label,
}: {
  value: number;
  tone?: Tone;
  className?: string;
  /** Accessible name (e.g. "RAM 62%"). */
  label?: string;
}) {
  const v = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a native <meter> cannot take the lit-tip styling; the ARIA meter role reads the same
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      className={cn("meter", `tone-${tone}`, className)}
      style={{ "--v": v } as CSSProperties}
    >
      <span />
    </div>
  );
}

/* ---------- Switch ---------- */
export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full border border-border-strong bg-background transition-colors duration-200 ease-out-expo data-[state=checked]:border-foreground/80 data-[state=checked]:bg-foreground/85 disabled:opacity-40",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block size-5 translate-x-0.5 rounded-full bg-foreground shadow transition-transform duration-200 ease-out-expo data-[state=checked]:translate-x-5.5 data-[state=checked]:bg-background" />
    </SwitchPrimitive.Root>
  );
}

/* ---------- Status pill / badge ---------- */
export function StatusPill({
  tone,
  children,
  className,
}: {
  tone: "success" | "warning" | "danger" | "neutral";
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-md px-3 py-1.5 font-display text-[13px] font-semibold tracking-wide",
        tone === "success" && "bg-success/12 text-success",
        tone === "warning" && "bg-warning/12 text-warning",
        tone === "danger" && "bg-destructive/12 text-destructive",
        tone === "neutral" && "bg-card-hover text-muted-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Tinted chip: 12% fill + text + 1px inset ring of the same tone (status used sparingly). */
const BADGE_TONE = {
  neutral: "bg-foreground/6 text-muted-foreground ring-foreground/10",
  accent: "bg-primary/12 text-primary ring-primary/25",
  success: "bg-success/12 text-success ring-success/25",
  warning: "bg-warning/12 text-warning ring-warning/25",
  danger: "bg-destructive/12 text-destructive ring-destructive/25",
} as const;

export function Badge({
  children,
  className,
  title,
  tone,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  tone?: keyof typeof BADGE_TONE;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]",
        tone && ["ring-1 ring-inset", BADGE_TONE[tone]],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ---------- Skeleton (shimmer; static under reduced motion) ---------- */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("skeleton block h-4 w-full", className)} />;
}

/* ---------- Modal (native <dialog>: focus trap, Esc and inert page for free) ---------- */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  closeLabel,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  closeLabel: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open) {
      // Also cancels a close still fading out (reopened within 240 ms).
      d.removeAttribute("data-closing");
      d.inert = false;
      if (!d.open) d.showModal();
      return;
    }
    if (d.open) {
      // Exit is shorter than entry (200 vs 300 ms); close for real when it ends.
      const done = () => {
        d.removeAttribute("data-closing");
        d.inert = false;
        d.close();
      };
      if (reducedMotion()) return done();
      d.setAttribute("data-closing", "");
      // A second click or Enter on the confirm button while it fades would start the job twice.
      d.inert = true;
      const timer = window.setTimeout(done, 240);
      return () => window.clearTimeout(timer);
    }
  }, [open]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click only catches the backdrop; the keyboard closes with Esc (onCancel) or the X button
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault(); // Esc: let the owner animate the close
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // click on the backdrop
      }}
    >
      <div className="flex flex-col gap-4 p-5">
        <header className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="font-display text-[16px] font-semibold tracking-wide">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="press -m-1 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/6 hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </header>
        <div className="text-[13px] leading-relaxed">{children}</div>
        {footer ? <footer className="flex justify-end gap-2">{footer}</footer> : null}
      </div>
    </dialog>
  );
}

/* ---------- Loading scope: every MetricRow inside shows a skeleton while loading ---------- */
const Loading = createContext(false);
export function LoadingScope({ loading, children }: { loading: boolean; children: ReactNode }) {
  return <Loading.Provider value={loading}>{children}</Loading.Provider>;
}

/* ---------- Metric row (label · value · check) ---------- */
export function MetricRow({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  const loading = useContext(Loading);
  return (
    <div className="flex items-center justify-between py-2.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-2">
        {loading ? (
          <Skeleton className="h-3.5 w-24" />
        ) : (
          <span className="num font-semibold">{value}</span>
        )}
        {ok === undefined || loading ? null : (
          <span
            aria-hidden
            className={cn(
              "inline-flex size-4 items-center justify-center rounded-full",
              ok ? "bg-success text-background" : "bg-destructive text-background",
            )}
          >
            {ok ? (
              <Check className="size-3" strokeWidth={3} />
            ) : (
              <TriangleAlert className="size-2.5" strokeWidth={3} />
            )}
          </span>
        )}
      </span>
    </div>
  );
}

/* ---------- Empty state ---------- */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-70 flex-col items-center justify-center gap-3 text-center">
      <div className="flex size-11 items-center justify-center rounded-full border border-border bg-card-hover text-muted-foreground">
        {icon}
      </div>
      <p className="font-display text-sm font-semibold">{title}</p>
      {body ? <p className="max-w-md text-xs text-muted-foreground">{body}</p> : null}
      {action}
    </div>
  );
}

/* ---------- r11:activity · job ring + done mark ---------- */
/** Small progress ring: `value` 0..1 fills the arc; null = unknown total (a short arc that turns,
 *  still under reduced motion). Color = the parent's `tone-*`. */
export function ProgressRing({
  value,
  size = 22,
  className,
}: {
  value: number | null;
  size?: number;
  className?: string;
}) {
  const v = value === null ? undefined : Math.min(1, Math.max(0, value));
  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      aria-hidden
      className={cn("job-ring", className)}
      data-indeterminate={v === undefined ? "" : undefined}
      style={{ "--v": v } as CSSProperties}
    >
      <circle className="track" cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3.2" />
      <circle
        className="arc"
        cx="18"
        cy="18"
        r="15.9155"
        fill="none"
        strokeWidth="3.2"
        strokeLinecap="round"
        pathLength={100}
      />
    </svg>
  );
}

/** Check (or cross) that draws itself once when a job ends; static under reduced motion. */
export function DoneMark({
  ok,
  size = 22,
  className,
}: {
  ok: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("check-draw shrink-0", className)}
    >
      <circle cx="12" cy="12" r="10.4" strokeWidth="1.5" opacity="0.35" />
      <path
        d={ok ? "M7.2 12.4l3.2 3.2 6.4-6.8" : "M8.6 8.6l6.8 6.8M15.4 8.6l-6.8 6.8"}
        strokeWidth="2.2"
        pathLength={1}
      />
    </svg>
  );
}

/** Inline outcome of a click: a turning ring while it runs, then a check that draws (or a cross).
 *  Re-key it by the text so the mark draws again for the next result. */
export function ActionNote({
  state,
  children,
}: {
  state: "working" | "ok" | "err";
  children: ReactNode;
}) {
  return (
    <p
      role="status"
      className={cn(
        "flex items-center gap-2 text-xs",
        state === "working" && "tone-accent text-muted-foreground",
        state === "ok" && "text-success",
        state === "err" && "text-destructive",
      )}
    >
      {state === "working" ? (
        <ProgressRing value={null} size={15} />
      ) : (
        <DoneMark ok={state === "ok"} size={16} />
      )}
      {children}
    </p>
  );
}
