import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Banner + title, like the ExitLag section header. Tabs render inside it (bottom-left). */
export function PageHeader({
  title,
  subtitle,
  tabs,
  actions,
}: {
  title: string;
  subtitle?: string;
  tabs?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="banner relative min-h-full overflow-hidden px-(--page) pt-5 pb-(--page) md:pt-7">
      {/* Actions that do not fit beside the title go below it, whole. */}
      <div className="relative flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="title-rise font-display text-[22px] font-semibold tracking-wide">
            {title}
          </h1>
          {subtitle ? (
            <p className="animate-rise mt-1 text-xs text-muted-foreground" style={rise(1)}>
              {subtitle}
            </p>
          ) : null}
          <div className="title-rule" aria-hidden />
        </div>
        {actions ? <div className="relative mb-1">{actions}</div> : null}
      </div>
      <div className={cn("relative mt-5", tabs ? "" : "h-2")}>{tabs}</div>
    </div>
  );
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-4 p-(--page)", className)}>{children}</div>;
}

/** Staggered reveal for lists of cards: `className="animate-rise" style={rise(i)}` (60 ms steps, CSS caps at 8). */
export function rise(index: number): CSSProperties {
  return { "--i": index } as CSSProperties;
}
