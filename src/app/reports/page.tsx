"use client";

import { Download, Printer, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import {
  LifecycleBadge,
  OriginBadge,
  ProviderBadge,
} from "@/components/Badges";
import { ErrorBanner, LoadingPanel } from "@/components/States";
import {
  formatCompact,
  formatDateTimeUtc,
  formatSignedPct,
  platformLabel,
} from "@/lib/format";
import type { IntelligenceReport } from "@/lib/services/reports";

export default function ReportsPage() {
  const [range, setRange] = useState("30d");
  const [report, setReport] = useState<IntelligenceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Reports | TrendRadar";
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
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
    <div className="space-y-5">
      <div className="print-hide flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            Intelligence Reports
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Generate a timestamped, auditable trend intelligence report from the current SQLite dataset
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Report time range"
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value="7d">Last 7 days</option>
            <option value="14d">Last 14 days</option>
            <option value="30d">Last 30 days</option>
            <option value="all">Full dataset</option>
          </select>

          <button
            type="button"
            onClick={() => void loadReport()}
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-surface-hover"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>

          <a
            href={`/api/reports?range=${encodeURIComponent(range)}&format=csv`}
            download
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-surface-hover"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            Export CSV
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadReport} />}

      {loading && !report ? (
        <LoadingPanel rows={7} />
      ) : report ? (
        <article className="space-y-6 rounded-md border border-line bg-surface p-6 print-surface">
          {/* Report header */}
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-widest text-emerald-400">
                TrendRadar Intelligence Briefing
              </p>
              <h2 className="text-xl font-semibold tracking-tight text-zinc-100">
                Emerging Signal &amp; Momentum Report ({report.range.toUpperCase()})
              </h2>
              <p className="text-xs text-zinc-400 print-muted">
                Generated {formatDateTimeUtc(report.generatedAt)} ·{" "}
                {report.totalMentions.toLocaleString("en-US")} normalized records across{" "}
                {report.topicCount} topic clusters
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <ProviderBadge
                provider={report.executiveInsight.provider}
                model={report.executiveInsight.model}
              />
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-zinc-400">
                <OriginBadge origin="live" compact />
                <span>{report.origins.live}</span>
                <OriginBadge origin="imported" compact />
                <span>{report.origins.imported}</span>
                <OriginBadge origin="simulated" compact />
                <span>{report.origins.simulated}</span>
              </div>
            </div>
          </header>

          {/* 1. Executive summary */}
          <section className="space-y-2 print-break-inside-avoid">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              1. Executive Summary
            </h3>
            <p className="text-sm font-medium text-zinc-100">
              {report.executiveInsight.payload.headline}
            </p>
            <p className="text-xs leading-relaxed text-zinc-300 print-muted">
              {report.executiveInsight.payload.summary}
            </p>
            <p className="text-xs leading-relaxed text-zinc-400 print-muted">
              {report.executiveInsight.payload.momentumExplanation}
            </p>
          </section>

          {/* 2. Top trends */}
          <section className="space-y-2.5 print-break-inside-avoid">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              2. Top Ranked Trends
            </h3>
            <div
              tabIndex={0}
              role="region"
              aria-label="Report ranked trends table"
              className="table-scroll rounded border border-line"
            >
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <caption className="sr-only">Top ranked trends included in report</caption>
                <thead>
                  <tr className="border-b border-line bg-shell/70 text-[11px] font-medium text-zinc-400">
                    <th scope="col" className="px-3 py-2">#</th>
                    <th scope="col" className="px-3 py-2">Topic</th>
                    <th scope="col" className="px-3 py-2">Lifecycle</th>
                    <th scope="col" className="px-3 py-2 text-right">Score</th>
                    <th scope="col" className="px-3 py-2 text-right">Velocity</th>
                    <th scope="col" className="px-3 py-2 text-right">Eng. Vel.</th>
                    <th scope="col" className="px-3 py-2 text-right">Conf.</th>
                    <th scope="col" className="px-3 py-2 text-right">Recent / Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {report.topTrends.map((t, idx) => (
                    <tr key={t.id}>
                      <td className="px-3 py-2 font-mono text-zinc-500">{idx + 1}</td>
                      <th scope="row" className="px-3 py-2 font-medium text-zinc-200">
                        <Link href={`/trends/${t.id}`} className="hover:text-emerald-300">
                          {t.name}
                        </Link>
                      </th>
                      <td className="px-3 py-2">
                        <LifecycleBadge stage={t.lifecycle} />
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-zinc-100">
                        {t.trendScore.toFixed(1)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-300">
                        {formatSignedPct(t.growthVelocity)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-300">
                        {formatSignedPct(t.engagementVelocity)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-300">
                        {Math.round(t.confidence)}%
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-400">
                        {t.recentMentions} / {t.mentionCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. Actionable insights */}
          <section className="space-y-2.5 print-break-inside-avoid">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              3. Actionable Recommendations
            </h3>
            <ul className="space-y-2">
              {report.actionableInsights.map((item) => (
                <li
                  key={item.topicName}
                  className="flex flex-wrap items-start gap-3 rounded border border-line bg-shell/60 px-3.5 py-2.5 text-xs print-surface"
                >
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                      item.priority === "High"
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                        : item.priority === "Medium"
                          ? "border-sky-500/35 bg-sky-500/10 text-sky-300"
                          : "border-zinc-700 bg-zinc-800/70 text-zinc-400"
                    }`}
                  >
                    {item.priority}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-zinc-100">{item.topicName}</p>
                    <p className="mt-0.5 text-zinc-400 print-muted">
                      {item.recommendation}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* 4. Evidence */}
          <section className="space-y-3 print-break-inside-avoid">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              4. Supporting Evidence Highlights
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {report.evidence.map((group) => (
                <div
                  key={group.topicId}
                  className="rounded border border-line bg-shell/50 p-3.5 print-surface"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-100">
                      {group.topicName}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">
                      {group.trendScore.toFixed(1)}/100
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-[11px] text-zinc-400 print-muted">
                    {group.posts.map((post) => (
                      <li key={post.dedupKey} className="border-l border-line-strong pl-2">
                        <p className="text-zinc-200">{post.title}</p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {platformLabel(post.platform)} · {post.origin.toUpperCase()} ·{" "}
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
          <section className="space-y-2.5 border-t border-line pt-4 print-break-inside-avoid">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              5. Scoring Methodology &amp; Data Safeguards
            </h3>
            <p className="rounded border border-line bg-shell/70 px-3 py-2 font-mono text-[11px] text-zinc-300 print-surface">
              {report.methodology.formulaSummary}
            </p>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-zinc-400 sm:grid-cols-3 lg:grid-cols-6">
              <div>Growth Vel: {Math.round(report.methodology.weights.growthVelocity * 100)}%</div>
              <div>Accel: {Math.round(report.methodology.weights.growthAcceleration * 100)}%</div>
              <div>Eng. Vel: {Math.round(report.methodology.weights.engagementVelocity * 100)}%</div>
              <div>Novelty: {Math.round(report.methodology.weights.novelty * 100)}%</div>
              <div>Cross-Plat: {Math.round(report.methodology.weights.crossPlatform * 100)}%</div>
              <div>Volume: {Math.round(report.methodology.weights.volumeSupport * 100)}%</div>
            </div>
            <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-zinc-400 print-muted">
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
