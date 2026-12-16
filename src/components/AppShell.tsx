"use client";

import {
  Activity,
  Bell,
  Compass,
  FileBarChart2,
  LayoutDashboard,
  Menu,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { OriginCounts, ReplayResult, ReplayState, ResolvedAIProvider } from "@/lib/types";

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

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/trends", label: "Trend Discovery", icon: Compass },
  { href: "/monitoring", label: "Social Monitoring", icon: Activity },
  { href: "/ai-intelligence", label: "AI Intelligence", icon: Sparkles },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/reports", label: "Reports", icon: FileBarChart2 },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function routeTitle(pathname: string): string {
  if (pathname === "/") return "Overview";
  if (pathname === "/trends") return "Trend Discovery";
  if (pathname.startsWith("/trends/")) return "Trend Details";
  if (pathname.startsWith("/monitoring")) return "Social Monitoring";
  if (pathname.startsWith("/ai-intelligence")) return "AI Intelligence";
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
      <rect
        x="1.5"
        y="1.5"
        width="21"
        height="21"
        rx="5"
        fill="#111114"
        stroke="#2d2d37"
        strokeWidth="1.5"
      />
      <circle cx="12" cy="12" r="6.5" stroke="#3f3f46" strokeWidth="1.2" />
      <path
        d="M12 5.5A6.5 6.5 0 0 1 18.5 12"
        stroke="#10b981"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M12 12L16.2 7.8"
        stroke="#34d399"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.75" fill="#10b981" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [replaying, setReplaying] = useState(false);
  const [toast, setToast] = useState<{
    tone: "success" | "info" | "error";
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
      // Keep previous status pill silently on transient error.
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHealth();
    }, 0);
    const handler = () => {
      void loadHealth();
    };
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
    const timer = setTimeout(() => setToast(null), 6500);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleReplay = async () => {
    setReplaying(true);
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
          detail: "error" in data ? data.error : "Unexpected server response.",
        });
        return;
      }

      if ("exhausted" in data) {
        setToast({
          tone: "info",
          title: "Replay complete",
          detail: data.message,
        });
        return;
      }

      const topMover = [...data.rankChanges].sort((a, b) => {
        const deltaA = (a.previousScore ?? 0) === 0 ? a.newScore : a.newScore - (a.previousScore ?? 0);
        const deltaB = (b.previousScore ?? 0) === 0 ? b.newScore : b.newScore - (b.previousScore ?? 0);
        return deltaB - deltaA;
      })[0];

      const moverNote = topMover
        ? topMover.previousRank === null
          ? ` New topic: ${topMover.topicName} (${topMover.newScore.toFixed(1)}).`
          : ` Top mover: ${topMover.topicName} (${topMover.previousScore?.toFixed(1)} → ${topMover.newScore.toFixed(1)}).`
        : "";

      setToast({
        tone: "success",
        title: `Simulated replay ${data.step}/${data.maxSteps} applied`,
        detail: `Inserted ${data.recordsInserted}, deduplicated ${data.recordsDeduplicated}, triggered ${data.newAlertsCount} new alert(s).${moverNote}`,
      });
      notifyDataChanged();
    } catch {
      setToast({
        tone: "error",
        title: "Network error",
        detail: "Could not reach /api/demo/replay.",
      });
    } finally {
      setReplaying(false);
    }
  };

  const handleResetDemo = async () => {
    setReplaying(true);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const data = (await res.json()) as { inserted?: number; error?: string };
      if (!res.ok || data.error) {
        setToast({
          tone: "error",
          title: "Reset failed",
          detail: data.error || "Could not reset simulated data.",
        });
        return;
      }
      setToast({
        tone: "info",
        title: "Demo dataset reset to Step 0",
        detail: `Restored ${data.inserted ?? 0} deterministic simulated records.`,
      });
      notifyDataChanged();
    } finally {
      setReplaying(false);
    }
  };

  const replayDone =
    health !== null && health.replayState.currentStep >= health.replayState.maxSteps;

  const provenanceLabel = (() => {
    if (!health) return "Loading dataset...";
    const { live, imported, simulated } = health.origins;
    const active: string[] = [];
    if (live > 0) active.push(`${live} Live`);
    if (imported > 0) active.push(`${imported} Imported`);
    if (simulated > 0) active.push(`${simulated} Simulated`);
    if (active.length === 0) return "Empty dataset";
    return active.join(" · ");
  })();

  const isOnlySimulated =
    health !== null &&
    health.origins.simulated > 0 &&
    health.origins.live === 0 &&
    health.origins.imported === 0;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-shell">
      <div className="flex h-[52px] items-center justify-between border-b border-line px-4">
        <Link href="/" className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-zinc-100">
          <BrandMark />
          <span>TrendRadar</span>
          <span className="rounded border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-wider text-zinc-400">
            v1
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="rounded p-1 text-zinc-400 hover:bg-surface hover:text-zinc-100 lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2.5 py-3">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const showBadge =
              item.href === "/alerts" &&
              health !== null &&
              health.unacknowledgedAlerts > 0;

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-surface-elevated text-zinc-100 ring-1 ring-inset ring-line-strong"
                      : "text-zinc-400 hover:bg-surface/80 hover:text-zinc-100"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 ${active ? "text-emerald-400" : "text-zinc-500"}`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>
                  {showBadge && (
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-emerald-300 ring-1 ring-inset ring-emerald-500/30">
                      {health.unacknowledgedAlerts}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-line p-3">
        <div className="space-y-2 rounded-md border border-line bg-surface p-2.5 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">AI Engine</span>
            <span className="font-mono text-[10px] text-zinc-300">
              {health?.ai.activeProvider === "gemini"
                ? "Gemini"
                : health?.ai.activeProvider === "openai"
                  ? "OpenAI"
                  : "Rule-Based"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Replay Step</span>
            <span className="font-mono text-[10px] tabular-nums text-zinc-300">
              {health ? `${health.replayState.currentStep} / ${health.replayState.maxSteps}` : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Indexed</span>
            <span className="font-mono text-[10px] tabular-nums text-zinc-300">
              {health ? `${health.totalPosts} posts · ${health.topicCount} topics` : "—"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas text-zinc-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-emerald-500 focus:px-3 focus:py-1.5 focus:text-xs focus:font-semibold focus:text-zinc-950"
      >
        Skip to main content
      </a>

      {/* Desktop fixed sidebar */}
      <aside className="print-hide hidden w-[232px] shrink-0 border-r border-line lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile slide-over navigation */}
      {mobileOpen && (
        <div className="print-hide fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Site navigation">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-[248px] border-r border-line">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main content shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="print-hide sticky top-0 z-30 flex h-[52px] items-center justify-between gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded border border-line bg-surface p-1.5 text-zinc-300 hover:bg-surface-hover lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="truncate text-xs font-medium text-zinc-400">
              {routeTitle(pathname)}
            </span>
            <span className="hidden text-zinc-700 sm:inline">/</span>
            <span
              className={`hidden items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] sm:inline-flex ${
                isOnlySimulated
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                  : "border-line-strong bg-surface text-zinc-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isOnlySimulated ? "bg-amber-400" : "bg-emerald-400"
                }`}
                aria-hidden="true"
              />
              {provenanceLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {replayDone ? (
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={replaying}
                className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-surface-hover disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>{replaying ? "Resetting..." : "Reset Demo"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleReplay}
                disabled={replaying}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
              >
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>
                  {replaying
                    ? "Replaying..."
                    : `Replay Demo +1d (${(health?.replayState.currentStep ?? 0) + 1}/${health?.replayState.maxSteps ?? 3})`}
                </span>
              </button>
            )}
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 outline-none lg:px-6"
        >
          {children}
        </main>
      </div>

      {/* Live region toast */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="print-hide pointer-events-none fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2"
      >
        {toast && (
          <div
            className={`pointer-events-auto rounded-md border bg-surface px-3.5 py-2.5 text-xs shadow-lg ${
              toast.tone === "success"
                ? "border-emerald-500/40"
                : toast.tone === "error"
                  ? "border-rose-500/40"
                  : "border-line-strong"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium text-zinc-100">{toast.title}</p>
                <p className="mt-0.5 leading-relaxed text-zinc-400">{toast.detail}</p>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 text-zinc-500 hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
