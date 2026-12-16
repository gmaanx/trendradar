"use client";

import { AlertTriangle, ArrowUpRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/arc/button/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/arc/tabs/tabs";
import { formatCompact, formatShortDate, platformLabel } from "@/lib/format";
import type { AIInsightRecord } from "@/lib/types";
import { OriginIndicator, ProviderIndicator } from "./Indicators";

interface InsightPanelProps {
  insight: AIInsightRecord;
  title?: string;
  regenerating?: boolean;
  onRegenerate?: () => void;
  showCitations?: boolean;
}

export function InsightPanel({
  insight,
  title = "Intelligence brief",
  regenerating = false,
  onRegenerate,
  showCitations = true,
}: InsightPanelProps) {
  const { payload } = insight;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-medium text-ink">{title}</h2>
            <ProviderIndicator provider={insight.provider} model={insight.model} />
          </div>
          <p className="text-xs text-ink-muted">{payload.groundingNote}</p>
        </div>

        {onRegenerate && (
          <Button
            variant="secondary"
            size="sm"
            loading={regenerating}
            onClick={onRegenerate}
            className="print-hide"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            Regenerate
          </Button>
        )}
      </div>

      {payload.fallbackReason && (
        <div className="flex items-start gap-2 rounded-[8px] border border-warning/35 bg-warning/10 px-3 py-2 text-xs text-ink">
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning"
            strokeWidth={1.6}
            aria-hidden="true"
          />
          <span>{payload.fallbackReason}</span>
        </div>
      )}

      {/* Editorial thesis */}
      <div className="max-w-[76ch] space-y-3">
        <p className="text-[15px] font-medium leading-snug tracking-[-0.01em] text-ink">
          {payload.headline}
        </p>
        <p className="text-[13px] leading-relaxed text-ink-secondary print-muted">
          {payload.summary}
        </p>
        <p className="border-t border-line-subtle pt-3 text-[13px] leading-relaxed text-ink-secondary print-muted">
          <span className="font-medium text-ink">Momentum mechanics — </span>
          {payload.momentumExplanation}
        </p>
      </div>

      {/* Tabbed implications instead of 3 repetitive equal boxes */}
      <div className="max-w-[78ch]">
        <Tabs defaultValue="opportunities">
          <TabsList aria-label="Analysis dimensions">
            <TabsTrigger value="opportunities">
              Opportunities ({payload.opportunities.length})
            </TabsTrigger>
            <TabsTrigger value="content">
              Editorial angles ({payload.contentRecommendations.length})
            </TabsTrigger>
            <TabsTrigger value="risks">
              Risks &amp; caveats ({payload.risks.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="opportunities">
            <ul className="divide-y divide-line-subtle border-y border-line-subtle">
              {payload.opportunities.map((item, i) => (
                <li
                  key={i}
                  className="py-3 text-[13px] leading-relaxed text-ink-secondary"
                >
                  {item}
                </li>
              ))}
            </ul>
          </TabsContent>

          <TabsContent value="content">
            <ul className="divide-y divide-line-subtle border-y border-line-subtle">
              {payload.contentRecommendations.map((item, i) => (
                <li
                  key={i}
                  className="py-3 text-[13px] leading-relaxed text-ink-secondary"
                >
                  {item}
                </li>
              ))}
            </ul>
          </TabsContent>

          <TabsContent value="risks">
            <ul className="divide-y divide-line-subtle border-y border-line-subtle">
              {payload.risks.map((item, i) => (
                <li
                  key={i}
                  className="py-3 text-[13px] leading-relaxed text-ink-secondary"
                >
                  {item}
                </li>
              ))}
            </ul>
          </TabsContent>
        </Tabs>
      </div>

      {showCitations && payload.citations.length > 0 && (
        <div className="border-t border-line pt-4">
          <h3 className="mb-2 text-xs font-medium text-ink-muted">
            Evidence citations ({payload.citations.length})
          </h3>
          <ol className="divide-y divide-line-subtle">
            {payload.citations.map((cite, idx) => (
              <li
                key={`${cite.platform}:${cite.postId}`}
                className="flex flex-wrap items-center justify-between gap-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-baseline gap-2.5">
                  <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                    [{idx + 1}]
                  </span>
                  <span className="truncate text-ink">{cite.title}</span>
                  <span className="hidden shrink-0 text-ink-muted sm:inline">
                    · {platformLabel(cite.platform)}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <OriginIndicator origin={cite.origin} />
                  <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                    {formatCompact(cite.engagementScore)} eng · {formatShortDate(cite.publishedAt)}
                  </span>
                  {cite.sourceUrl && (
                    <a
                      href={cite.sourceUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-0.5 text-signal hover:underline"
                    >
                      Source
                      <ArrowUpRight className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
