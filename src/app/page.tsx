"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import {
  MomentumOverviewChart,
  PlatformShareList,
} from "@/components/Charts";
import {
  InfoHint,
  LifecycleIndicator,
  MetricDelta,
  OriginCompactTag,
  PlatformCoverage,
  ProviderIndicator,
  QualityNotes,
  ScoreMeter,
  SeverityIndicator,
} from "@/components/Indicators";
import { Sparkline } from "@/components/Sparkline";
import { EmptyState, ErrorBanner, LoadingRows } from "@/components/States";
import {
  formatCompact,
  formatShortDate,
  formatSignedPct,
  formatTimeShortUtc,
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

  useEffect(() => {
    document.title = "Overview · TrendRadar";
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
    const handler = () => void fetchOverview();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [fetchOverview]);

  const topMovers = (data?.leaderboard ?? []).slice(0, 8);
  const rangeLabel = range === "all" ? "full span" : `${range} window`;

  return (
    <div className="space-y-6">
      {/* Compact page header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium tracking-[-0.02em] text-ink">
            Emerging trend overview
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            Topics ranked by momentum before mainstream saturation
            {data?.asOf && (
              <>
                {" · "}data through{" "}
                <span className="font-mono text-ink-secondary">
                  {formatShortDate(data.asOf)}
                </span>
              </>
            )}
            {data?.lastSync && (
              <>
                {" · "}synced{" "}
                <span className="font-mono text-ink-secondary">
                  {formatTimeShortUtc(data.lastSync.finishedAt)} UTC
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-[144px]">
            <Select
              label="Filter by origin"
              hideLabel
              value={origin}
              onValueChange={setOrigin}
              options={[
                { value: "all", label: "All origins" },
                { value: "live", label: "Live API" },
                { value: "imported", label: "Imported CSV" },
                { value: "simulated", label: "Simulated" },
              ]}
            />
          </div>
          <SegmentedControl
            label="Observation range"
            value={range}
            onValueChange={setRange}
            options={[
              { value: "7d", label: "7d" },
              { value: "14d", label: "14d" },
              { value: "30d", label: "30d" },
              { value: "all", label: "All" },
            ]}
          />
        </div>
      </div>

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => {
            setLoading(true);
            void fetchOverview();
          }}
        />
      )}

      {loading && !data ? (
        <LoadingRows rows={8} label="Loading overview analytics" />
      ) : data ? (
        <>
          {/* Single hairline-ruled metric strip (no repetitive identical cards) */}
          <dl className="grid grid-cols-2 border-y border-line lg:grid-cols-4">
            <div className="border-b border-r border-line py-3.5 pr-6 lg:border-b-0">
              <dt className="text-xs text-ink-muted">Indexed mentions</dt>
              <dd className="mt-1 flex items-baseline gap-2.5">
                <span className="font-mono text-2xl font-medium tracking-[-0.02em] tabular-nums text-ink">
                  {data.kpis.totalMentions.toLocaleString("en-US")}
                </span>
                <span className="font-mono text-xs tabular-nums text-ink-muted">
                  {data.kpis.mentionsInRange} in {rangeLabel}
                </span>
              </dd>
            </div>

            <div className="border-b border-line py-3.5 pl-6 pr-6 lg:border-b-0 lg:border-r">
              <dt className="text-xs text-ink-muted">Active upward signals</dt>
              <dd className="mt-1 flex flex-wrap items-baseline gap-2">
                <span className="font-mono text-2xl font-medium tracking-[-0.02em] tabular-nums text-ink">
                  {data.kpis.acceleratingCount + data.kpis.emergingCount}
                </span>
                <span className="text-xs text-ink-secondary">
                  {data.kpis.acceleratingCount} accelerating, {data.kpis.emergingCount} emerging
                </span>
              </dd>
            </div>

            <div className="border-r border-line py-3.5 pr-6 lg:pl-6">
              <dt className="flex items-center gap-1 text-xs text-ink-muted">
                <span>Mean engagement shift</span>
                <InfoHint
                  label="Mean engagement shift definition"
                  text="Average winsorized daily engagement velocity across clusters with sufficient sample size, relative to each cluster's smoothed baseline."
                />
              </dt>
              <dd className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-medium tracking-[-0.02em] tabular-nums text-ink">
                  {formatSignedPct(data.kpis.avgEngagementGrowth)}
                </span>
                <span className="text-xs text-ink-muted">vs baseline</span>
              </dd>
            </div>

            <div className="py-3.5 pl-6">
              <dt className="text-xs text-ink-muted">Source adapters</dt>
              <dd className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-medium tracking-[-0.02em] tabular-nums text-ink">
                  {data.kpis.activeSources}
                  <span className="text-base font-normal text-ink-muted">
                    /{data.kpis.totalSupportedSources}
                  </span>
                </span>
                <span className="text-xs text-ink-muted">
                  {data.kpis.liveConfiguredSources} live API ready
                </span>
              </dd>
            </div>
          </dl>

          {/* Primary asymmetric split: momentum chart + concise executive readout & platform mix */}
          <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
            <section className="min-w-0 xl:col-span-8 xl:border-r xl:border-line xl:pr-8">
              <MomentumOverviewChart
                timeline={data.timeline}
                topics={data.leaderboard}
                range={range}
              />
            </section>

            <aside className="flex min-w-0 flex-col justify-between gap-6 xl:col-span-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-medium text-ink">Executive summary</h2>
                  <ProviderIndicator provider={data.executiveInsight.provider} />
                </div>
                <p className="text-[13px] font-medium leading-snug text-ink">
                  {data.executiveInsight.payload.headline}
                </p>
                <p className="line-clamp-3 text-xs leading-relaxed text-ink-secondary">
                  {data.executiveInsight.payload.momentumExplanation}
                </p>
                <Link
                  href="/ai-intelligence"
                  className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium text-signal hover:underline"
                >
                  Open full brief
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                </Link>
              </div>

              <div className="border-t border-line pt-4">
                <div className="mb-2.5 flex items-baseline justify-between">
                  <h2 className="text-xs font-medium text-ink-muted">
                    Platform coverage ({rangeLabel})
                  </h2>
                </div>
                <PlatformShareList platforms={data.platforms} showEngagement />
              </div>
            </aside>
          </div>

          {/* Centerpiece full-width ranked trends table */}
          <section className="border-t border-line pt-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h2 className="text-sm font-medium text-ink">Ranked emerging topics</h2>
                <span className="text-xs text-ink-muted">
                  Ordered by confidence-damped momentum score
                  {data.kpis.lowSampleCount > 0 &&
                    ` · ${data.kpis.lowSampleCount} low-sample cluster damped`}
                </span>
              </div>
              <Link
                href="/trends"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink"
              >
                Compare &amp; filter all
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
              </Link>
            </div>

            {topMovers.length === 0 ? (
              <EmptyState
                title="No topics match this origin filter"
                description="Switch back to All origins, import a CSV export, or add live YouTube and Reddit API credentials."
              />
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-label="Ranked emerging topics"
                className="table-scroll"
              >
                <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                  <caption className="sr-only">
                    Ranked list of tracked topics with lifecycle stage, trend score, growth velocity, confidence, platform coverage, volume, origin, and sparkline
                  </caption>
                  <thead>
                    <tr className="border-b border-line text-xs font-medium text-ink-muted">
                      <th scope="col" className="w-9 py-2.5 pr-2 font-medium">
                        #
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-medium">
                        Topic
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-medium">
                        Stage
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-medium">
                        <span className="inline-flex items-center gap-1">
                          Score
                          <InfoHint
                            label="Trend score formula"
                            text="Weighted 6-factor score (0–100) multiplied by Bayesian confidence damping and any spike-decay penalty."
                          />
                        </span>
                      </th>
                      <th scope="col" className="py-2.5 pr-4 text-right font-medium">
                        Velocity
                      </th>
                      <th scope="col" className="py-2.5 pr-4 text-right font-medium">
                        Confidence
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-medium">
                        Sources
                      </th>
                      <th scope="col" className="whitespace-nowrap py-2.5 pr-4 text-right font-medium">
                        Recent / total
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-medium">
                        Origin
                      </th>
                      <th scope="col" className="py-2.5 text-right font-medium">
                        Trajectory
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {topMovers.map((topic, index) => (
                      <tr
                        key={topic.id}
                        className="group transition-colors hover:bg-surface"
                      >
                        <td className="py-3 pr-2 font-mono text-xs tabular-nums text-ink-muted">
                          {index + 1}
                        </td>
                        <th scope="row" className="py-3 pr-4 font-normal">
                          <Link
                            href={`/trends/${topic.id}`}
                            className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5"
                          >
                            <span className="font-medium text-ink group-hover:text-signal">
                              {topic.name}
                            </span>
                            <span className="text-xs text-ink-muted">
                              {topic.category}
                            </span>
                            <QualityNotes flags={topic.breakdown.flags} />
                          </Link>
                        </th>
                        <td className="py-3 pr-4">
                          <LifecycleIndicator stage={topic.lifecycle} />
                        </td>
                        <td className="py-3 pr-4">
                          <ScoreMeter score={topic.trendScore} stage={topic.lifecycle} />
                        </td>
                        <td className="py-3 pr-4 text-right">
                          <MetricDelta value={topic.growthVelocity} unit="pct" />
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                          {Math.round(topic.confidence)}%
                        </td>
                        <td className="py-3 pr-4">
                          <PlatformCoverage platforms={topic.platforms} />
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-right font-mono tabular-nums text-ink-muted">
                          <span className="text-ink-secondary">{topic.recentMentions}</span>
                          {" / "}
                          {formatCompact(topic.mentionCount)}
                        </td>
                        <td className="py-3 pr-4">
                          <OriginCompactTag origins={topic.origins} />
                        </td>
                        <td className="py-3">
                          <div className="flex justify-end">
                            <Sparkline
                              values={topic.timeseries.slice(-28).map((p) => p.mentions)}
                              stage={topic.lifecycle}
                              width={80}
                              height={22}
                              label={`${topic.name} 28-day trajectory`}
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

          {/* Supporting operational split: recent alerts + recommended investigations */}
          <div className="grid grid-cols-1 gap-8 border-t border-line pt-6 xl:grid-cols-12">
            <section className="xl:col-span-7">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-sm font-medium text-ink">Recent alerts</h2>
                  <span className="font-mono text-xs tabular-nums text-ink-muted">
                    {data.unacknowledgedAlerts} open
                  </span>
                </div>
                <Link
                  href="/alerts"
                  className="text-xs font-medium text-ink-secondary hover:text-ink"
                >
                  Manage rules
                </Link>
              </div>

              {data.recentAlerts.length === 0 ? (
                <p className="py-6 text-xs text-ink-muted">
                  No alerts triggered. Use Replay in the top bar or lower a threshold in Alerts.
                </p>
              ) : (
                <ul className="divide-y divide-line-subtle">
                  {data.recentAlerts.slice(0, 4).map((alert) => (
                    <li
                      key={alert.id}
                      className={`flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-xs ${
                        alert.acknowledged ? "opacity-55" : ""
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-baseline gap-3">
                        <SeverityIndicator severity={alert.severity} />
                        <div className="min-w-0">
                          <Link
                            href={`/trends/${alert.topicId}`}
                            className="font-medium text-ink hover:text-signal"
                          >
                            {alert.ruleName}
                          </Link>
                          <p className="mt-0.5 text-ink-secondary">{alert.message}</p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
                        {formatShortDate(alert.triggeredAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="xl:col-span-5 xl:border-l xl:border-line xl:pl-8">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-medium text-ink">Recommended next checks</h2>
                <Link
                  href="/reports"
                  className="text-xs font-medium text-ink-secondary hover:text-ink"
                >
                  Open report
                </Link>
              </div>
              <ul className="divide-y divide-line-subtle">
                {data.executiveInsight.payload.opportunities.slice(0, 3).map((item, i) => (
                  <li
                    key={i}
                    className="py-2.5 text-xs leading-relaxed text-ink-secondary"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
