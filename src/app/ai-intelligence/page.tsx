"use client";

import { ArrowUpRight, Info } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import {
  LifecycleBadge,
  OriginMixPills,
  ProviderBadge,
  QualityFlagPills,
} from "@/components/Badges";
import { InsightPanel } from "@/components/InsightPanel";
import { ErrorBanner, LoadingPanel } from "@/components/States";
import { formatSignedPct } from "@/lib/format";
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
  const [selectedId, setSelectedId] = useState<string>("");
  const [data, setData] = useState<AIResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [regenScope, setRegenScope] = useState<"executive" | "topic" | null>(null);

  useEffect(() => {
    document.title = "AI Intelligence | TrendRadar";
  }, []);

  const loadInsights = useCallback(async (topicId?: string) => {
    setError(null);
    try {
      const target = topicId ?? selectedId;
      const params = new URLSearchParams({ scope: "topic" });
      if (target) params.set("topicId", target);
      const res = await fetch(`/api/ai/insights?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load AI insights");
      const typed = json as AIResponse;
      setData(typed);
      if (!target && typed.topics[0]) {
        setSelectedId(typed.topics[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load AI insights");
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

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

  const handleSelectTopic = (id: string) => {
    setSelectedId(id);
  };

  const handleRegenerate = async (scope: "executive" | "topic") => {
    setRegenScope(scope);
    try {
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          topicId: scope === "topic" ? selectedId : undefined,
          forceRefresh: true,
        }),
      });
      if (res.ok) await loadInsights();
    } finally {
      setRegenScope(null);
    }
  };

  const selectedTopic = data?.topics.find((t) => t.id === selectedId) ?? data?.topics[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            AI Intelligence Studio
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Grounded executive and topic-level synthesis backed strictly by computed metrics and stored source posts
          </p>
        </div>
        {data && (
          <ProviderBadge
            provider={data.aiStatus.activeProvider}
            model={data.aiStatus.activeModel}
          />
        )}
      </div>

      {data && data.aiStatus.activeProvider === "rule-based" && (
        <div className="flex items-start gap-2.5 rounded-md border border-line-strong bg-surface px-4 py-3 text-xs text-zinc-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <p className="leading-relaxed">
            Running in <strong className="text-zinc-100">Rule-Based Analysis Mode</strong>. No external LLM API key is active (
            <code className="font-mono text-[11px] text-zinc-400">GEMINI_API_KEY</code>:{" "}
            {data.aiStatus.geminiConfigured ? "set" : "not set"},{" "}
            <code className="font-mono text-[11px] text-zinc-400">OPENAI_API_KEY</code>:{" "}
            {data.aiStatus.openaiConfigured ? "set" : "not set"}). Briefs are generated deterministically from real database scores and source citations without fabricating claims or LLM output. Configure keys in{" "}
            <code className="font-mono text-[11px] text-zinc-400">.env.local</code> or switch provider preference in{" "}
            <Link href="/settings" className="text-emerald-400 hover:underline">
              Settings
            </Link>
            .
          </p>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={() => loadInsights()} />}

      {loading && !data ? (
        <LoadingPanel rows={6} />
      ) : data ? (
        <>
          <section className="rounded-md border border-line bg-surface p-4">
            <InsightPanel
              insight={data.executive}
              title="Portfolio Executive Briefing"
              regenerating={regenScope === "executive"}
              onRegenerate={() => handleRegenerate("executive")}
            />
          </section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <aside className="rounded-md border border-line bg-surface xl:col-span-4">
              <div className="border-b border-line px-4 py-3">
                <h2 className="text-sm font-medium text-zinc-100">
                  Select Topic Brief
                </h2>
                <p className="text-xs text-zinc-500">
                  Inspect grounded analysis per cluster
                </p>
              </div>
              <ul className="divide-y divide-line">
                {data.topics.map((topic) => {
                  const active = topic.id === selectedTopic?.id;
                  return (
                    <li key={topic.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectTopic(topic.id)}
                        aria-current={active ? "true" : undefined}
                        className={`w-full px-4 py-3 text-left transition-colors ${
                          active
                            ? "bg-surface-elevated ring-1 ring-inset ring-emerald-500/30"
                            : "hover:bg-surface-hover/70"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-medium text-zinc-100">
                            {topic.name}
                          </span>
                          <span className="font-mono text-xs font-semibold tabular-nums text-emerald-400">
                            {topic.trendScore.toFixed(1)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <LifecycleBadge stage={topic.lifecycle} />
                          <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                            {formatSignedPct(topic.growthVelocity)} · {Math.round(topic.confidence)}% conf
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </aside>

            <section className="space-y-4 rounded-md border border-line bg-surface p-4 xl:col-span-8">
              {selectedTopic && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-zinc-100">
                        {selectedTopic.name}
                      </h2>
                      <LifecycleBadge stage={selectedTopic.lifecycle} />
                      <OriginMixPills origins={selectedTopic.origins} />
                    </div>
                    <QualityFlagPills flags={selectedTopic.flags} />
                  </div>
                  <Link
                    href={`/trends/${selectedTopic.id}`}
                    className="inline-flex items-center gap-1 rounded border border-line-strong bg-shell px-2.5 py-1 text-xs text-zinc-200 hover:bg-surface-hover"
                  >
                    Open full breakdown
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              )}

              {data.topicInsight ? (
                <InsightPanel
                  insight={data.topicInsight}
                  title="Grounded Topic Analysis"
                  regenerating={regenScope === "topic"}
                  onRegenerate={() => handleRegenerate("topic")}
                />
              ) : (
                <p className="py-8 text-center text-xs text-zinc-500">
                  Select a topic to view its intelligence brief.
                </p>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
