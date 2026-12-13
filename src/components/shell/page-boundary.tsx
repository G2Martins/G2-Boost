import { LayoutDashboard, RotateCcw, TriangleAlert } from "lucide-react";
import { Component, type ReactNode } from "react";
import { Button, EmptyState } from "@/components/ui/primitives";
import { useI18n } from "@/lib/i18n";
import { navigate } from "@/lib/nav";

/** One broken screen (or a page chunk that did not load) never takes the whole window down. */
export class PageBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Crash message={this.state.error.message} onRetry={() => this.setState({ error: null })} />
    );
  }
}

function Crash({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="p-6">
      <EmptyState
        icon={<TriangleAlert className="size-5 text-warning" />}
        title={t("crash.title")}
        body={t("crash.body")}
        action={
          <>
            <div className="flex gap-2">
              <Button variant="primary" onClick={onRetry}>
                <RotateCcw className="size-4" />
                {t("crash.retry")}
              </Button>
              <Button variant="outline" onClick={() => navigate("dashboard")}>
                <LayoutDashboard className="size-4" />
                {t("crash.home")}
              </Button>
            </div>
            <details className="max-w-lg text-xs text-muted-foreground">
              <summary className="cursor-pointer hover:text-foreground">
                {t("crash.detail")}
              </summary>
              <p className="mt-2 font-mono break-words">{message}</p>
            </details>
          </>
        }
      />
    </div>
  );
}
