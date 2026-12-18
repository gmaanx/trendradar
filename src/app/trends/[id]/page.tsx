"use client";

import { ArrowLeft, ArrowUpRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PlatformShareList, TrendHistoryChart } from "@/components/Charts";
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
import { TopicIcon } from "@/components/TopicIcon";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import {
  formatCompact,
  formatDateTimeUtc,
  formatScore,
  formatShortDate,
  platformLabel,
  rangeToDays,
} from "@/lib/format";
import type { AIInsightRecord, NormalizedPost, TopicSummary } from "@/lib/types";
import { useResearch } from "../useResearch";
import styles from "./dossier.module.css";

interface TrendDetailResponse {
  topic: TopicSummary;
  rank: number;
  totalTopics: number;
  posts: NormalizedPost[];
  insight: AIInsightRecord;
}

function Confidence({ topic }: { topic: TopicSummary }) {
  const { confidence, breakdown } = topic;
  const { flags } = breakdown;
  return (
    <section className="panel flex min-w-0 flex-col justify-between gap-4 p-5">
      <h2 className="panel-title flex items-center gap-2">
        Signal confidence
        <InfoHint
          label="How confidence is calculated"
          text="Recent sample size carries 42% of the weight. History adds 14%, platform coverage and completeness 16% each, and daily spread 12%. Outliers reduce confidence."
        />
      </h2>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <strong className="text-[32px] font-medium leading-tight tracking-tight">
            {confidence.toFixed(1)}%
          </strong>
          <span className="text-xs text-ink-secondary">
            ×{breakdown.confidenceDamping.toFixed(2)} on score
          </span>
        </div>
        <div className={styles.scale} aria-hidden="true">
          {Array.from({ length: 40 }, (_, i) => (
            <span
              key={i}
              style={{
                backgroundColor: i < Math.round(confidence * 0.4) ? "var(--info)" : "var(--surface-raised)",
              }}
            />
          ))}
        </div>
        <p className="text-xs leading-relaxed text-ink-secondary">
          {flags.lowSampleSize
            ? "The sample is small. A few posts can move this score sharply."
            : "Confidence measures the strength of the evidence. It does not predict future growth."}
        </p>
      </div>
      <dl className={styles.quality}>
        <div>
          <dt>Metric completeness</dt>
          <dd>{flags.dataCompletenessPct}%</dd>
        </div>
        <div>
          <dt>Missing fields</dt>
          <dd>
            {flags.missingMetricFields} of {flags.totalMetricFields}
          </dd>
        </div>
        <div>
          <dt>Peak day share</dt>
          <dd>{flags.singleDayConcentrationPct}%</dd>
        </div>
        <div>
          <dt>Engagement outliers capped</dt>
          <dd>{flags.outlierWinsorizedCount}</dd>
        </div>
      </dl>
    </section>
  );
}

function Factors({ topic }: { topic: TopicSummary }) {
  const { breakdown } = topic;
  const { flags, windowSummary: ws } = breakdown;
  return (
    <section className="panel min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 p-5">
        <div>
          <h2 className="panel-title">Score breakdown</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Each factor contributes points after weighting and adjustments.
          </p>
        </div>
        <Link
          href="/settings"
          className="inline-flex items-center gap-1 text-xs text-ink-secondary hover:text-signal"
        >
          Edit weights <ArrowUpRight size={14} />
        </Link>
      </div>
      <div className="table-scroll" role="region" tabIndex={0} aria-label="Explainable score breakdown">
        <table className={styles.factors}>
          <caption className="sr-only">Contribution of each factor to the final score</caption>
          <thead>
            <tr>
              {["Factor", "Raw", "Weight", "Normalized", "Points"].map((label) => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {breakdown.factors.map((f) => (
              <tr key={f.key}>
                <th scope="row">
                  <span className="inline-flex items-center gap-1.5">
                    {f.label}
                    <InfoHint text={f.explanation} label={`Explain ${f.label}`} />
                  </span>
                </th>
                <td>{f.rawDisplay}</td>
                <td>{Math.round(f.weight * 100)}%</td>
                <td>
                  <div className="flex items-center justify-end gap-2">
                    <div className="h-1.5 w-16 overflow-hidden rounded-sm bg-raised" aria-hidden="true">
                      <div
                        className="h-full rounded-sm bg-signal"
                        style={{ width: `${f.normalizedScore}%` }}
                      />
                    </div>
                    <span className="w-9">{f.normalizedScore.toFixed(1)}</span>
                  </div>
                </td>
                <td className="font-medium text-ink">+{f.effectivePoints.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 border-t border-line px-5 py-4 text-xs leading-relaxed text-ink-secondary">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Weighted score {formatScore(breakdown.rawWeightedScore)} × confidence{" "}
            {breakdown.confidenceDamping.toFixed(2)}
            {flags.spikeDecayDetected && ` × decay ${breakdown.spikeDecayMultiplier}`}
          </span>
          <strong className="text-sm font-medium text-ink">
            Final score {formatScore(topic.trendScore)} / 100
          </strong>
        </div>
        <details className={styles.explain}>
          <summary>
            How safeguards affect this score <ChevronDown size={15} />
          </summary>
          <ul className="list-disc space-y-2 pl-4">
            <li>
              The model compares {ws.recentDays} recent days with the preceding {ws.baselineDays} days. Adding
              three mentions to the baseline changes its rate from {ws.baselineDailyRate} to{" "}
              {ws.smoothedBaselineDailyRate} per day. This keeps growth finite when a new topic has no earlier
              posts.
            </li>
            <li>
              For samples of four or more, extreme engagement values are capped using the spread of the middle
              half of observations. The chart keeps the original values.
            </li>
            <li>
              Small samples and missing metrics lower confidence. The score retains 28% of its weight plus a
              share proportional to confidence.
            </li>
            <li>
              {flags.spikeDecayDetected
                ? "Activity dropped sharply after a burst. The decay adjustment reduces the score by 38%."
                : "The burst and collapse test found no short-lived spike. No decay penalty applies."}
            </li>
            <li>
              Displayed weights, factors and multipliers are rounded. A high score describes momentum in
              collected posts and cannot establish market demand.
            </li>
          </ul>
        </details>
      </div>
    </section>
  );
}

function Evidence({ posts }: { posts: NormalizedPost[] }) {
  const [platform, setPlatform] = useState("all");
  const platforms = Array.from(new Set(posts.map((p) => p.platform)));
  const visible = posts.filter((p) => platform === "all" || platform === p.platform);
  return (
    <section className="panel min-w-0 p-5" id="evidence">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="panel-title">Source evidence</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Showing {visible.length} of {posts.length} representative posts. A dash means the metric was
            unavailable.
          </p>
        </div>
        {platforms.length > 1 && (
          <SegmentedControl
            label="Evidence platform"
            value={platform}
            onValueChange={setPlatform}
            options={[
              { value: "all", label: "All" },
              ...platforms.filter((p) => p !== "all").map((p) => ({ value: p, label: platformLabel(p) })),
            ]}
          />
        )}
      </header>
      {visible.length === 0 && (
        <p className="text-sm text-ink-secondary">No posts are available for this topic.</p>
      )}
      <ul className="divide-y divide-line-subtle">
        {visible.map((post) => (
          <li className={styles.source} key={post.dedupKey}>
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                <span className="font-medium text-ink-secondary">{platformLabel(post.platform)}</span>
                <OriginIndicator origin={post.origin} />
                {post.author && <span>{post.author}</span>}
                <time dateTime={post.publishedAt}>{formatDateTimeUtc(post.publishedAt)}</time>
              </div>
              <h3 className="text-sm font-medium">
                {post.sourceUrl && post.origin !== "simulated" ? (
                  <a
                    className="hover:text-signal"
                    href={post.sourceUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {post.title} <ArrowUpRight className="inline-block" size={14} />
                  </a>
                ) : (
                  post.title
                )}
              </h3>
              {post.content !== post.title && (
                <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">{post.content}</p>
              )}
            </div>
            <dl className="grid grid-cols-4 gap-3 text-xs">
              {Object.entries(post.metrics).map(([metric, value]) => (
                <div key={metric}>
                  <dt className="mb-1 capitalize text-ink-muted">{metric}</dt>
                  <dd>{formatCompact(value)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Dossier({ data }: { data: TrendDetailResponse }) {
  const { topic, rank, totalTopics, posts, insight } = data;
  const { breakdown } = topic;
  const ws = breakdown.windowSummary;
  const [range, setRange] = useState("30d");
  const [brief, setBrief] = useState(insight);
  const [regenerating, setRegenerating] = useState(false);
  const [issue, setIssue] = useState("");
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    document.title = `${topic.name} · TrendRadar`;
  }, [topic.name]);

  async function regenerate() {
    setRegenerating(true);
    setIssue("");
    setUpdated(false);
    try {
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "topic", topicId: topic.id, forceRefresh: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.insight) throw new Error(json.error || "Could not refresh the brief");
      setBrief(json.insight);
      setUpdated(true);
    } catch (err) {
      setIssue(err instanceof Error ? err.message : "Could not refresh the brief");
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <div className="flex items-start gap-3">
          <div className={styles.icon}>
            <TopicIcon category={topic.category} />
          </div>
          <div>
            <h1>{topic.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-muted">
              <LifecycleIndicator stage={topic.lifecycle} />
              {topic.category}
              <span>
                Rank {rank} of {totalTopics}
              </span>
              <OriginSummaryText origins={topic.origins} />
              <QualityNotes flags={breakdown.flags} />
            </div>
          </div>
        </div>
        <a
          className="inline-flex items-center gap-1.5 text-[13px] text-ink-secondary hover:text-signal"
          href="#evidence"
        >
          View evidence <ChevronDown size={15} />
        </a>
      </header>

      <dl className={`panel ${styles.metrics}`}>
        <div>
          <dt>Trend score</dt>
          <dd className="text-signal">
            {formatScore(topic.trendScore)} <span className="text-sm text-ink-muted">/ 100</span>
          </dd>
          <dd>Adjusted score</dd>
        </div>
        <div>
          <dt>Mentions in {ws.recentDays}d</dt>
          <dd>
            {topic.recentMentions}{" "}
            <span className="text-sm text-ink-muted">/ {topic.mentionCount} total</span>
          </dd>
          <dd>
            {topic.baselineMentions} in prior {ws.baselineDays}d
          </dd>
        </div>
        <div>
          <dt>
            Growth velocity{" "}
            <InfoHint
              label="Growth velocity definition"
              text={`Recent daily mentions compared with the smoothed baseline of ${ws.smoothedBaselineDailyRate} per day.`}
            />
          </dt>
          <dd>
            <MetricDelta value={topic.growthVelocity} size="lg" />
          </dd>
          <dd>
            {ws.recentDailyRate}/day vs {ws.baselineDailyRate} raw
          </dd>
        </div>
        <div>
          <dt>
            Acceleration{" "}
            <InfoHint
              label="Acceleration definition"
              text="Difference in growth between the latest and preceding sub-windows, in percentage points."
            />
          </dt>
          <dd>
            <MetricDelta value={topic.growthAcceleration} unit="pts" size="lg" />
          </dd>
          <dd>
            {ws.currSubDailyRate}/day vs {ws.prevSubDailyRate} prior
          </dd>
        </div>
        <div>
          <dt>Engagement shift</dt>
          <dd>
            <MetricDelta value={topic.engagementVelocity} size="lg" />
          </dd>
          <dd>
            Mean {formatCompact(ws.recentMeanEngagement)} vs {formatCompact(ws.baselineMeanEngagement)}
          </dd>
        </div>
      </dl>

      <div className={styles.split}>
        <section className="panel min-w-0 p-4 sm:p-5">
          <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="panel-title">Momentum history</h2>
              <p className="mt-1 text-xs text-ink-muted">Through {formatDateTimeUtc(ws.asOf)}</p>
            </div>
            <SegmentedControl
              label="History range"
              value={range}
              onValueChange={setRange}
              options={["7d", "14d", "30d", "all"].map((value) => ({
                value,
                label: value === "all" ? "39d" : value,
              }))}
            />
          </header>
          <TrendHistoryChart
            timeseries={topic.timeseries.slice(-rangeToDays(range))}
            recentDays={ws.recentDays}
          />
        </section>
        <Confidence topic={topic} />
        <Factors topic={topic} />
        <aside className="panel min-w-0 space-y-5 p-5">
          <section>
            <h2 className="panel-title mb-4">Platform mix</h2>
            <PlatformShareList platforms={topic.platforms} showEngagement />
            <p className="mt-3 text-xs text-ink-muted">
              Diversity score {topic.crossPlatformScore.toFixed(1)} / 100
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              First seen {formatShortDate(topic.firstSeenAt)}, last seen {formatShortDate(topic.lastSeenAt)}
            </p>
          </section>
          <section className="border-t border-line pt-4">
            <h2 className="panel-title mb-3 flex items-center gap-2">
              Keywords
              <InfoHint
                label="About keywords"
                text="TF-IDF highlights distinctive terms. Counts show how many posts contain each term. Select a term to find related topics."
              />
            </h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
              {topic.keywords.map(({ term, count }) => (
                <li key={term}>
                  <Link
                    href={`/trends?q=${encodeURIComponent(term)}`}
                    className="text-ink-secondary hover:text-signal"
                  >
                    {term} <span className="text-ink-muted">{count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <section className="panel p-5">
        {issue && <ErrorBanner message={issue} onRetry={regenerate} />}
        {updated && (
          <p role="status" className="mb-3 text-xs text-signal">
            Brief refreshed.
          </p>
        )}
        <InsightPanel
          insight={brief}
          title="Research brief"
          regenerating={regenerating}
          onRegenerate={regenerate}
          showCitations={false}
        />
      </section>
      <Evidence posts={posts} />
    </>
  );
}

export default function TrendDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, reload } = useResearch<TrendDetailResponse>(`/api/trends/${encodeURIComponent(id)}`);

  return (
    <div className={`space-y-5 tabular-nums ${styles.dossier}`}>
      <Link href="/trends" className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink">
        <ArrowLeft size={14} /> Trend discovery
      </Link>
      {error ? (
        <ErrorBanner message={error} onRetry={reload} />
      ) : data?.topic.id === id ? (
        <Dossier key={id} data={data} />
      ) : (
        <LoadingRows rows={8} label="Loading trend dossier" />
      )}
    </div>
  );
}
