"use client";

import {
  ArrowUpRight,
  Bell,
  Database,
  Flame,
  MessageSquareText,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import {
  LifecycleBadge,
  OriginBadge,
  OriginMixPills,
  QualityFlagPills,
  ScoreBar,
  SeverityBadge,
} from "@/components/Badges";
import {
  MentionTimelineChart,
  PlatformDistributionList,
} from "@/components/Charts";
import { InsightPanel } from "@/components/InsightPanel";
import { Sparkline } from "@/components/Sparkline";
import { EmptyState, ErrorBanner, LoadingPanel } from "@/components/States";
import {
  formatCompact,
  formatDateTimeUtc,
  formatShortDate,
  formatSignedPct,
  platformLabel,
} from "@/lib/format";
import type {
  AIInsightRecord,
  AlertEvent,
  CollectionRun,
  DailyPoint,
  OriginCounts,
  PlatformBreakdownItem,
  ReplayState,
  TopicSummary,
} from "@/lib/types";

interface OverviewResponse {
  range: string;
  originFilter: string;
  asOf: string;
  kpis: {
    totalMentions: number;
    mentionsInRange: number;
    emergingCount: number;
    acceleratingCount: number;
    lowSampleCount: number;
    avgEngagementGrowth: number;
    activeSources: number;
    liveConfiguredSources: number;
    totalSupportedSources: number;
  };
  origins: OriginCounts;
  timeline: DailyPoint[];
  platforms: PlatformBreakdownItem[];
  leaderboard: TopicSummary[];
  recentAlerts: AlertEvent[];
  unacknowledgedAlerts: number;
  executiveInsight: AIInsightRecord;
  lastSync: CollectionRun | null;
  replayState: ReplayState;
}

export default function OverviewPage() {
  const [range, setRange] = useState("30d");
  const [origin, setOrigin] = useState("all");
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);

  useEffect(() => {
    document.title = "Overview | TrendRadar";
  }, []);

  const fetchOverview = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(
        `/api/overview?range=${encodeURIComponent(range)}&origin=${encodeURIComponent(origin)}`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load overview");
      setData(json as OverviewResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview");
    } finally {
      setLoading(false);
    }
  }, [range, origin]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchOverview();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchOverview]);

  useEffect(() => {
    const handler = () => {
      void fetchOverview();
    };
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [fetchOverview]);

  const handleRegenerateExecutive = async () => {
    setRegenerating(true);
    try {
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "executive", forceRefresh: true }),
      });
      if (res.ok) {
        await fetchOverview();
      }
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            Emerging Trend Overview
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Momentum-weighted intelligence ranked before mainstream saturation
            {data?.lastSync && (
              <>
                {" · "}Last sync{" "}
                <span className="font-mono text-zinc-400">
                  {formatDateTimeUtc(data.lastSync.finishedAt)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5">
            <label htmlFor="overview-origin" className="text-[11px] text-zinc-500">
              Origin
            </label>
            <select
              id="overview-origin"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="all">All origins</option>
              <option value="live">Live API only</option>
              <option value="imported">Imported CSV</option>
              <option value="simulated">Simulated demo</option>
            </select>
          </div>

          <div
            className="inline-flex rounded-md border border-line-strong bg-surface p-0.5 text-xs"
            role="group"
            aria-label="Time range"
          >
            {(
              [
                ["7d", "7D"],
                ["14d", "14D"],
                ["30d", "30D"],
                ["all", "All"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                aria-pressed={range === key}
                className={`rounded px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                  range === key
                    ? "bg-surface-elevated text-zinc-100"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchOverview} />}

      {loading && !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <LoadingPanel key={n} rows={2} />
            ))}
          </div>
          <LoadingPanel rows={5} />
        </div>
      ) : data ? (
        <>
          {/* KPI strip */}
          <section
            aria-label="Key metrics"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            <div className="rounded-md border border-line bg-surface p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Mentions</span>
                <MessageSquareText className="h-4 w-4 text-zinc-600" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-100">
                {data.kpis.totalMentions.toLocaleString("en-US")}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                <span className="font-mono text-zinc-300">
                  {data.kpis.mentionsInRange}
                </span>{" "}
                in selected {range.toUpperCase()} window
              </p>
            </div>

            <div className="rounded-md border border-line bg-surface p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Emerging & Accelerating</span>
                <Flame className="h-4 w-4 text-emerald-500/80" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-100">
                {data.kpis.emergingCount + data.kpis.acceleratingCount}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                <span className="text-emerald-400">
                  {data.kpis.acceleratingCount} accelerating
                </span>
                {" · "}
                <span className="text-sky-400">{data.kpis.emergingCount} emerging</span>
                {data.kpis.lowSampleCount > 0 && (
                  <> · {data.kpis.lowSampleCount} low-sample</>
                )}
              </p>
            </div>

            <div className="rounded-md border border-line bg-surface p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Avg Engagement Growth</span>
                <TrendingUp className="h-4 w-4 text-zinc-600" aria-hidden="true" />
              </div>
              <p
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  data.kpis.avgEngagementGrowth >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                {formatSignedPct(data.kpis.avgEngagementGrowth)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Winsorized velocity across credible clusters
              </p>
            </div>

            <div className="rounded-md border border-line bg-surface p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Active Data Sources</span>
                <Database className="h-4 w-4 text-zinc-600" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-100">
                {data.kpis.activeSources}
                <span className="text-sm font-normal text-zinc-500">
                  {" "}
                  / {data.kpis.totalSupportedSources}
                </span>
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {data.kpis.liveConfiguredSources} live API · CSV &amp; demo replay ready
              </p>
            </div>
          </section>

          {/* Charts row */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <section className="rounded-md border border-line bg-surface p-4 xl:col-span-8">
              <MentionTimelineChart data={data.timeline} />
            </section>

            <section className="rounded-md border border-line bg-surface p-4 xl:col-span-4">
              <div className="mb-3">
                <h2 className="text-sm font-medium text-zinc-100">
                  Platform Distribution
                </h2>
                <p className="text-xs text-zinc-500">
                  Share of mentions and weighted engagement
                </p>
              </div>
              <PlatformDistributionList platforms={data.platforms} />
            </section>
          </div>

          {/* Leaderboard + Recent Alerts */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <section className="rounded-md border border-line bg-surface xl:col-span-8">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <div>
                  <h2 className="text-sm font-medium text-zinc-100">
                    Trending Topics Leaderboard
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Ordered by confidence-damped momentum score (0–100)
                  </p>
                </div>
                <Link
                  href="/trends"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:underline"
                >
                  Explore all
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {data.leaderboard.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    title="No topics match this origin filter"
                    description="Switch back to All origins, import a CSV file, or configure live YouTube/Reddit API credentials in Settings."
                  />
                </div>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Trending topics leaderboard table"
                  className="table-scroll"
                >
                  <table className="w-full min-w-[650px] border-collapse text-left text-xs">
                    <caption className="sr-only">
                      Ranked list of detected topics with lifecycle stage, trend score, growth velocity, confidence, and sparkline
                    </caption>
                    <thead>
                      <tr className="border-b border-line bg-shell/60 text-[11px] font-medium text-zinc-400">
                        <th scope="col" className="w-9 px-3 py-2">
                          #
                        </th>
                        <th scope="col" className="min-w-[210px] px-2.5 py-2">
                          Topic
                        </th>
                        <th scope="col" className="px-2.5 py-2">
                          Lifecycle
                        </th>
                        <th scope="col" className="px-2.5 py-2">
                          Score
                        </th>
                        <th scope="col" className="px-2.5 py-2 text-right">
                          Velocity
                        </th>
                        <th scope="col" className="px-2 py-2 text-right">
                          Conf.
                        </th>
                        <th scope="col" className="whitespace-nowrap px-2.5 py-2 text-right">
                          Rec / Tot
                        </th>
                        <th scope="col" className="px-3 py-2 text-right">
                          Trend
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.leaderboard.map((topic, index) => (
                        <tr
                          key={topic.id}
                          className="transition-colors hover:bg-surface-hover/80"
                        >
                          <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-zinc-500">
                            {String(index + 1).padStart(2, "0")}
                          </td>
                          <th scope="row" className="px-2.5 py-2 font-normal">
                            <Link
                              href={`/trends/${topic.id}`}
                              className="group block space-y-0.5"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-medium text-zinc-100 group-hover:text-emerald-300">
                                  {topic.name}
                                </span>
                                <OriginMixPills origins={topic.origins} />
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                                <span>{topic.category}</span>
                                <span>·</span>
                                <span
                                  title={topic.platforms
                                    .map((p) => platformLabel(p.platform))
                                    .join(", ")}
                                >
                                  {topic.platformCount} source{topic.platformCount === 1 ? "" : "s"}
                                </span>
                                <QualityFlagPills flags={topic.breakdown.flags} />
                              </div>
                            </Link>
                          </th>
                          <td className="whitespace-nowrap px-2.5 py-2">
                            <LifecycleBadge stage={topic.lifecycle} />
                          </td>
                          <td className="px-2.5 py-2">
                            <ScoreBar score={topic.trendScore} compact />
                          </td>
                          <td
                            className={`whitespace-nowrap px-2.5 py-2 text-right font-mono tabular-nums ${
                              topic.growthVelocity > 15
                                ? "text-emerald-400"
                                : topic.growthVelocity < -10
                                  ? "text-rose-400"
                                  : "text-zinc-300"
                            }`}
                          >
                            {formatSignedPct(topic.growthVelocity)}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums text-zinc-300">
                            {Math.round(topic.confidence)}%
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono tabular-nums text-zinc-400">
                            <span className="text-zinc-200">{topic.recentMentions}</span>/
                            {formatCompact(topic.mentionCount)}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex justify-end">
                              <Sparkline
                                values={topic.timeseries.slice(-24).map((p) => p.mentions)}
                                stage={topic.lifecycle}
                                width={76}
                                height={22}
                                label={`${topic.name} 24-day mention trajectory`}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="flex flex-col rounded-md border border-line bg-surface xl:col-span-4">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                  <h2 className="text-sm font-medium text-zinc-100">Recent Alerts</h2>
                  {data.unacknowledgedAlerts > 0 && (
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                      {data.unacknowledgedAlerts} open
                    </span>
                  )}
                </div>
                <Link
                  href="/alerts"
                  className="text-xs font-medium text-emerald-400 hover:underline"
                >
                  Configure
                </Link>
              </div>

              {data.recentAlerts.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    title="No alerts triggered"
                    description="Run Demo Replay or adjust threshold rules on the Alerts page."
                  />
                </div>
              ) : (
                <ul className="divide-y divide-line flex-1">
                  {data.recentAlerts.map((alert) => (
                    <li
                      key={alert.id}
                      className={`px-4 py-3 transition-colors hover:bg-surface-hover/60 ${
                        alert.acknowledged ? "opacity-60" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <SeverityBadge severity={alert.severity} />
                        <span className="font-mono text-[10px] text-zinc-500">
                          {formatShortDate(alert.triggeredAt)}
                        </span>
                      </div>
                      <Link
                        href={`/trends/${alert.topicId}`}
                        className="mt-1.5 block text-xs font-medium text-zinc-100 hover:text-emerald-300"
                      >
                        {alert.ruleName}
                      </Link>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
                        {alert.message}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-zinc-500">
                        {alert.originSummary.includes("simulated") && (
                          <OriginBadge origin="simulated" compact />
                        )}
                        {alert.originSummary.includes("imported") && (
                          <OriginBadge origin="imported" compact />
                        )}
                        {alert.originSummary.includes("live") && (
                          <OriginBadge origin="live" compact />
                        )}
                        <span>{alert.originSummary}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Executive AI Summary */}
          <section className="rounded-md border border-line bg-surface p-4">
            <InsightPanel
              insight={data.executiveInsight}
              title="AI Executive Summary"
              regenerating={regenerating}
              onRegenerate={handleRegenerateExecutive}
            />
          </section>
        </>
      ) : null}
    </div>
  );
}
