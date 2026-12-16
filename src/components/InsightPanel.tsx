"use client";

import {
  AlertTriangle,
  ExternalLink,
  Lightbulb,
  PenTool,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { formatCompact, formatShortDate, platformLabel } from "@/lib/format";
import type { AIInsightRecord } from "@/lib/types";
import { OriginBadge, ProviderBadge } from "./Badges";

interface InsightPanelProps {
  insight: AIInsightRecord;
  title?: string;
  compact?: boolean;
  regenerating?: boolean;
  onRegenerate?: () => void;
}

export function InsightPanel({
  insight,
  title = "Intelligence Brief",
  compact = false,
  regenerating = false,
  onRegenerate,
}: InsightPanelProps) {
  const { payload } = insight;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-medium text-zinc-100">{title}</h2>
            <ProviderBadge provider={insight.provider} model={insight.model} />
          </div>
          <p className="text-[11px] text-zinc-500">{payload.groundingNote}</p>
        </div>
        {onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            disabled={regenerating}
            className="print-hide inline-flex items-center gap-1.5 rounded border border-line-strong bg-shell px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-surface-hover disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {regenerating ? "Synthesizing..." : "Regenerate"}
          </button>
        )}
      </div>

      {payload.fallbackReason && (
        <div className="flex items-start gap-2 rounded border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{payload.fallbackReason}</span>
        </div>
      )}

      <div className="space-y-2 rounded border border-line bg-shell/70 p-3.5 print-surface">
        <p className="text-sm font-medium leading-snug text-zinc-100">
          {payload.headline}
        </p>
        <p className="text-xs leading-relaxed text-zinc-300 print-muted">
          {payload.summary}
        </p>
        {!compact && (
          <p className="border-t border-line pt-2 text-xs leading-relaxed text-zinc-400 print-muted">
            <span className="font-medium text-zinc-200">Momentum mechanics: </span>
            {payload.momentumExplanation}
          </p>
        )}
      </div>

      {!compact && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="rounded border border-line bg-surface p-3.5 print-surface print-break-inside-avoid">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-emerald-300">
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              <h3>Business Opportunities</h3>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-zinc-300 print-muted">
              {payload.opportunities.map((item, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-mono text-[10px] text-zinc-500">0{i + 1}</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded border border-line bg-surface p-3.5 print-surface print-break-inside-avoid">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-sky-300">
              <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
              <h3>Content Recommendations</h3>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-zinc-300 print-muted">
              {payload.contentRecommendations.map((item, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-mono text-[10px] text-zinc-500">0{i + 1}</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded border border-line bg-surface p-3.5 print-surface print-break-inside-avoid">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <h3>Risks & Uncertainty</h3>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-zinc-300 print-muted">
              {payload.risks.map((item, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-mono text-[10px] text-zinc-500">0{i + 1}</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {!compact && payload.citations.length > 0 && (
        <div className="rounded border border-line bg-shell/50 p-3 print-surface print-break-inside-avoid">
          <h3 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-zinc-500">
            Grounded Source Citations ({payload.citations.length})
          </h3>
          <ul className="divide-y divide-line">
            {payload.citations.map((cite) => (
              <li
                key={`${cite.platform}:${cite.postId}`}
                className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <OriginBadge origin={cite.origin} compact />
                  <span className="font-mono text-[11px] text-zinc-500">
                    {platformLabel(cite.platform)}
                  </span>
                  <span className="truncate text-zinc-300">{cite.title}</span>
                </div>
                <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] text-zinc-500 tabular-nums">
                  <span>eng {formatCompact(cite.engagementScore)}</span>
                  <span>{formatShortDate(cite.publishedAt)}</span>
                  {cite.sourceUrl && (
                    <a
                      href={cite.sourceUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                    >
                      Source
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
