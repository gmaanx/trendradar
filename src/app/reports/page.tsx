"use client";

import { Download, Printer, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/arc/button/button";
import { Select } from "@/components/arc/select/select";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import {
  LifecycleIndicator,
  OriginSummaryText,
  ProviderIndicator,
} from "@/components/Indicators";
import { ErrorBanner, LoadingRows } from "@/components/States";
import {
  formatCompact,
  formatDateTimeUtc,
  formatScore,
  formatSignedPct,
  originLabel,
  platformLabel,
} from "@/lib/format";
import type { IntelligenceReport } from "@/lib/services/reports";

export default function ReportsPage() {
  const [range, setRange] = useState("30d");
  const [report, setReport] = useState<IntelligenceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Reports · TrendRadar";
  }, []);

  const loadReport = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(
        `/api/reports?range=${encodeURIComponent(range)}&format=json`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate report");
      setReport(json as IntelligenceReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate report");
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadReport();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadReport]);

  useEffect(() => {
    const handler = () => void loadReport();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [loadReport]);

  return (
    <div className="space-y-6">
      <div className="print-hide flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium tracking-[-0.02em] text-ink">
            Reports
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            Timestamped intelligence briefing compiled from the current SQLite dataset
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-[144px]">
            <Select
              label="Report range"
              hideLabel
              value={range}
              onValueChange={setRange}
              options={[
                { value: "7d", label: "Last 7 days" },
                { value: "14d", label: "Last 14 days" },
                { value: "30d", label: "Last 30 days" },
                { value: "all", label: "Full dataset" },
              ]}
            />
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => void loadReport()}
            loading={loading && report !== null}
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            Refresh
          </Button>

          <a
            href={`/api/reports?range=${encodeURIComponent(range)}&format=csv`}
            download
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-muted-fill"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            Export CSV
          </a>

          <Button variant="primary" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            Print / Save PDF
          </Button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadReport} />}

      {loading && !report ? (
        <LoadingRows rows={8} label="Generating intelligence report" />
      ) : report ? (
        <article className="print-sheet mx-auto max-w-[960px] space-y-8 rounded-[10px] border border-line bg-surface px-6 py-8 sm:px-10">
          {/* Editorial masthead (no uppercase eyebrow above heading) */}
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
            <div className="space-y-1.5">
              <h2 className="text-2xl font-medium tracking-[-0.025em] text-ink">
                Emerging signal and momentum report
              </h2>
              <p className="text-xs text-ink-muted print-muted">
                Prepared {formatDateTimeUtc(report.generatedAt)} ·{" "}
                {report.range === "all" ? "full span" : `${report.range} window`} ·{" "}
                {report.totalMentions.toLocaleString("en-US")} normalized records across{" "}
                {report.topicCount} clusters
              </p>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <ProviderIndicator
                provider={report.executiveInsight.provider}
                model={report.executiveInsight.model}
              />
              <OriginSummaryText origins={report.origins} />
            </div>
          </header>

          {/* 1. Executive summary */}
          <section className="print-avoid-break max-w-[74ch] space-y-2.5">
            <h3 className="text-sm font-medium text-ink">1. Executive summary</h3>
            <p className="text-[15px] font-medium leading-snug text-ink">
              {report.executiveInsight.payload.headline}
            </p>
            <p className="text-[13px] leading-relaxed text-ink-secondary print-muted">
              {report.executiveInsight.payload.summary}
            </p>
            <p className="text-[13px] leading-relaxed text-ink-secondary print-muted">
              {report.executiveInsight.payload.momentumExplanation}
            </p>
          </section>

          {/* 2. Ranked trends */}
          <section className="print-avoid-break space-y-3 border-t border-line-subtle pt-6">
            <h3 className="text-sm font-medium text-ink">2. Ranked trends</h3>
            <div
              tabIndex={0}
              role="region"
              aria-label="Report ranked trends"
              className="table-scroll"
            >
              <table className="w-full min-w-[660px] border-collapse text-left text-xs">
                <caption className="sr-only">Ranked trends included in this report</caption>
                <thead>
                  <tr className="border-b border-line text-ink-muted">
                    <th scope="col" className="w-8 py-2 pr-2 font-medium">#</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Topic</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Stage</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Score</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Velocity</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Eng. shift</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Confidence</th>
                    <th scope="col" className="py-2 text-right font-medium">Recent / total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {report.topTrends.map((t, idx) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-2 font-mono tabular-nums text-ink-muted">
                        {idx + 1}
                      </td>
                      <th scope="row" className="py-2.5 pr-4 font-medium text-ink">
                        <Link href={`/trends/${t.id}`} className="hover:text-signal">
                          {t.name}
                        </Link>
                      </th>
                      <td className="py-2.5 pr-4">
                        <LifecycleIndicator stage={t.lifecycle} />
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono font-medium tabular-nums text-ink">
                        {formatScore(t.trendScore)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                        {formatSignedPct(t.growthVelocity)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                        {formatSignedPct(t.engagementVelocity)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                        {Math.round(t.confidence)}%
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-ink-muted">
                        {t.recentMentions} / {t.mentionCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. Recommendations */}
          <section className="print-avoid-break space-y-3 border-t border-line-subtle pt-6">
            <h3 className="text-sm font-medium text-ink">
              3. Actionable recommendations
            </h3>
            <ul className="divide-y divide-line-subtle">
              {report.actionableInsights.map((item) => (
                <li
                  key={item.topicName}
                  className="grid grid-cols-1 gap-1 py-3 text-xs sm:grid-cols-12 sm:gap-4"
                >
                  <span className="font-medium text-ink-muted sm:col-span-2">
                    {item.priority} priority
                  </span>
                  <div className="sm:col-span-10">
                    <p className="font-medium text-ink">{item.topicName}</p>
                    <p className="mt-0.5 leading-relaxed text-ink-secondary print-muted">
                      {item.recommendation}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* 4. Evidence */}
          <section className="print-avoid-break space-y-4 border-t border-line-subtle pt-6">
            <h3 className="text-sm font-medium text-ink">
              4. Supporting evidence highlights
            </h3>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {report.evidence.map((group) => (
                <div key={group.topicId} className="space-y-2 border-t border-line pt-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-xs font-medium text-ink">{group.topicName}</h4>
                    <span className="font-mono text-xs tabular-nums text-ink-muted">
                      {formatScore(group.trendScore)} / 100
                    </span>
                  </div>
                  <ul className="space-y-2 text-xs text-ink-secondary print-muted">
                    {group.posts.map((post) => (
                      <li key={post.dedupKey}>
                        <p className="leading-snug text-ink">{post.title}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                          {platformLabel(post.platform)} · {originLabel(post.origin)} ·{" "}
                          {formatCompact(post.metrics.likes)} likes ·{" "}
                          {post.publishedAt.slice(0, 10)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* 5. Methodology */}
          <section className="print-avoid-break space-y-3 border-t border-line pt-6">
            <h3 className="text-sm font-medium text-ink">
              5. Scoring methodology and safeguards
            </h3>
            <p className="font-mono text-xs leading-relaxed text-ink-secondary print-muted">
              {report.methodology.formulaSummary}
            </p>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 border-y border-line-subtle py-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <dt className="text-ink-muted">Velocity</dt>
                <dd className="font-mono tabular-nums text-ink">
                  {Math.round(report.methodology.weights.growthVelocity * 100)}%
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Acceleration</dt>
                <dd className="font-mono tabular-nums text-ink">
                  {Math.round(report.methodology.weights.growthAcceleration * 100)}%
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Engagement</dt>
                <dd className="font-mono tabular-nums text-ink">
                  {Math.round(report.methodology.weights.engagementVelocity * 100)}%
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Novelty</dt>
                <dd className="font-mono tabular-nums text-ink">
                  {Math.round(report.methodology.weights.novelty * 100)}%
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Cross-platform</dt>
                <dd className="font-mono tabular-nums text-ink">
                  {Math.round(report.methodology.weights.crossPlatform * 100)}%
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Volume</dt>
                <dd className="font-mono tabular-nums text-ink">
                  {Math.round(report.methodology.weights.volumeSupport * 100)}%
                </dd>
              </div>
            </dl>
            <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink-secondary print-muted">
              {report.methodology.safeguards.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>
        </article>
      ) : null}
    </div>
  );
}
