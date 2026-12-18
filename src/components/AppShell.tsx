"use client";

import {
  Activity,
  Bell,
  Sparkles,
  PanelLeft,
  Database,
  ChevronRight,
  Compass,
  FileText,
  LayoutGrid,
  Menu,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  X,
} from "lucide-react";
import * as Drawer from "@radix-ui/react-dialog";
import { Brand } from "./Brand";
import { Dialog, DialogContent } from "./arc/dialog/dialog";
import { Button } from "./arc/button/button";
import { FindTopic } from "./FindTopic";
import "./workspace.css";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import type { OriginCounts, ReplayResult, ReplayState, ResolvedAIProvider } from "@/lib/types";
import { ORIGIN_COLORS } from "./Indicators";

export const DATA_CHANGED_EVENT = "trendradar:data-changed";

export function notifyDataChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT));
  }
}

interface HealthSummary {
  totalPosts: number;
  origins: OriginCounts;
  topicCount: number;
  unacknowledgedAlerts: number;
  replayState: ReplayState;
  ai: {
    activeProvider: ResolvedAIProvider;
    activeModel: string;
  };
}

const NAV_GROUPS = [
  {
    label: "Intelligence",
    items: [
      { href: "/overview", label: "Overview", icon: LayoutGrid },
      { href: "/trends", label: "Trend discovery", icon: Compass },
      { href: "/ai-intelligence", label: "AI intelligence", icon: Sparkles },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/monitoring", label: "Social monitoring", icon: Activity },
      { href: "/alerts", label: "Alerts", icon: Bell },
      { href: "/reports", label: "Reports", icon: FileText },
    ],
  },
] as const;

function routeHeading(pathname: string): string {
  if (pathname === "/overview") return "Overview";
  if (pathname === "/trends") return "Trend discovery";
  if (pathname.startsWith("/trends/")) return "Trend dossier";
  if (pathname.startsWith("/monitoring")) return "Social monitoring";
  if (pathname.startsWith("/ai-intelligence")) return "AI intelligence";
  if (pathname.startsWith("/alerts")) return "Alerts";
  if (pathname.startsWith("/reports")) return "Reports";
  if (pathname.startsWith("/settings")) return "Settings";
  return "TrendRadar";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/") return children;
  return <Workspace pathname={pathname}>{children}</Workspace>;
}

function Workspace({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [healthFailed, setHealthFailed] = useState(false);
  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{
    tone: "ok" | "error";
    title: string;
    detail: string;
  } | null>(null);

  const loadHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as HealthSummary;
      setHealth(data);
      setHealthFailed(false);
    } catch {
      setHealthFailed(true);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHealth();
    }, 0);
    const handler = () => void loadHealth();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_CHANGED_EVENT, handler);
    };
  }, [loadHealth]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleReplay = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/demo/replay", { method: "POST" });
      const data = (await res.json()) as
        ReplayResult | { exhausted: true; message: string; maxSteps: number } | { error: string };
      if (!res.ok || "error" in data) {
        setToast({
          tone: "error",
          title: "Replay failed",
          detail: "error" in data ? data.error : "Unexpected server response",
        });
        return;
      }
      if ("exhausted" in data) {
        setToast({ tone: "ok", title: "Replay finished", detail: data.message });
        return;
      }
      const topMover = [...data.rankChanges].sort((a, b) => {
        const da = a.previousScore === null ? a.newScore : a.newScore - a.previousScore;
        const db = b.previousScore === null ? b.newScore : b.newScore - b.previousScore;
        return db - da;
      })[0];
      const mover = topMover
        ? topMover.previousRank === null
          ? ` New cluster: ${topMover.topicName} (${topMover.newScore.toFixed(1)}).`
          : ` Top shift: ${topMover.topicName} (${topMover.previousScore?.toFixed(1)} to ${topMover.newScore.toFixed(1)}).`
        : "";
      setToast({
        tone: "ok",
        title: `Simulated batch ${data.step} of ${data.maxSteps} applied`,
        detail: `${data.recordsInserted} inserted, ${data.recordsDeduplicated} deduplicated, ${data.newAlertsCount} new alert(s).${mover}`,
      });
      notifyDataChanged();
    } catch {
      setToast({
        tone: "error",
        title: "Network error",
        detail: "Could not reach /api/demo/replay",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const data = (await res.json()) as { inserted?: number; error?: string };
      if (!res.ok || data.error) {
        setToast({
          tone: "error",
          title: "Reset failed",
          detail: data.error || "Could not restore simulated baseline",
        });
        return;
      }
      setToast({
        tone: "ok",
        title: "Baseline restored",
        detail: `Reset simulated dataset to Step 0 with ${data.inserted ?? 0} records.`,
      });
      notifyDataChanged();
    } catch {
      setToast({ tone: "error", title: "Update failed", detail: "Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  const handleSyncLive = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/collect/sync", { method: "POST" });
      const data = (await res.json()) as {
        totalInserted?: number;
        totalDeduplicated?: number;
        runs?: Array<{ source: string; status: string }>;
        error?: string;
      };
      if (!res.ok || data.error) {
        setToast({
          tone: "error",
          title: "Sync failed",
          detail: data.error || "Live source sync failed",
        });
        return;
      }
      const statuses = (data.runs ?? []).map((r) => `${r.source}: ${r.status}`).join(", ");
      setToast({
        tone: "ok",
        title: "Live sync checked",
        detail: `${statuses}. ${data.totalInserted ?? 0} inserted, ${data.totalDeduplicated ?? 0} deduplicated.`,
      });
      notifyDataChanged();
    } catch {
      setToast({ tone: "error", title: "Update failed", detail: "Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  const replayStep = health?.replayState.currentStep ?? 0;
  const replayMax = health?.replayState.maxSteps ?? 3;
  const replayDone = replayStep >= replayMax;

  const navigation = (mini: boolean) => (
    <div className="workspace-nav">
      <div className="rail-head">
        <Brand />
        <Drawer.Close aria-label="Close navigation" className="lg:hidden" tabIndex={mini ? -1 : 0}>
          <X size={18} />
        </Drawer.Close>
      </div>
      <nav aria-label="Workspace">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <h2>{group.label}</h2>
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(href + "/");
              return (
                <Link
                  key={href}
                  href={href}
                  aria-label={label}
                  title={mini ? label : undefined}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon size={17} strokeWidth={1.7} />
                  <span>{label}</span>
                  {href === "/alerts" && !!health?.unacknowledgedAlerts && (
                    <b>{health.unacknowledgedAlerts}</b>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="mt-auto">
        <Link
          href="/settings"
          aria-label="Settings"
          title={mini ? "Settings" : undefined}
          aria-current={pathname === "/settings" ? "page" : undefined}
          onClick={() => setMobileOpen(false)}
        >
          <Settings size={17} strokeWidth={1.7} />
          <span>Settings</span>
        </Link>
        {health && !mini && (
          <div className="rail-info">
            <Link
              href="/monitoring"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 text-ink hover:text-signal"
            >
              <Database size={15} /> Workspace data
            </Link>
            <p>
              {health.totalPosts.toLocaleString("en-US")} records · {health.topicCount} topics
            </p>
            <p>
              Analysis{" "}
              <span className="float-right text-ink-secondary">
                {health.ai.activeProvider === "rule-based"
                  ? "Rule-based"
                  : health.ai.activeProvider === "gemini"
                    ? "Gemini"
                    : "OpenAI"}
              </span>
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <Drawer.Root open={mobileOpen} onOpenChange={setMobileOpen}>
      <div className="flex min-h-screen bg-canvas text-ink">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-ink focus:p-2 focus:text-xs focus:text-canvas"
        >
          Skip to main content
        </a>
        <aside data-mini={collapsed} className="workspace-rail print-hide hidden lg:block">
          {navigation(collapsed)}
        </aside>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-black/65" />
          <Drawer.Content className="fixed inset-y-0 left-0 z-50 w-64 bg-rail" aria-describedby={undefined}>
            <Drawer.Title className="sr-only">Workspace navigation</Drawer.Title>
            {navigation(false)}
          </Drawer.Content>
        </Drawer.Portal>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="workspace-header print-hide">
            <Drawer.Trigger aria-label="Open navigation" className="p-1 lg:hidden">
              <Menu size={20} />
            </Drawer.Trigger>
            <button
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden p-1 lg:block"
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeft size={17} />
            </button>
            <div className="hidden items-center gap-3 text-[13px] sm:flex">
              <span className="hidden xl:inline">Workspace</span>
              <ChevronRight className="hidden xl:inline" size={13} />
              <span className="text-ink">{routeHeading(pathname)}</span>
            </div>
            <FindTopic />
            {healthFailed && (
              <button className="text-xs text-warning" onClick={() => void loadHealth()}>
                Retry status
              </button>
            )}
            {!healthFailed && health && (
              <Tooltip
                content={
                  health.origins.live +
                  " live, " +
                  health.origins.imported +
                  " imported, " +
                  health.origins.simulated +
                  " simulated records"
                }
              >
                <Link className="flex flex-wrap items-center gap-2" href="/monitoring">
                  {(["live", "imported", "simulated"] as const)
                    .filter((o) => health.origins[o] > 0)
                    .map((o) => (
                      <span
                        key={o}
                        className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[.045em]"
                        style={{ color: ORIGIN_COLORS[o] }}
                      >
                        <span className="size-1.5 rounded-full bg-current" />
                        {o}
                      </span>
                    ))}
                </Link>
              </Tooltip>
            )}
            <DropdownMenu
              label={
                busy ? "Updating…" : replayDone ? "Dataset · 3/3" : `Replay · ${replayStep}/${replayMax}`
              }
              icon={<Play className="h-3.5 w-3.5" strokeWidth={1.6} />}
              items={[
                {
                  label: replayDone
                    ? "All replay batches applied"
                    : `Advance demo +1 day (${replayStep + 1}/${replayMax})`,
                  icon: <Play className="h-3.5 w-3.5" strokeWidth={1.6} />,
                  disabled: busy || replayDone,
                  onSelect: () => {
                    void handleReplay();
                  },
                },
                {
                  label: "Sync live API sources",
                  icon: <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} />,
                  disabled: busy,
                  onSelect: () => {
                    void handleSyncLive();
                  },
                },
                {
                  label: "Reset demo to baseline",
                  icon: <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.6} />,
                  separatorBefore: true,
                  disabled: busy,
                  onSelect: () => {
                    setConfirmReset(true);
                  },
                },
              ]}
            />
          </header>

          <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
            <DialogContent
              title="Reset the demo?"
              description="This restores the simulated baseline and clears all alert history and cached briefs. Live and imported posts, alert rules and settings stay in place."
            >
              <div className="flex justify-end gap-3">
                <Button variant="secondary" onClick={() => setConfirmReset(false)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    setConfirmReset(false);
                    void handleResetDemo();
                  }}
                >
                  Reset demo
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1620px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8"
          >
            {children}
          </main>
        </div>

        <div
          aria-live="polite"
          aria-atomic="true"
          className="print-hide pointer-events-none fixed bottom-4 right-4 left-4 ml-auto z-50 flex max-w-sm flex-col gap-2"
        >
          {toast && (
            <div
              className={`pointer-events-auto rounded-[10px] border bg-raised px-4 py-3 text-xs shadow-[0_14px_36px_rgba(0,0,0,0.5)] ${
                toast.tone === "error" ? "border-danger/45" : "border-line-strong"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-ink">{toast.title}</p>
                  <p className="mt-0.5 leading-relaxed text-ink-secondary">{toast.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  aria-label="Dismiss notification"
                  className="rounded p-0.5 text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Drawer.Root>
  );
}
