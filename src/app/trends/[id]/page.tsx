"use client";

import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import {
  PlatformShareList,
  TrendHistoryChart,
} from "@/components/Charts";
import {
  InfoHint,
  LifecycleIndicator,
  MetricDelta,
  OriginIndicator,
  OriginSummaryText,
  QualityNotes,
} from "@/components/Indicators";
import { InsightPanel } from "@/components/InsightPanel";
import { ErrorBanner, LoadingRows } from "@/components/States";
import {
  formatCompact,
  formatScore,
  formatShortDate,
  formatTimeShortUtc,
  platformLabel,
} from "@/lib/format";
import type { AIInsightRecord, NormalizedPost, TopicSummary } from "@/lib/types";

interface TrendDetailResponse {
  topic: TopicSummary;
  rank: number;
  totalTopics: number;
  posts: NormalizedPost[];
  insight: AIInsightRecord;
}

export default function TrendDetailsPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const [data, setData] = useState<TrendDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const res = await fetch(`/api/trends/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Trend not found");
      setData(json as TrendDetailResponse);
      document.title = `${(json as TrendDetailResponse).topic.name} · TrendRadar`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load trend");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDetail();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDetail]);

  useEffect(() => {
    const handler = () => void loadDetail();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [loadDetail]);

  const handleRegenerate = async () => {
    if (!data) return;
    setRegenerating(true);
    try {
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "topic",
          topicId: data.topic.id,
          forceRefresh: true,
        }),
      });
      if (res.ok) await loadDetail();
    } finally {
      setRegenerating(false);
    }
  };

  if (loading && !data) {
    return <LoadingRows rows={8} label="Loading trend dossier" />;
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link
          href="/trends"
          className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
          Back to trend discovery
        </Link>
        <ErrorBanner message={error || "Trend not found"} onRetry={loadDetail} />
      </div>
    );
  }

  const { topic, rank, totalTopics, posts, insight } = data;
  const { breakdown } = topic;
  const ws = breakdown.windowSummary;

  return (
    <div className="space-y-6">
      <Link
        href="/trends"
        className="inline-flex items-center gap-1.5 text-xs text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
        Trend discovery
      </Link>

      {/* Editorial dossier header */}
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-ink-muted">
            <span className="font-mono tabular-nums text-ink-secondary">
              Rank {rank} of {totalTopics}
            </span>
            <LifecycleIndicator stage={topic.lifecycle} bordered />
            <span>{topic.category}</span>
            <span>·</span>
            <OriginSummaryText origins={topic.origins} />
          </div>
          <h1 className="text-2xl font-medium tracking-[-0.025em] text-ink">
            {topic.name}
          </h1>
          <QualityNotes flags={breakdown.flags} />
        </div>

        <div className="flex items-end gap-8">
          <div className="text-left sm:text-right">
            <p className="text-xs text-ink-muted">Confidence</p>
            <p className="font-mono text-2xl font-medium tabular-nums text-ink">
              {topic.confidence.toFixed(1)}%
            </p>
          </div>
          <div className="h-10 w-px bg-line" aria-hidden="true" />
          <div className="text-left sm:text-right">
            <p className="text-xs text-ink-muted">Trend score</p>
            <p className="font-mono text-3xl font-medium tracking-[-0.025em] tabular-nums text-ink">
              {formatScore(topic.trendScore)}
              <span className="ml-0.5 text-sm font-normal text-ink-muted">/100</span>
            </p>
          </div>
        </div>
      </div>

      {/* Hairline-ruled metric ribbon */}
      <dl className="grid grid-cols-2 border-y border-line lg:grid-cols-4">
        <div className="border-b border-r border-line py-3.5 pr-6 lg:border-b-0">
          <dt className="text-xs text-ink-muted">Recent / baseline mentions</dt>
          <dd className="mt-1 font-mono text-xl font-medium tabular-nums text-ink">
            {topic.recentMentions}{" "}
            <span className="text-sm font-normal text-ink-muted">
              / {topic.baselineMentions} ({topic.mentionCount} total)
            </span>
          </dd>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-muted">
            {ws.recentDailyRate}/day vs {ws.baselineDailyRate}/day raw
          </p>
        </div>

        <div className="border-b border-line py-3.5 pl-6 pr-6 lg:border-b-0 lg:border-r">
          <dt className="flex items-center gap-1 text-xs text-ink-muted">
            Growth velocity
            <InfoHint
              label="Growth velocity definition"
              text="Percentage change in daily mention rate during the recent window versus the Laplace-smoothed historical baseline (α = 3.0)."
            />
          </dt>
          <dd className="mt-1">
            <MetricDelta value={topic.growthVelocity} unit="pct" size="lg" />
          </dd>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-muted">
            vs {ws.smoothedBaselineDailyRate}/day smoothed
          </p>
        </div>

        <div className="border-r border-line py-3.5 pr-6 lg:pl-6">
          <dt className="text-xs text-ink-muted">Growth acceleration</dt>
          <dd className="mt-1">
            <MetricDelta value={topic.growthAcceleration} unit="pts" size="lg" />
          </dd>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-muted">
            {ws.currSubDailyRate}/day latest vs {ws.prevSubDailyRate}/day prior
          </p>
        </div>

        <div className="py-3.5 pl-6">
          <dt className="text-xs text-ink-muted">Engagement shift</dt>
          <dd className="mt-1">
            <MetricDelta value={topic.engagementVelocity} unit="pct" size="lg" />
          </dd>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-muted">
            mean {formatCompact(ws.recentMeanEngagement)} vs{" "}
            {formatCompact(ws.baselineMeanEngagement)}
          </p>
        </div>
      </dl>

      {/* Asymmetric analytical canvas */}
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        <div className="space-y-8 xl:col-span-8 xl:border-r xl:border-line xl:pr-8">
          <section>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-medium text-ink">
                Historical mentions and engagement
              </h2>
              <span className="font-mono text-xs text-ink-muted">
                As of {ws.asOf.slice(0, 10)} UTC
              </span>
            </div>
            <TrendHistoryChart
              timeseries={topic.timeseries}
              recentDays={ws.recentDays}
            />
          </section>

          {/* Balance-sheet score decomposition (no nested cards) */}
          <section className="border-t border-line pt-6">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-sm font-medium text-ink">
                  Score decomposition
                </h2>
                <p className="text-xs text-ink-muted">
                  Each factor is normalized to 0–100, weighted, then scaled by confidence damping
                  {breakdown.spikeDecayMultiplier < 1 ? " and the spike-decay guard" : ""}
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-ink-secondary">
                {breakdown.rawWeightedScore.toFixed(1)} × {breakdown.confidenceDamping.toFixed(2)}
                {breakdown.spikeDecayMultiplier < 1
                  ? ` × ${breakdown.spikeDecayMultiplier.toFixed(2)}`
                  : ""}
                {" = "}
                <strong className="font-medium text-ink">
                  {breakdown.finalScore.toFixed(1)}
                </strong>
              </span>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Explainable score decomposition"
              className="table-scroll"
            >
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <caption className="sr-only">
                  Factor-by-factor contribution to the final trend score
                </caption>
                <thead>
                  <tr className="border-b border-line text-ink-muted">
                    <th scope="col" className="py-2 pr-4 font-medium">Factor</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Weight</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Raw</th>
                    <th scope="col" className="w-36 py-2 pr-4 font-medium">Normalized</th>
                    <th scope="col" className="py-2 text-right font-medium">Contribution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {breakdown.factors.map((f) => (
                    <tr key={f.key}>
                      <th scope="row" className="py-3 pr-4 font-normal">
                        <p className="font-medium text-ink">{f.label}</p>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          {f.explanation}
                        </p>
                      </th>
                      <td className="whitespace-nowrap py-3 pr-4 text-right font-mono tabular-nums text-ink-muted">
                        {Math.round(f.weight * 100)}%
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                        {f.rawDisplay}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-raised">
                            <div
                              className="h-full rounded-full bg-signal"
                              style={{
                                width: `${Math.min(100, Math.max(0, f.normalizedScore))}%`,
                              }}
                            />
                          </div>
                          <span className="w-8 text-right font-mono text-[11px] tabular-nums text-ink-muted">
                            {f.normalizedScore.toFixed(0)}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-3 text-right font-mono font-medium tabular-nums text-ink">
                        +{f.effectivePoints.toFixed(1)} pts
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right analytical audit column */}
        <aside className="space-y-6 xl:col-span-4">
          <section>
            <h2 className="mb-3 text-sm font-medium text-ink">
              Platform distribution
            </h2>
            <PlatformShareList platforms={topic.platforms} showEngagement />
            <p className="mt-2 font-mono text-[11px] tabular-nums text-ink-muted">
              Cross-platform diversity score: {topic.crossPlatformScore.toFixed(1)} / 100
            </p>
          </section>

          <section className="border-t border-line pt-5">
            <h2 className="mb-3 text-sm font-medium text-ink">
              Data quality audit
            </h2>
            <dl className="divide-y divide-line-subtle text-xs">
              <div className="flex justify-between py-2">
                <dt className="text-ink-muted">Metric completeness</dt>
                <dd className="font-mono tabular-nums text-ink-secondary">
                  {breakdown.flags.dataCompletenessPct}%
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-ink-muted">Missing metric fields</dt>
                <dd className="font-mono tabular-nums text-ink-secondary">
                  {breakdown.flags.missingMetricFields} / {breakdown.flags.totalMetricFields}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-ink-muted">Single-day peak share</dt>
                <dd className="font-mono tabular-nums text-ink-secondary">
                  {breakdown.flags.singleDayConcentrationPct}%
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-ink-muted">Outliers winsorized</dt>
                <dd className="font-mono tabular-nums text-ink-secondary">
                  {breakdown.flags.outlierWinsorizedCount}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-ink-muted">Confidence damping</dt>
                <dd className="font-mono tabular-nums text-ink-secondary">
                  ×{breakdown.confidenceDamping.toFixed(2)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-ink-muted">First / last seen</dt>
                <dd className="font-mono tabular-nums text-ink-secondary">
                  {formatShortDate(topic.firstSeenAt)} – {formatShortDate(topic.lastSeenAt)}
                </dd>
              </div>
            </dl>
          </section>

          <section className="border-t border-line pt-5">
            <h2 className="mb-3 text-sm font-medium text-ink">
              Extracted keywords (TF-IDF)
            </h2>
            <ul className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs">
              {topic.keywords.map((kw) => (
                <li
                  key={kw.term}
                  className="inline-flex items-baseline gap-1 text-ink-secondary"
                >
                  <span>{kw.term}</span>
                  <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                    {kw.count}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {/* Narrative intelligence thesis */}
      <section className="border-t border-line pt-6">
        <InsightPanel
          insight={insight}
          title="Analytical thesis"
          regenerating={regenerating}
          onRegenerate={handleRegenerate}
          showCitations={false}
        />
      </section>

      {/* Representative evidence posts */}
      <section className="border-t border-line pt-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium text-ink">
            Representative source posts ({posts.length})
          </h2>
          <span className="text-xs text-ink-muted">
            Unavailable platform metrics display as — rather than estimated values
          </span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Representative source posts"
          className="table-scroll"
        >
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <caption className="sr-only">Source posts belonging to {topic.name}</caption>
            <thead>
              <tr className="border-b border-line text-ink-muted">
                <th scope="col" className="py-2 pr-4 font-medium">Post</th>
                <th scope="col" className="py-2 pr-4 font-medium">Platform</th>
                <th scope="col" className="py-2 pr-4 font-medium">Origin</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Likes</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Comments</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Views</th>
                <th scope="col" className="py-2 pr-4 font-medium">Published (UTC)</th>
                <th scope="col" className="py-2 text-right font-medium">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle">
              {posts.map((post) => (
                <tr key={post.dedupKey} className="hover:bg-surface">
                  <th scope="row" className="max-w-md py-3 pr-4 font-normal">
                    <p className="font-medium text-ink">{post.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">
                      {post.content}
                    </p>
                  </th>
                  <td className="whitespace-nowrap py-3 pr-4 text-ink-secondary">
                    {platformLabel(post.platform)}
                  </td>
                  <td className="py-3 pr-4">
                    <OriginIndicator origin={post.origin} />
                  </td>
                  <td className="whitespace-nowrap py-3 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                    {formatCompact(post.metrics.likes)}
                  </td>
                  <td className="whitespace-nowrap py-3 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                    {formatCompact(post.metrics.comments)}
                  </td>
                  <td className="whitespace-nowrap py-3 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                    {formatCompact(post.metrics.views)}
                  </td>
                  <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px] tabular-nums text-ink-muted">
                    {formatTimeShortUtc(post.publishedAt)}
                  </td>
                  <td className="whitespace-nowrap py-3 text-right">
                    {post.sourceUrl ? (
                      <a
                        href={post.sourceUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-0.5 text-signal hover:underline"
                      >
                        Open
                        <ArrowUpRight className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
