"use client";

import type {
  AlertSeverity,
  CollectionRun,
  DataOrigin,
  LifecycleStage,
  OriginCounts,
  QualityFlags,
  ResolvedAIProvider,
} from "@/lib/types";

export function LifecycleBadge({ stage }: { stage: LifecycleStage }) {
  const styles: Record<LifecycleStage, string> = {
    Accelerating:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
    Emerging:
      "border-sky-500/35 bg-sky-500/10 text-sky-300",
    Established:
      "border-zinc-700 bg-zinc-800/70 text-zinc-300",
    Declining:
      "border-rose-500/30 bg-rose-500/10 text-rose-300",
  };
  const dot: Record<LifecycleStage, string> = {
    Accelerating: "bg-emerald-400",
    Emerging: "bg-sky-400",
    Established: "bg-zinc-400",
    Declining: "bg-rose-400",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium tracking-tight ${styles[stage]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot[stage]}`} aria-hidden="true" />
      {stage}
    </span>
  );
}

export function OriginBadge({
  origin,
  compact = false,
}: {
  origin: DataOrigin;
  compact?: boolean;
}) {
  const styles: Record<DataOrigin, string> = {
    live: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
    imported: "border-sky-500/35 bg-sky-500/10 text-sky-300",
    simulated: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  };
  const labels: Record<DataOrigin, string> = {
    live: "LIVE",
    imported: "IMPORTED",
    simulated: compact ? "SIM" : "SIMULATED",
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wider ${styles[origin]}`}
    >
      {labels[origin]}
    </span>
  );
}

export function OriginMixPills({ origins }: { origins: OriginCounts }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {origins.live > 0 && <OriginBadge origin="live" compact />}
      {origins.imported > 0 && <OriginBadge origin="imported" compact />}
      {origins.simulated > 0 && <OriginBadge origin="simulated" compact />}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  const styles: Record<AlertSeverity, string> = {
    critical: "border-rose-500/35 bg-rose-500/10 text-rose-300",
    warning: "border-amber-500/35 bg-amber-500/10 text-amber-300",
    info: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${styles[severity]}`}
    >
      {severity}
    </span>
  );
}

export function RunStatusBadge({ status }: { status: CollectionRun["status"] }) {
  const styles: Record<CollectionRun["status"], string> = {
    success: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
    partial: "border-amber-500/35 bg-amber-500/10 text-amber-300",
    skipped: "border-zinc-700 bg-zinc-800/70 text-zinc-400",
    error: "border-rose-500/35 bg-rose-500/10 text-rose-300",
    unsupported: "border-zinc-700/80 bg-zinc-900 text-zinc-500",
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export function ProviderBadge({
  provider,
  model,
}: {
  provider: ResolvedAIProvider;
  model?: string;
}) {
  const styles: Record<ResolvedAIProvider, string> = {
    gemini: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
    openai: "border-sky-500/35 bg-sky-500/10 text-sky-300",
    "rule-based": "border-zinc-700 bg-zinc-800/80 text-zinc-300",
  };
  const label =
    provider === "gemini"
      ? "Gemini API"
      : provider === "openai"
        ? "OpenAI API"
        : "Rule-Based Mode";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] ${styles[provider]}`}
    >
      <span>{label}</span>
      {model && provider !== "rule-based" && (
        <span className="text-[10px] opacity-75">· {model}</span>
      )}
    </span>
  );
}

export function QualityFlagPills({ flags }: { flags: QualityFlags }) {
  const items: Array<{ label: string; tone: string }> = [];
  if (flags.lowSampleSize) {
    items.push({
      label: "Low sample",
      tone: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    });
  }
  if (flags.spikeDecayDetected) {
    items.push({
      label: "Spike decay",
      tone: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    });
  }
  if (flags.outlierWinsorizedCount > 0) {
    items.push({
      label: `${flags.outlierWinsorizedCount} outlier capped`,
      tone: "border-zinc-700 bg-zinc-800/70 text-zinc-300",
    });
  }
  if (flags.zeroBaselineSmoothed && !flags.lowSampleSize) {
    items.push({
      label: "Zero baseline smoothed",
      tone: "border-zinc-700 bg-zinc-800/70 text-zinc-400",
    });
  }
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {items.map((item) => (
        <span
          key={item.label}
          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${item.tone}`}
        >
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function ScoreBar({
  score,
  compact = false,
}: {
  score: number;
  compact?: boolean;
}) {
  const pct = Math.min(100, Math.max(0, score));
  const fill =
    pct >= 62
      ? "bg-emerald-500"
      : pct >= 42
        ? "bg-sky-500/90"
        : pct >= 28
          ? "bg-zinc-400"
          : "bg-zinc-600";
  return (
    <div className={`flex items-center gap-2 ${compact ? "w-24" : "w-32"}`}>
      <span className="w-8 text-right font-mono text-xs font-semibold tabular-nums text-zinc-100">
        {score.toFixed(1)}
      </span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-zinc-800">
        <div
          className={`h-full rounded-sm transition-[width] duration-300 ${fill}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
