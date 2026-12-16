"use client";

import {
  Activity,
  Bell,
  BookOpenText,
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
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import type {
  OriginCounts,
  ReplayResult,
  ReplayState,
  ResolvedAIProvider,
} from "@/lib/types";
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
      { href: "/", label: "Overview", icon: LayoutGrid },
      { href: "/trends", label: "Trend discovery", icon: Compass },
      { href: "/ai-intelligence", label: "AI intelligence", icon: BookOpenText },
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
  if (pathname === "/") return "Overview";
  if (pathname === "/trends") return "Trend discovery";
  if (pathname.startsWith("/trends/")) return "Trend dossier";
  if (pathname.startsWith("/monitoring")) return "Social monitoring";
  if (pathname.startsWith("/ai-intelligence")) return "AI intelligence";
  if (pathname.startsWith("/alerts")) return "Alerts";
  if (pathname.startsWith("/reports")) return "Reports";
  if (pathname.startsWith("/settings")) return "Settings";
  return "TrendRadar";
}

function BrandMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="12" cy="12" r="8.25" stroke="#424e5b" strokeWidth="1.35" />
      <path
        d="M12 3.75A8.25 8.25 0 0 1 20.25 12"
        stroke="#52bfb2"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <line
        x1="12"
        y1="12"
        x2="17.2"
        y2="6.8"
        stroke="#eef1f4"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.6" fill="#52bfb2" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{
    tone: "ok" | "error";
    title: string;
    detail: string;
  } | null>(null);

  const loadHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as HealthSummary;
      setHealth(data);
    } catch {
      // Retain previous telemetry on transient failure.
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
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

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
        | ReplayResult
        | { exhausted: true; message: string; maxSteps: number }
        | { error: string };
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
      const statuses = (data.runs ?? [])
        .map((r) => `${r.source}: ${r.status}`)
        .join(", ");
      setToast({
        tone: "ok",
        title: "Live sync checked",
        detail: `${statuses}. ${data.totalInserted ?? 0} inserted, ${data.totalDeduplicated ?? 0} deduplicated.`,
      });
      notifyDataChanged();
    } finally {
      setBusy(false);
    }
  };

  const replayStep = health?.replayState.currentStep ?? 0;
  const replayMax = health?.replayState.maxSteps ?? 3;
  const replayDone = replayStep >= replayMax;

  const provenance = (() => {
    if (!health) return { label: "Loading", dot: "#76828f", tip: "Reading SQLite index" };
    const { live, imported, simulated } = health.origins;
    const detail = `${live} live · ${imported} imported · ${simulated} simulated (${health.totalPosts} total)`;
    if (live > 0 && simulated === 0 && imported === 0) {
      return { label: `${live} live`, dot: ORIGIN_COLORS.live, tip: detail };
    }
    if (simulated > 0 && live === 0 && imported === 0) {
      return { label: `${simulated} simulated`, dot: ORIGIN_COLORS.simulated, tip: detail };
    }
    if (imported > 0 && live === 0 && simulated === 0) {
      return { label: `${imported} imported`, dot: ORIGIN_COLORS.imported, tip: detail };
    }
    return { label: `${health.totalPosts} mixed`, dot: "#52bfb2", tip: detail };
  })();

  const isSettingsActive = pathname.startsWith("/settings");

  const renderNav = () => (
    <div className="flex h-full flex-col bg-rail">
      <div className="flex h-14 items-center justify-between border-b border-line px-4">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.02em] text-ink"
        >
          <BrandMark />
          <span>TrendRadar</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-secondary hover:bg-raised hover:text-ink lg:hidden"
        >
          <X className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-4">
        <div className="space-y-6">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-2.5 text-xs font-medium text-ink-muted">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const showCount =
                    item.href === "/alerts" &&
                    health !== null &&
                    health.unacknowledgedAlerts > 0;

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex h-9 items-center justify-between rounded-[6px] px-2.5 text-[13px] font-medium transition-colors ${
                          active
                            ? "bg-raised text-ink"
                            : "text-ink-secondary hover:bg-surface hover:text-ink"
                        }`}
                      >
                        {active && (
                          <span
                            className="absolute left-0 top-2 bottom-2 w-[2px] rounded-r bg-signal"
                            aria-hidden="true"
                          />
                        )}
                        <span className="flex items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? "text-ink" : "text-ink-muted"
                            }`}
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </span>
                        {showCount && (
                          <span className="font-mono text-xs tabular-nums text-ink-muted">
                            {health.unacknowledgedAlerts}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      <div className="border-t border-line px-3 py-3">
        <Link
          href="/settings"
          onClick={() => setMobileOpen(false)}
          aria-current={isSettingsActive ? "page" : undefined}
          className={`relative mb-3 flex h-9 items-center gap-2.5 rounded-[6px] px-2.5 text-[13px] font-medium transition-colors ${
            isSettingsActive
              ? "bg-raised text-ink"
              : "text-ink-secondary hover:bg-surface hover:text-ink"
          }`}
        >
          {isSettingsActive && (
            <span
              className="absolute left-0 top-2 bottom-2 w-[2px] rounded-r bg-signal"
              aria-hidden="true"
            />
          )}
          <Settings
            className={`h-4 w-4 shrink-0 ${
              isSettingsActive ? "text-ink" : "text-ink-muted"
            }`}
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span>Settings</span>
        </Link>

        <dl className="space-y-1.5 border-t border-line-subtle px-2.5 pt-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-muted">Synthesis</dt>
            <dd className="text-ink-secondary">
              {health?.ai.activeProvider === "gemini"
                ? "Gemini"
                : health?.ai.activeProvider === "openai"
                  ? "OpenAI"
                  : "Rule-based"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-muted">Replay batch</dt>
            <dd className="font-mono tabular-nums text-ink-secondary">
              {health ? `${replayStep} / ${replayMax}` : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-muted">Clusters</dt>
            <dd className="font-mono tabular-nums text-ink-secondary">
              {health ? health.topicCount : "—"}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[6px] focus:bg-ink focus:px-3 focus:py-1.5 focus:text-xs focus:font-medium focus:text-canvas"
      >
        Skip to main content
      </a>

      <aside className="print-hide hidden w-60 shrink-0 border-r border-line lg:block">
        <div className="sticky top-0 h-screen">{renderNav()}</div>
      </aside>

      {mobileOpen && (
        <div
          className="print-hide fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            className="fixed inset-0 bg-black/65"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-64 border-r border-line">
            {renderNav()}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="print-hide sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-line bg-canvas px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-line bg-surface text-ink-secondary hover:bg-raised hover:text-ink lg:hidden"
            >
              <Menu className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
            </button>
            <span className="truncate text-xs font-medium text-ink-secondary">
              {routeHeading(pathname)}
            </span>
            <span className="hidden h-3.5 w-px bg-line sm:inline-block" aria-hidden="true" />
            <Tooltip content={provenance.tip}>
              <span
                tabIndex={0}
                className="hidden cursor-help items-center gap-1.5 text-xs text-ink-muted sm:inline-flex"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: provenance.dot }}
                  aria-hidden="true"
                />
                <span className="tabular-nums">{provenance.label}</span>
              </span>
            </Tooltip>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/monitoring"
              className="hidden text-xs text-ink-muted transition-colors hover:text-ink md:inline"
            >
              {health ? `${health.totalPosts.toLocaleString("en-US")} records` : "Sources"}
            </Link>
            <DropdownMenu
              label={
                busy
                  ? "Updating…"
                  : replayDone
                    ? "Dataset · 3/3"
                    : `Replay · ${replayStep}/${replayMax}`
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
                    void handleResetDemo();
                  },
                },
              ]}
            />
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 outline-none lg:px-8"
        >
          {children}
        </main>
      </div>

      <div
        aria-live="polite"
        aria-atomic="true"
        className="print-hide pointer-events-none fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2"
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
                <p className="mt-0.5 leading-relaxed text-ink-secondary">
                  {toast.detail}
                </p>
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
  );
}
