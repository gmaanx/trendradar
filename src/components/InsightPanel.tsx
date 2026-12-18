"use client";

import { AlertTriangle, ArrowDown, ArrowUpRight, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/arc/button/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs";
import { formatCompact, formatDateTimeUtc, formatShortDate, platformLabel } from "@/lib/format";
import type { AIInsightRecord, TopicSummary } from "@/lib/types";
import { OriginIndicator, ProviderIndicator } from "./Indicators";
import styles from "./InsightPanel.module.css";

interface InsightPanelProps {
  insight: AIInsightRecord;
  title?: string;
  regenerating?: boolean;
  onRegenerate?: () => void;
  showCitations?: boolean;
  notice?: string;
  overview?: ReactNode;
  topics?: Pick<TopicSummary, "name" | "id">[];
}

// Cached briefs can predate the current templates. Keep model prose intact.
export function briefText(insight: AIInsightRecord, value: string) {
  if (insight.provider !== "rule-based") return value;
  return value
    .replace(
      /(\d[\d,]*) ((?:collected |low-volume |topic |recent )?(?:record|topic|cluster|platform|mention))\(s\)/g,
      (_, count, noun) => `${count} ${noun}${count === "1" ? "" : "s"}`,
    )
    .replace(/; (\d+) credible upward topics? active$/, "")
    .replace("verified emerging", "emerging with sufficient volume")
    .replace(
      " were automatically confidence-damped so tiny spikes do not dominate rankings.",
      " received a lower score for limited evidence.",
    )
    .replace(" is emerging early ahead of mainstream volume", " is gaining momentum");
}

export function InsightPanel({
  insight,
  title = "Intelligence brief",
  regenerating = false,
  onRegenerate,
  showCitations = true,
  notice,
  overview,
  topics,
}: InsightPanelProps) {
  const { payload } = insight;
  const sourceId = useId();
  const tabs = [
    { key: "opportunities", title: "Opportunities", items: payload.opportunities },
    { key: "content", title: "Content ideas", items: payload.contentRecommendations },
    { key: "risks", title: "Risks", items: payload.risks },
  ];

  return (
    <div className={styles.brief}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="panel-title">{title}</h2>
          <ProviderIndicator provider={insight.provider} model={insight.model} />
        </div>
        {onRegenerate && (
          <Button
            variant="secondary"
            size="sm"
            loading={regenerating}
            onClick={onRegenerate}
            className="print-hide"
          >
            <RefreshCw size={14} aria-hidden /> Regenerate
          </Button>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
        <time dateTime={insight.generatedAt}>{formatDateTimeUtc(insight.generatedAt)}</time>
        {showCitations && payload.citations.length > 0 && (
          <a href={`#${sourceId}`} className="inline-flex items-center gap-1 text-signal hover:underline">
            {payload.citations.length} source {payload.citations.length === 1 ? "post" : "posts"}{" "}
            <ArrowDown size={13} aria-hidden />
          </a>
        )}
        <span role="status" className="text-signal">
          {notice}
        </span>
      </div>
      {payload.fallbackReason && (
        <div className="mt-4 flex items-start gap-2 text-sm text-warning" role="status">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          {payload.fallbackReason}
        </div>
      )}

      <section className={styles.thesis}>
        <h3>{briefText(insight, payload.headline)}</h3>
        <p>{briefText(insight, payload.summary)}</p>
        {overview}
        <h4>What drives momentum</h4>
        <p>{briefText(insight, payload.momentumExplanation)}</p>
      </section>

      <Tabs defaultValue="opportunities" className={styles.analysis}>
        <TabsList aria-label="Analysis dimensions">
          {tabs.map(({ key, title, items }) => (
            <TabsTrigger value={key} key={key}>
              {title} ({items.length})
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map(({ key, items }) => (
          <TabsContent key={key} value={key}>
            <ul className="divide-y divide-line">
              {items.map((item, i) => {
                const match =
                  insight.provider === "rule-based" && key === "opportunities"
                    ? topics?.find(({ name }) => item.startsWith(`${name} (`))
                    : null;
                const text = briefText(insight, item);
                return (
                  <li key={i} className={styles.recommendation}>
                    {match ? (
                      <p>
                        <Link
                          href={`/trends/${match.id}`}
                          className="font-medium text-ink hover:text-signal hover:underline"
                        >
                          {match.name}
                          <ArrowUpRight size={14} className="ml-1 inline text-signal" aria-hidden />
                        </Link>
                        {text.slice(match.name.length)}
                      </p>
                    ) : (
                      <p>{text}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </TabsContent>
        ))}
      </Tabs>

      {showCitations && (
        <section className="scroll-mt-24 border-t border-line pt-5" id={sourceId} tabIndex={-1}>
          <h3 className="panel-title">Source evidence</h3>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            {insight.provider === "rule-based"
              ? "TrendRadar applies rules to stored scores and source records. No language model wrote this brief."
              : payload.groundingNote}
          </p>
          {!payload.citations.length && (
            <p className="mt-3 text-sm text-ink-secondary">No source posts available.</p>
          )}
          <ol className="mt-2 divide-y divide-line">
            {payload.citations.map((cite, idx) => (
              <li
                key={`${cite.platform}:${cite.postId}`}
                className="flex items-baseline gap-3 py-3 text-[13px]"
              >
                <span className="font-mono text-xs text-ink-muted">[{idx + 1}]</span>
                <div>
                  {cite.sourceUrl && cite.origin !== "simulated" ? (
                    <a
                      href={cite.sourceUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-ink hover:text-signal hover:underline"
                    >
                      {cite.title} <ArrowUpRight size={13} className="inline text-signal" aria-hidden />
                    </a>
                  ) : (
                    cite.title
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                    <span>{platformLabel(cite.platform)}</span>
                    <time dateTime={cite.publishedAt}>{formatShortDate(cite.publishedAt)}</time>
                    <span>{formatCompact(cite.engagementScore)} engagement</span>
                    <OriginIndicator origin={cite.origin} />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
