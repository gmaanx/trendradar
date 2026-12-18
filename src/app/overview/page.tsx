"use client";

import { TopicIcon } from "@/components/TopicIcon";
import "./overview.css";
import {
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  TrendingUp,
  Activity,
  Radio,
  MessagesSquare,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import { MomentumOverviewChart, PlatformShareList } from "@/components/Charts";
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
import { formatCompact, formatShortDate, formatSignedPct, formatTimeShortUtc } from "@/lib/format";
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

  const request = useRef<AbortController | null>(null);
  const fetchOverview = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/overview?range=${encodeURIComponent(range)}&origin=${encodeURIComponent(origin)}`,
        { cache: "no-store", signal: controller.signal },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load overview");
      if (!controller.signal.aborted) setData(json as OverviewResponse);
    } catch (err) {
      if (!controller.signal.aborted)
        setError(err instanceof Error ? err.message : "Failed to load overview");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [range, origin]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchOverview();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      request.current?.abort();
    };
  }, [fetchOverview]);

  useEffect(() => {
    const handler = () => void fetchOverview();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [fetchOverview]);

  const topMovers = (data?.leaderboard ?? []).slice(0, 8);
  const leader = topMovers[0];
  const emerging = topMovers.find(
    (t) => t.lifecycle === "Emerging" && t.id !== leader?.id && !t.breakdown.flags.lowSampleSize,
  );

  return (
    <div className="overview space-y-5" aria-busy={loading}>
      <div className="page-head">
        <div>
          <h1>Market overview</h1>
          <p>
            {data && (
              <>
                Data through {formatShortDate(data.asOf)}, {data.asOf.slice(0, 4)}{" "}
                {data.lastSync && <> · Last sync {formatTimeShortUtc(data.lastSync.finishedAt)} UTC</>}
              </>
            )}
          </p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <div className="w-[138px]">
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
              { value: "all", label: "39d" },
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
          {origin !== "all" && (
            <p className="text-xs text-ink-secondary">
              Mention counts and charts use the selected origin. Scores use each matching topic’s full
              history. Briefs and alerts cover the workspace.
            </p>
          )}
          <dl className="summary-strip panel">
            <div>
              <dt>
                <MessagesSquare /> Indexed mentions
              </dt>
              <dd>
                {formatCompact(data.kpis.totalMentions)} <span>{data.kpis.mentionsInRange} in range</span>
              </dd>
            </div>
            <div>
              <dt>
                <TrendingUp /> Rising topics{" "}
                <InfoHint text="Accelerating and emerging topics, excluding small emerging samples." />
              </dt>
              <dd>
                {data.kpis.acceleratingCount + data.kpis.emergingCount}{" "}
                <span>
                  {data.kpis.acceleratingCount} accelerating · {data.kpis.emergingCount} emerging
                </span>
              </dd>
            </div>
            <div>
              <dt>
                <Activity /> Engagement shift{" "}
                <InfoHint
                  label="Mean engagement shift definition"
                  text="Mean change in daily engagement relative to each topic’s baseline, after capping outliers and excluding small samples."
                />
              </dt>
              <dd className={data.kpis.avgEngagementGrowth > 0 ? "text-signal" : ""}>
                {data.leaderboard.some((t) => !t.breakdown.flags.lowSampleSize)
                  ? formatSignedPct(data.kpis.avgEngagementGrowth)
                  : "—"}{" "}
                <span>vs baseline</span>
              </dd>
            </div>
            <div>
              <dt>
                <Radio /> Sources ready
              </dt>
              <dd>
                {data.kpis.activeSources}
                <small> / {data.kpis.totalSupportedSources}</small>{" "}
                <Link href="/monitoring">
                  {data.kpis.liveConfiguredSources} live API{data.kpis.liveConfiguredSources === 1 ? "" : "s"}{" "}
                  <ArrowUpRight size={13} />
                </Link>
              </dd>
            </div>
          </dl>

          <div className="overview-chart">
            <section className="panel p-4 sm:p-5">
              <MomentumOverviewChart
                timeline={data.timeline}
                topics={data.leaderboard}
                range={range}
                origin={origin}
              />
            </section>
            <aside className="panel executive">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="panel-title flex items-center gap-2">
                  <Sparkles size={17} className="text-signal" /> Executive brief
                </h2>
                <ProviderIndicator provider={data.executiveInsight.provider} />
              </div>
              {data.executiveInsight.provider === "rule-based" && leader && origin === "all" ? (
                <div className="brief-body">
                  <h3>
                    <Link href={"/trends/" + leader.id}>{leader.name}</Link> leads with a score of{" "}
                    {leader.trendScore.toFixed(1)}
                  </h3>
                  <p>
                    Daily mentions changed by <strong>{formatSignedPct(leader.growthVelocity)}</strong>{" "}
                    against baseline, with {leader.recentMentions} posts in{" "}
                    {leader.breakdown.windowSummary.recentDays} days and {Math.round(leader.confidence)}%
                    confidence.
                  </p>
                  {emerging && (
                    <p>
                      Watch <Link href={"/trends/" + emerging.id}>{emerging.name}</Link> at{" "}
                      {emerging.trendScore.toFixed(1)}. It’s emerging across {emerging.platformCount}{" "}
                      {emerging.platformCount === 1 ? "platform" : "platforms"}.
                    </p>
                  )}
                </div>
              ) : (
                <div className="brief-body">
                  <h3>{data.executiveInsight.payload.headline}</h3>
                  <p className="line-clamp-4">{data.executiveInsight.payload.momentumExplanation}</p>
                </div>
              )}
              <Link
                href="/ai-intelligence"
                className="inline-flex items-center gap-2 text-[13px] font-medium text-signal hover:underline"
              >
                Read full brief <ArrowRight size={15} />
              </Link>
            </aside>
          </div>

          <section className="panel rankings">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <h2 className="panel-title">Top trends</h2>
              <Link
                href="/trends"
                className="inline-flex items-center gap-2 text-[13px] text-signal hover:underline"
              >
                View all trends <ArrowRight size={15} />
              </Link>
            </div>
            {topMovers.length === 0 ? (
              <EmptyState
                title="No topics match this origin filter"
                description="Switch back to All origins, import a CSV export, or add live YouTube and Reddit API credentials."
              />
            ) : (
              <div tabIndex={0} role="region" aria-label="Ranked emerging topics" className="table-scroll">
                <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                  <caption className="sr-only">
                    Ranked list of tracked topics with lifecycle stage, trend score, growth velocity,
                    confidence, platform coverage, volume, origin, and sparkline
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
                        28 days
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {topMovers.map((topic, index) => (
                      <tr key={topic.id} className="group transition-colors hover:bg-surface">
                        <td className="py-3 pr-2 font-mono text-xs tabular-nums text-ink-muted">
                          {index + 1}
                        </td>
                        <th scope="row" className="py-3 pr-4 font-normal">
                          <Link href={`/trends/${topic.id}`} className="flex items-center gap-3">
                            <TopicIcon category={topic.category} />
                            <span>
                              <span className="block text-[13px] font-medium text-ink group-hover:text-signal">
                                {topic.name}
                              </span>
                              <span className="text-xs text-ink-muted">{topic.category}</span>
                              <QualityNotes flags={topic.breakdown.flags} />
                            </span>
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
                              width={96}
                              height={27}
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

          <div className="grid items-start gap-6 md:grid-cols-2">
            <section className="panel p-5">
              <h2 className="panel-title mb-4">
                Platform coverage{" "}
                <span className="text-xs text-ink-muted">· {data.timeline.length} days</span>
              </h2>
              <PlatformShareList platforms={data.platforms} showEngagement />
            </section>
            <section className="panel p-5">
              <h2 className="panel-title mb-4">Sample quality</h2>
              <p className="text-sm text-ink-secondary">
                {data.kpis.lowSampleCount} of {data.leaderboard.length} topics have a small sample. Confidence
                adjusts the score to reduce the influence of short bursts. Open a topic to review its six
                factors and underlying posts.
              </p>
            </section>
          </div>
          <div className="grid grid-cols-1 gap-8 border-t border-line pt-6 xl:grid-cols-12">
            <section className="xl:col-span-7">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-sm font-medium text-ink">Recent alerts</h2>
                  <span className="font-mono text-xs tabular-nums text-ink-muted">
                    {data.unacknowledgedAlerts} open
                  </span>
                </div>
                <Link href="/alerts" className="text-xs font-medium text-ink-secondary hover:text-ink">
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
                <Link href="/reports" className="text-xs font-medium text-ink-secondary hover:text-ink">
                  Open report
                </Link>
              </div>
              <ul className="divide-y divide-line-subtle">
                {data.executiveInsight.payload.opportunities.slice(0, 3).map((item, i) => (
                  <li key={i} className="py-2.5 text-xs leading-relaxed text-ink-secondary">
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
