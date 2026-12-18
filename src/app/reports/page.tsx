"use client";

import { ArrowUpRight, Download, Printer, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/arc/button/button";
import { Select } from "@/components/arc/select/select";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import { LifecycleIndicator, OriginSummaryText, ProviderIndicator } from "@/components/Indicators";
import { briefText } from "@/components/InsightPanel";
import { ErrorBanner, LoadingRows } from "@/components/States";
import {
  formatCompact,
  formatDateTimeUtc,
  formatScore,
  formatShortDate,
  formatSignedPct,
  originLabel,
  platformLabel,
} from "@/lib/format";
import type { IntelligenceReport } from "@/lib/services/reports";
import styles from "./report.module.css";

const labels = {
  growthVelocity: "Velocity",
  growthAcceleration: "Acceleration",
  engagementVelocity: "Engagement",
  novelty: "Novelty",
  crossPlatform: "Cross-platform",
  volumeSupport: "Volume",
} as const;

function period(start: string, end: string) {
  if (!start || !end) return "No activity";
  const firstYear = start.slice(0, 4);
  const lastYear = end.slice(0, 4);
  return `${formatShortDate(start)}${firstYear === lastYear ? "" : ", " + firstYear} – ${formatShortDate(end)}, ${lastYear}`;
}

function ReportSheet({ report }: { report: IntelligenceReport }) {
  const { coverage, executiveInsight: insight, methodology, topTrends } = report;
  const { payload } = insight;
  const { start, end, origins, mentionsByTopic } = coverage;
  const volume = origins.live + origins.imported + origins.simulated;
  const count = Object.keys(mentionsByTopic).length;
  const leading = topTrends.at(0);
  const { recentDays, baselineDays } = methodology.windows;

  return (
    <article className={styles.sheet}>
      <header className={styles.masthead}>
        <h2>Market intelligence report</h2>
        <span>{period(start, end)}</span>
      </header>
      <section className={styles.summary}>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h3>Executive summary</h3>
            <ProviderIndicator provider={insight.provider} model={insight.model} />
          </div>
          <p className={styles.headline}>{briefText(insight, payload.headline)}</p>
          <p>{briefText(insight, payload.summary)}</p>
          <p>{briefText(insight, payload.momentumExplanation)}</p>
          {payload.fallbackReason && <p className="text-warning">{payload.fallbackReason}</p>}
        </div>
        <aside className={styles.coverage}>
          <h3>Period activity</h3>
          <dl>
            <div>
              <dt>Mentions</dt>
              <dd>{volume.toLocaleString("en-US")}</dd>
            </div>
            <div>
              <dt>Active topics</dt>
              <dd>
                {count} of {report.topicCount}
              </dd>
            </div>
            <div>
              <dt>Highest score</dt>
              <dd>{leading ? formatScore(leading.trendScore) : "—"}</dd>
            </div>
          </dl>
          <OriginSummaryText origins={origins} />
          <p>
            The period filters activity and evidence. Scores compare the latest {recentDays} days with the
            prior {baselineDays} days. The summary covers the full dataset.
          </p>
        </aside>
      </section>

      <section>
        <h3>Ranked trends</h3>
        {topTrends.length ? (
          <div
            role="region"
            aria-label="Report ranked trends"
            tabIndex={0}
            className={`table-scroll ${styles.table}`}
          >
            <table>
              <caption className="sr-only">
                Active topics ordered by trend score, with volume in the selected period
              </caption>
              <thead>
                <tr>
                  {[
                    "#",
                    "Topic",
                    "Stage",
                    "Score",
                    "Velocity",
                    "Eng. shift",
                    "Confidence",
                    "Period",
                    "Recent / total",
                  ].map((label) => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {topTrends.map((topic, i) => (
                  <tr key={topic.id}>
                    <td>{i + 1}</td>
                    <th scope="row">
                      <Link href={`/trends/${topic.id}`}>{topic.name}</Link>
                    </th>
                    <td>
                      <LifecycleIndicator stage={topic.lifecycle} />
                    </td>
                    <td>
                      <div className={styles.score}>
                        <span>
                          <i style={{ width: `${topic.trendScore}%` }} />
                        </span>
                        {formatScore(topic.trendScore)}
                      </div>
                    </td>
                    <td className={topic.growthVelocity > 0 ? "text-signal" : "text-stage-declining"}>
                      {formatSignedPct(topic.growthVelocity)}
                    </td>
                    <td>{formatSignedPct(topic.engagementVelocity)}</td>
                    <td>{Math.round(topic.confidence)}%</td>
                    <td>{mentionsByTopic[topic.id]}</td>
                    <td>
                      {topic.recentMentions} / {topic.mentionCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No posts were published in this period.</p>
        )}
      </section>

      {report.actionableInsights.length > 0 && (
        <section className={styles.actions}>
          <h3>Recommended actions</h3>
          <ul>
            {report.actionableInsights.map(({ topicName, priority, recommendation }, i) => (
              <li key={topTrends[i].id}>
                <div>
                  <Link href={`/trends/${topTrends[i].id}`}>{topicName}</Link>
                  <span data-priority={priority}>
                    {priority === "Watch" ? priority : `${priority} priority`}
                  </span>
                </div>
                <p>
                  {recommendation.replace(
                    "platform(s)",
                    topTrends[i].platformCount === 1 ? "platform" : "platforms",
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {report.evidence.length > 0 && (
        <section>
          <h3>Supporting evidence</h3>
          <div className={styles.sources}>
            {report.evidence.map(({ topicName, topicId, posts }) => (
              <div key={topicId}>
                <h4>
                  <Link href={`/trends/${topicId}`}>{topicName}</Link>
                </h4>
                <ul>
                  {posts.map((post) => (
                    <li key={post.dedupKey}>
                      {post.origin !== "simulated" && post.sourceUrl ? (
                        <a href={post.sourceUrl} rel="noopener noreferrer" target="_blank">
                          {post.title} <ArrowUpRight className="inline" size={13} aria-hidden />
                        </a>
                      ) : (
                        post.title
                      )}
                      <p>
                        {platformLabel(post.platform)} · {originLabel(post.origin).toUpperCase()} ·{" "}
                        {formatCompact(post.metrics.likes)} likes · {post.publishedAt.slice(0, 10)}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={styles.method}>
        <h3>Scoring methodology</h3>
        <dl>
          {(Object.keys(labels) as Array<keyof typeof labels>).map((key) => (
            <div key={key}>
              <dt>{labels[key]}</dt>
              <dd>{Math.round(methodology.weights[key] * 100)}%</dd>
            </div>
          ))}
        </dl>
        <p>{methodology.formulaSummary}</p>
        <ul>
          {methodology.safeguards.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <footer>
        <span>TrendRadar</span>
        <span>Prepared {formatDateTimeUtc(report.generatedAt)}</span>
      </footer>
    </article>
  );
}

export default function ReportsPage() {
  const [range, setRange] = useState("30d");
  const [report, setReport] = useState<IntelligenceReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const active = useRef<AbortController | null>(null);

  const loadReport = useCallback(async (next: string, announce = true) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setRange(next);
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/reports?range=${encodeURIComponent(next)}&format=json`, {
        cache: "no-store",
        signal: controller.signal,
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(result.error || "Could not prepare the report.");
      setReport(result);
      if (announce) setNotice("Report updated");
    } catch (err) {
      if (!controller.signal.aborted)
        setError(err instanceof Error ? err.message : "Could not prepare the report.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Reports · TrendRadar";
    const timer = window.setTimeout(() => void loadReport("30d", false), 0);
    return () => {
      window.clearTimeout(timer);
      active.current?.abort();
    };
  }, [loadReport]);

  useEffect(() => {
    const handler = () => void loadReport(range);
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [range, loadReport]);

  return (
    <div className="space-y-5">
      <header className="page-head print-hide">
        <div>
          <h1>Reports</h1>
          <p>Review market activity and share the findings.</p>
        </div>
        <div className={styles.controls}>
          <Select
            label="Report range"
            hideLabel
            value={range}
            onValueChange={(value) => void loadReport(value)}
            options={[
              { value: "7d", label: "Last 7 days" },
              { value: "14d", label: "Last 14 days" },
              { value: "30d", label: "Last 30 days" },
              { value: "all", label: "Full dataset" },
            ]}
          />
          <Button size="sm" variant="ghost" onClick={() => void loadReport(range)} loading={loading}>
            <RefreshCw size={14} aria-hidden /> Refresh
          </Button>
          <a href="/api/reports?format=csv" download onClick={() => setNotice("Requested all trends as CSV")}>
            <Download size={14} aria-hidden /> Export CSV (all)
          </a>
          <Button
            size="sm"
            variant="primary"
            disabled={loading || !report || Boolean(error)}
            onClick={() => window.print()}
          >
            <Printer size={14} aria-hidden /> Print / Save PDF
          </Button>
        </div>
      </header>
      {error && <ErrorBanner message={error} onRetry={() => void loadReport(range)} />}
      <div aria-live="polite" className="sr-only print-hide">
        {notice}
      </div>
      {loading ? (
        <LoadingRows rows={8} label="Preparing report" />
      ) : (
        !error && report && <ReportSheet report={report} />
      )}
    </div>
  );
}
