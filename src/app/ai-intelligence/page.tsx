"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import {
  LifecycleIndicator,
  MetricDelta,
  OriginSummaryText,
  QualityNotes,
  STAGE_COLORS,
} from "@/components/Indicators";
import { InsightPanel } from "@/components/InsightPanel";
import { ErrorBanner, LoadingRows } from "@/components/States";
import { formatScore } from "@/lib/format";
import type {
  AIInsightRecord,
  AIProviderMode,
  LifecycleStage,
  OriginCounts,
  QualityFlags,
  ResolvedAIProvider,
} from "@/lib/types";

interface TopicOption {
  id: string;
  name: string;
  category: string;
  lifecycle: LifecycleStage;
  trendScore: number;
  confidence: number;
  growthVelocity: number;
  recentMentions: number;
  mentionCount: number;
  origins: OriginCounts;
  flags: QualityFlags;
}

interface AIResponse {
  aiStatus: {
    preferred: AIProviderMode;
    activeProvider: ResolvedAIProvider;
    activeModel: string;
    geminiConfigured: boolean;
    openaiConfigured: boolean;
  };
  executive: AIInsightRecord;
  topicInsight: AIInsightRecord | null;
  topics: TopicOption[];
}

export default function AIIntelligencePage() {
  // "executive" selects the portfolio brief; otherwise holds a topicId
  const [selection, setSelection] = useState<string>("executive");
  const [data, setData] = useState<AIResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [regenScope, setRegenScope] = useState<"executive" | "topic" | null>(null);

  useEffect(() => {
    document.title = "AI intelligence · TrendRadar";
  }, []);

  const loadInsights = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams({ scope: "topic" });
      if (selection !== "executive") params.set("topicId", selection);
      const res = await fetch(`/api/ai/insights?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load AI insights");
      setData(json as AIResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load AI insights");
    } finally {
      setLoading(false);
    }
  }, [selection]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadInsights();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadInsights]);

  useEffect(() => {
    const handler = () => void loadInsights();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [loadInsights]);

  const handleRegenerate = async (scope: "executive" | "topic") => {
    setRegenScope(scope);
    try {
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          topicId: scope === "topic" ? selection : undefined,
          forceRefresh: true,
        }),
      });
      if (res.ok) await loadInsights();
    } finally {
      setRegenScope(null);
    }
  };

  const isExecutive = selection === "executive";
  const selectedTopic = !isExecutive
    ? data?.topics.find((t) => t.id === selection) ?? null
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-xl font-medium tracking-[-0.02em] text-ink">
            AI intelligence
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            Evidence-backed research memos synthesized directly from computed scores and stored source records
          </p>
        </div>
        {data && data.aiStatus.activeProvider === "rule-based" && (
          <Link
            href="/settings"
            className="text-xs font-medium text-ink-secondary transition-colors hover:text-ink hover:underline"
          >
            Configure LLM key
          </Link>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadInsights} />}

      {loading && !data ? (
        <LoadingRows rows={7} label="Loading research briefs" />
      ) : data ? (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left memo index */}
          <aside className="lg:col-span-4 lg:border-r lg:border-line lg:pr-6 xl:col-span-3">
            <nav aria-label="Research briefs index" className="space-y-4">
              <div>
                <p className="mb-1.5 px-2 text-xs font-medium text-ink-muted">
                  Portfolio
                </p>
                <button
                  type="button"
                  onClick={() => setSelection("executive")}
                  aria-current={isExecutive ? "true" : undefined}
                  className={`relative w-full rounded-[6px] px-3 py-2.5 text-left transition-colors ${
                    isExecutive
                      ? "bg-raised text-ink"
                      : "text-ink-secondary hover:bg-surface hover:text-ink"
                  }`}
                >
                  {isExecutive && (
                    <span
                      className="absolute bottom-2 left-0 top-2 w-[2px] rounded-r bg-signal"
                      aria-hidden="true"
                    />
                  )}
                  <p className="text-xs font-medium">Executive briefing</p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    Cross-topic overview across {data.topics.length} clusters
                  </p>
                </button>
              </div>

              <div className="border-t border-line-subtle pt-4">
                <p className="mb-1.5 px-2 text-xs font-medium text-ink-muted">
                  Topic memos ({data.topics.length})
                </p>
                <ul className="space-y-0.5">
                  {data.topics.map((topic) => {
                    const active = selection === topic.id;
                    return (
                      <li key={topic.id}>
                        <button
                          type="button"
                          onClick={() => setSelection(topic.id)}
                          aria-current={active ? "true" : undefined}
                          className={`relative w-full rounded-[6px] px-3 py-2.5 text-left transition-colors ${
                            active
                              ? "bg-raised text-ink"
                              : "text-ink-secondary hover:bg-surface hover:text-ink"
                          }`}
                        >
                          {active && (
                            <span
                              className="absolute bottom-2 left-0 top-2 w-[2px] rounded-r bg-signal"
                              aria-hidden="true"
                            />
                          )}
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-xs font-medium">
                              {topic.name}
                            </span>
                            <span className="shrink-0 font-mono text-xs tabular-nums text-ink">
                              {formatScore(topic.trendScore)}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: STAGE_COLORS[topic.lifecycle] }}
                                aria-hidden="true"
                              />
                              {topic.lifecycle}
                            </span>
                            <span className="font-mono tabular-nums">
                              {Math.round(topic.confidence)}% conf
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </nav>
          </aside>

          {/* Right reading pane */}
          <article className="min-w-0 lg:col-span-8 xl:col-span-9">
            {isExecutive ? (
              <div className="space-y-6">
                {data.aiStatus.activeProvider === "rule-based" && (
                  <p className="max-w-[76ch] text-xs leading-relaxed text-ink-muted">
                    No external LLM key is active (
                    <span className="font-mono">GEMINI_API_KEY</span>:{" "}
                    {data.aiStatus.geminiConfigured ? "set" : "not set"},{" "}
                    <span className="font-mono">OPENAI_API_KEY</span>:{" "}
                    {data.aiStatus.openaiConfigured ? "set" : "not set"}). Briefs are
                    generated deterministically from real database scores and citations
                    without calling a remote model.
                  </p>
                )}

                <InsightPanel
                  insight={data.executive}
                  title="Portfolio executive briefing"
                  regenerating={regenScope === "executive"}
                  onRegenerate={() => void handleRegenerate("executive")}
                />
              </div>
            ) : selectedTopic && data.topicInsight ? (
              <div className="space-y-6">
                <div className="space-y-3 border-b border-line pb-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-ink-muted">
                        <LifecycleIndicator stage={selectedTopic.lifecycle} bordered />
                        <span>{selectedTopic.category}</span>
                        <span>·</span>
                        <OriginSummaryText origins={selectedTopic.origins} />
                      </div>
                      <h2 className="text-xl font-medium tracking-[-0.02em] text-ink">
                        {selectedTopic.name}
                      </h2>
                      <QualityNotes flags={selectedTopic.flags} />
                    </div>
                    <Link
                      href={`/trends/${selectedTopic.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-signal hover:underline"
                    >
                      Open full dossier
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                    </Link>
                  </div>

                  <dl className="flex flex-wrap gap-x-8 gap-y-2 pt-2 text-xs">
                    <div>
                      <dt className="text-ink-muted">Trend score</dt>
                      <dd className="font-mono text-sm font-medium tabular-nums text-ink">
                        {formatScore(selectedTopic.trendScore)} / 100
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Velocity</dt>
                      <dd className="text-sm font-medium">
                        <MetricDelta value={selectedTopic.growthVelocity} unit="pct" />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Confidence</dt>
                      <dd className="font-mono text-sm font-medium tabular-nums text-ink">
                        {selectedTopic.confidence.toFixed(1)}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Volume</dt>
                      <dd className="font-mono text-sm font-medium tabular-nums text-ink-secondary">
                        {selectedTopic.recentMentions} recent / {selectedTopic.mentionCount} total
                      </dd>
                    </div>
                  </dl>
                </div>

                <InsightPanel
                  insight={data.topicInsight}
                  title="Topic research memo"
                  regenerating={regenScope === "topic"}
                  onRegenerate={() => void handleRegenerate("topic")}
                />
              </div>
            ) : (
              <LoadingRows rows={5} label="Loading topic brief" />
            )}
          </article>
        </div>
      ) : null}
    </div>
  );
}
