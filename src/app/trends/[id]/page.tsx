"use client";

import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import {
  LifecycleBadge,
  OriginBadge,
  OriginMixPills,
  QualityFlagPills,
} from "@/components/Badges";
import {
  PlatformDistributionList,
  TrendHistoryChart,
} from "@/components/Charts";
import { InsightPanel } from "@/components/InsightPanel";
import { ErrorBanner, LoadingPanel } from "@/components/States";
import {
  formatCompact,
  formatDateTimeUtc,
  formatSignedPct,
  formatSignedPts,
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
      document.title = `${(json as TrendDetailResponse).topic.name} | TrendRadar`;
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
    return (
      <div className="space-y-4">
        <LoadingPanel rows={3} />
        <LoadingPanel rows={5} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link
          href="/trends"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Trend Discovery
        </Link>
        <ErrorBanner message={error || "Trend not found"} onRetry={loadDetail} />
      </div>
    );
  }

  const { topic, rank, totalTopics, posts, insight } = data;
  const { breakdown } = topic;
  const ws = breakdown.windowSummary;

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Link
          href="/trends"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Trend Discovery
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-line bg-surface p-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-line-strong bg-shell px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                Rank #{rank} / {totalTopics}
              </span>
              <LifecycleBadge stage={topic.lifecycle} />
              <OriginMixPills origins={topic.origins} />
              <span className="text-xs text-zinc-500">{topic.category}</span>
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
              {topic.name}
            </h1>
            <QualityFlagPills flags={breakdown.flags} />
          </div>

          <div className="flex items-center gap-5">
            <div className="text-right">
              <p className="text-[11px] text-zinc-500">Confidence</p>
              <p className="font-mono text-xl font-semibold tabular-nums text-zinc-100">
                {topic.confidence.toFixed(1)}%
              </p>
              <p className="font-mono text-[10px] text-zinc-500">
                {breakdown.flags.dataCompletenessPct}% metrics complete
              </p>
            </div>
            <div className="h-10 w-px bg-line" aria-hidden="true" />
            <div className="text-right">
              <p className="text-[11px] text-zinc-500">Trend Score</p>
              <p className="font-mono text-3xl font-semibold tabular-nums text-emerald-400">
                {topic.trendScore.toFixed(1)}
                <span className="text-xs font-normal text-zinc-500">/100</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 4 metric tiles */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-md border border-line bg-surface p-3.5">
          <p className="text-[11px] text-zinc-500">Mentions (Recent / Baseline)</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-zinc-100">
            {topic.recentMentions}{" "}
            <span className="text-xs font-normal text-zinc-500">
              / {topic.baselineMentions} ({topic.mentionCount} total)
            </span>
          </p>
          <p className="mt-1 font-mono text-[10px] text-zinc-500">
            {ws.recentDailyRate}/day vs {ws.baselineDailyRate}/day raw
          </p>
        </div>

        <div className="rounded-md border border-line bg-surface p-3.5">
          <p className="text-[11px] text-zinc-500">Growth Velocity</p>
          <p
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              topic.growthVelocity >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {formatSignedPct(topic.growthVelocity)}
          </p>
          <p className="mt-1 font-mono text-[10px] text-zinc-500">
            vs smoothed {ws.smoothedBaselineDailyRate}/day baseline
          </p>
        </div>

        <div className="rounded-md border border-line bg-surface p-3.5">
          <p className="text-[11px] text-zinc-500">Growth Acceleration</p>
          <p
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              topic.growthAcceleration >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {formatSignedPts(topic.growthAcceleration)}
          </p>
          <p className="mt-1 font-mono text-[10px] text-zinc-500">
            {ws.currSubDailyRate}/day latest vs {ws.prevSubDailyRate}/day prior sub
          </p>
        </div>

        <div className="rounded-md border border-line bg-surface p-3.5">
          <p className="text-[11px] text-zinc-500">Engagement Velocity</p>
          <p
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              topic.engagementVelocity >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {formatSignedPct(topic.engagementVelocity)}
          </p>
          <p className="mt-1 font-mono text-[10px] text-zinc-500">
            mean {formatCompact(ws.recentMeanEngagement)} recent vs{" "}
            {formatCompact(ws.baselineMeanEngagement)} base
          </p>
        </div>
      </div>

      {/* Historical chart + Platform distribution */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="rounded-md border border-line bg-surface p-4 xl:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Historical Mentions &amp; Engagement
              </h2>
              <p className="text-xs text-zinc-500">
                Daily post counts (bars) and raw engagement score (line) · dashed line starts the {ws.recentDays}-day recent window
              </p>
            </div>
            <span className="font-mono text-[10px] text-zinc-500">
              as of {ws.asOf.slice(0, 10)} UTC
            </span>
          </div>
          <TrendHistoryChart
            timeseries={topic.timeseries}
            recentDays={ws.recentDays}
          />
        </section>

        <section className="rounded-md border border-line bg-surface p-4 xl:col-span-4 space-y-4">
          <div>
            <h2 className="text-sm font-medium text-zinc-100">Platform Distribution</h2>
            <p className="text-xs text-zinc-500">
              Cross-platform score: {topic.crossPlatformScore.toFixed(1)} / 100
            </p>
          </div>
          <PlatformDistributionList platforms={topic.platforms} />
          <div className="border-t border-line pt-3">
            <h3 className="mb-2 text-xs font-medium text-zinc-200">
              Extracted Related Keywords (TF-IDF)
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {topic.keywords.map((kw) => (
                <span
                  key={kw.term}
                  className="inline-flex items-center gap-1 rounded border border-line-strong bg-shell px-2 py-0.5 font-mono text-[10px] text-zinc-300"
                >
                  <span>{kw.term}</span>
                  <span className="text-zinc-500">{kw.count}</span>
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Explainable Score Breakdown */}
      <section className="rounded-md border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              Explainable Score Breakdown
            </h2>
            <p className="text-xs text-zinc-500">
              Each factor is normalized to 0–100, multiplied by its configured weight, then adjusted by confidence damping and spike-decay guards.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-400">
            <span>Raw {breakdown.rawWeightedScore.toFixed(1)}</span>
            <span>× damp {breakdown.confidenceDamping.toFixed(2)}</span>
            {breakdown.spikeDecayMultiplier < 1 && (
              <span className="text-rose-300">
                × decay {breakdown.spikeDecayMultiplier.toFixed(2)}
              </span>
            )}
            <span className="font-semibold text-emerald-400">
              = {breakdown.finalScore.toFixed(1)}
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {breakdown.factors.map((f) => (
            <div
              key={f.key}
              className="rounded border border-line bg-shell/60 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-zinc-100">{f.label}</span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    weight {Math.round(f.weight * 100)}%
                  </span>
                </div>
                <div className="flex items-center gap-4 font-mono text-[11px] tabular-nums">
                  <span className="text-zinc-400">raw {f.rawDisplay}</span>
                  <span className="text-zinc-300">norm {f.normalizedScore.toFixed(1)}</span>
                  <span className="w-20 text-right font-semibold text-emerald-300">
                    +{f.effectivePoints.toFixed(1)} pts
                  </span>
                </div>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-sm bg-zinc-900">
                <div
                  className="h-full rounded-sm bg-emerald-500/85"
                  style={{ width: `${Math.min(100, Math.max(0, f.normalizedScore))}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-500">{f.explanation}</p>
            </div>
          ))}
        </div>
      </section>

      {/* AI Intelligence */}
      <section className="rounded-md border border-line bg-surface p-4">
        <InsightPanel
          insight={insight}
          title="Why This Trend Is Moving — AI Analysis"
          regenerating={regenerating}
          onRegenerate={handleRegenerate}
        />
      </section>

      {/* Representative source posts */}
      <section className="rounded-md border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-medium text-zinc-100">
            Representative Source Posts ({posts.length})
          </h2>
          <p className="text-xs text-zinc-500">
            Most recent normalized records in this cluster. Missing platform metrics are shown as — rather than fabricated.
          </p>
        </div>
        <div
          tabIndex={0}
          role="region"
          aria-label="Representative source posts"
          className="table-scroll"
        >
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <caption className="sr-only">Source posts belonging to {topic.name}</caption>
            <thead>
              <tr className="border-b border-line bg-shell/60 text-[11px] font-medium text-zinc-400">
                <th scope="col" className="px-4 py-2.5">Post</th>
                <th scope="col" className="px-3 py-2.5">Platform</th>
                <th scope="col" className="px-3 py-2.5">Origin</th>
                <th scope="col" className="px-3 py-2.5 text-right">Likes</th>
                <th scope="col" className="px-3 py-2.5 text-right">Comments</th>
                <th scope="col" className="px-3 py-2.5 text-right">Views</th>
                <th scope="col" className="px-3 py-2.5">Published</th>
                <th scope="col" className="px-4 py-2.5 text-right">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {posts.map((post) => (
                <tr key={post.dedupKey} className="hover:bg-surface-hover/60">
                  <th scope="row" className="max-w-md px-4 py-2.5 font-normal">
                    <p className="font-medium text-zinc-200">{post.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-500">
                      {post.content}
                    </p>
                  </th>
                  <td className="px-3 py-2.5 text-zinc-300">
                    {platformLabel(post.platform)}
                  </td>
                  <td className="px-3 py-2.5">
                    <OriginBadge origin={post.origin} />
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-300">
                    {formatCompact(post.metrics.likes)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-300">
                    {formatCompact(post.metrics.comments)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-300">
                    {formatCompact(post.metrics.views)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-400">
                    {formatDateTimeUtc(post.publishedAt)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {post.sourceUrl ? (
                      <a
                        href={post.sourceUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                      >
                        Open
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="text-zinc-600">—</span>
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
