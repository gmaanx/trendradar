"use client";

import { ArrowDownRight, ArrowUpRight, Info, Minus } from "lucide-react";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import {
  formatScore,
  formatSignedPct,
  formatSignedPts,
  originLabel,
  platformLabel,
} from "@/lib/format";
import type {
  AlertSeverity,
  CollectionRun,
  DataOrigin,
  LifecycleStage,
  OriginCounts,
  PlatformBreakdownItem,
  QualityFlags,
  ResolvedAIProvider,
} from "@/lib/types";

export const STAGE_COLORS: Record<LifecycleStage, string> = {
  Accelerating: "#52bfb2",
  Emerging: "#7ba8d4",
  Established: "#8d97a2",
  Declining: "#c89a64",
};

export const PLATFORM_COLORS: Record<string, string> = {
  youtube: "#52bfb2",
  reddit: "#7ba8d4",
  community: "#96a0ab",
  csv: "#c89a64",
};

export const ORIGIN_COLORS: Record<DataOrigin, string> = {
  live: "#58b88f",
  imported: "#7ba8d4",
  simulated: "#c89a64",
};

export function LifecycleIndicator({
  stage,
  bordered = false,
}: {
  stage: LifecycleStage;
  bordered?: boolean;
}) {
  return (
    <span
      className={
        bordered
          ? "inline-flex items-center gap-1.5 rounded border border-line bg-muted-fill px-2 py-0.5 text-xs font-medium text-ink"
          : "inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-ink-secondary"
      }
    >
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: STAGE_COLORS[stage] }}
        aria-hidden="true"
      />
      <span>{stage}</span>
    </span>
  );
}

export function OriginIndicator({
  origin,
  count,
}: {
  origin: DataOrigin;
  count?: number;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-ink-secondary">
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: ORIGIN_COLORS[origin] }}
        aria-hidden="true"
      />
      <span>{originLabel(origin)}</span>
      {count !== undefined && (
        <span className="font-mono tabular-nums text-ink-muted">{count}</span>
      )}
    </span>
  );
}

export function OriginSummaryText({ origins }: { origins: OriginCounts }) {
  const parts: Array<{ origin: DataOrigin; count: number }> = [];
  if (origins.live > 0) parts.push({ origin: "live", count: origins.live });
  if (origins.imported > 0) parts.push({ origin: "imported", count: origins.imported });
  if (origins.simulated > 0) parts.push({ origin: "simulated", count: origins.simulated });

  if (parts.length === 0) {
    return <span className="text-xs text-ink-muted">No records</span>;
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2.5 text-xs">
      {parts.map((part) => (
        <OriginIndicator key={part.origin} origin={part.origin} count={part.count} />
      ))}
    </span>
  );
}

export function OriginCompactTag({ origins }: { origins: OriginCounts }) {
  const active: DataOrigin[] = [];
  if (origins.live > 0) active.push("live");
  if (origins.imported > 0) active.push("imported");
  if (origins.simulated > 0) active.push("simulated");

  if (active.length === 0) return null;
  if (active.length === 1) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: ORIGIN_COLORS[active[0]] }}
          aria-hidden="true"
        />
        {originLabel(active[0])}
      </span>
    );
  }
  const detail = [
    origins.live ? `${origins.live} live` : "",
    origins.imported ? `${origins.imported} imported` : "",
    origins.simulated ? `${origins.simulated} simulated` : "",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Tooltip content={`Mixed origins: ${detail}`}>
      <span
        tabIndex={0}
        className="inline-flex cursor-help items-center gap-1 text-xs text-ink-secondary underline decoration-dotted underline-offset-4"
      >
        <span className="inline-flex -space-x-0.5" aria-hidden="true">
          {active.map((o) => (
            <span
              key={o}
              className="h-1.5 w-1.5 rounded-full ring-1 ring-surface"
              style={{ backgroundColor: ORIGIN_COLORS[o] }}
            />
          ))}
        </span>
        Mixed
      </span>
    </Tooltip>
  );
}

export function SeverityIndicator({ severity }: { severity: AlertSeverity }) {
  const map: Record<AlertSeverity, { label: string; color: string }> = {
    critical: { label: "Critical", color: "#d46b6b" },
    warning: { label: "Warning", color: "#c89a64" },
    info: { label: "Note", color: "#7ba8d4" },
  };
  const item = map[severity];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-ink-secondary">
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: item.color }}
        aria-hidden="true"
      />
      <span>{item.label}</span>
    </span>
  );
}

export function RunStatusIndicator({ status }: { status: CollectionRun["status"] }) {
  const map: Record<CollectionRun["status"], { label: string; color: string }> = {
    success: { label: "Success", color: "#58b88f" },
    partial: { label: "Partial", color: "#c89a64" },
    skipped: { label: "Skipped", color: "#76828f" },
    error: { label: "Failed", color: "#d46b6b" },
    unsupported: { label: "Stub", color: "#5a6572" },
  };
  const item = map[status];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-ink-secondary">
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: item.color }}
        aria-hidden="true"
      />
      <span>{item.label}</span>
    </span>
  );
}

export function ProviderIndicator({
  provider,
  model,
}: {
  provider: ResolvedAIProvider;
  model?: string;
}) {
  const label =
    provider === "gemini"
      ? "Gemini"
      : provider === "openai"
        ? "OpenAI"
        : "Rule-based mode";
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-line bg-muted-fill px-2 py-0.5 text-xs text-ink-secondary">
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{
          backgroundColor:
            provider === "rule-based" ? "#8d97a2" : "#52bfb2",
        }}
        aria-hidden="true"
      />
      <span className="font-medium text-ink">{label}</span>
      {model && provider !== "rule-based" && (
        <span className="font-mono text-[11px] text-ink-muted">{model}</span>
      )}
    </span>
  );
}

export function QualityNotes({ flags }: { flags: QualityFlags }) {
  const items: Array<{ label: string; tip: string }> = [];
  if (flags.lowSampleSize) {
    items.push({
      label: "Low sample",
      tip: "Fewer than 5 recent mentions and fewer than 15 total records. Confidence damping keeps tiny signals from dominating rankings.",
    });
  }
  if (flags.spikeDecayDetected) {
    items.push({
      label: "Spike decay",
      tip: "A mid-window burst surged above earlier baseline and then collapsed in the latest sub-window (×0.62 score penalty applied).",
    });
  }
  if (flags.outlierWinsorizedCount > 0) {
    items.push({
      label: `${flags.outlierWinsorizedCount} outlier capped`,
      tip: "Extreme single-post engagement was winsorized at Tukey's upper fence (Q3 + 1.5 × IQR) so one viral post cannot distort velocity.",
    });
  }
  if (flags.zeroBaselineSmoothed && !flags.lowSampleSize) {
    items.push({
      label: "Zero baseline",
      tip: "Historical baseline had 0 mentions. Laplace smoothing (α = 3.0) prevented an artificial infinite percentage growth rate.",
    });
  }
  if (items.length === 0) return null;

  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
      {items.map((item) => (
        <Tooltip key={item.label} content={item.tip}>
          <span
            tabIndex={0}
            className="cursor-help border-b border-dotted border-line-strong text-stage-declining/90"
          >
            {item.label}
          </span>
        </Tooltip>
      ))}
    </span>
  );
}

export function PlatformCoverage({
  platforms,
}: {
  platforms: PlatformBreakdownItem[];
}) {
  const summary = platforms
    .map((p) => `${platformLabel(p.platform)}: ${p.mentions} (${p.sharePct}%)`)
    .join(" · ");

  return (
    <Tooltip content={summary || "No platform records"}>
      <span
        tabIndex={0}
        className="inline-flex cursor-help items-center gap-1.5 text-xs text-ink-secondary"
      >
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          {platforms.map((p) => (
            <span
              key={p.platform}
              className="h-2 w-2 rounded-[2px]"
              style={{ backgroundColor: PLATFORM_COLORS[p.platform] ?? "#8d97a2" }}
            />
          ))}
        </span>
        <span className="font-mono tabular-nums text-ink-muted">
          {platforms.length}
        </span>
      </span>
    </Tooltip>
  );
}

export function ScoreMeter({
  score,
  stage,
}: {
  score: number;
  stage: LifecycleStage;
}) {
  const pct = Math.min(100, Math.max(0, score));
  const fill =
    stage === "Accelerating"
      ? "#52bfb2"
      : stage === "Emerging"
        ? "#7ba8d4"
        : stage === "Declining"
          ? "#c89a64"
          : "#6c7783";

  return (
    <div className="flex w-28 items-center gap-2.5">
      <span className="w-9 text-right font-mono text-xs font-medium tabular-nums text-ink">
        {formatScore(score)}
      </span>
      <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-raised">
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%`, backgroundColor: fill }}
        />
      </div>
    </div>
  );
}

/**
 * Semantic, non-judgmental momentum readout.
 * Strong acceleration uses muted teal; sharp contraction uses warm ochre
 * (not error crimson); moderate movement remains calm neutral ink.
 */
export function MetricDelta({
  value,
  unit = "pct",
  showIcon = true,
  size = "sm",
}: {
  value: number;
  unit?: "pct" | "pts";
  showIcon?: boolean;
  size?: "sm" | "lg";
}) {
  const text = unit === "pct" ? formatSignedPct(value) : formatSignedPts(value);
  const tone =
    unit === "pct"
      ? value >= 100
        ? "text-signal"
        : value <= -20
          ? "text-stage-declining"
          : "text-ink-secondary"
      : value >= 60
        ? "text-signal"
        : value <= -40
          ? "text-stage-declining"
          : "text-ink-secondary";

  const Icon =
    value > 5 ? ArrowUpRight : value < -5 ? ArrowDownRight : Minus;

  const sizeClass =
    size === "lg"
      ? "gap-1 text-xl font-medium tracking-[-0.02em]"
      : "gap-0.5 text-xs";
  const iconClass = size === "lg" ? "h-4 w-4" : "h-3 w-3";

  return (
    <span
      className={`inline-flex items-center justify-end whitespace-nowrap font-mono tabular-nums ${sizeClass} ${tone}`}
    >
      {showIcon && (
        <Icon className={`${iconClass} shrink-0 opacity-80`} strokeWidth={1.6} aria-hidden="true" />
      )}
      <span>{text}</span>
    </span>
  );
}

export function InfoHint({ text, label = "Metric definition" }: { text: string; label?: string }) {
  return (
    <Tooltip content={text}>
      <button
        type="button"
        aria-label={label}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-ink-muted transition-colors hover:text-ink-secondary"
      >
        <Info className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
