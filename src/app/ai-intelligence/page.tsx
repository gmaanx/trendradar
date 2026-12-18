"use client";

import { ArrowUpRight, BookOpenText, Settings2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import { Select } from "@/components/arc/select/select";
import {
  LifecycleIndicator,
  MetricDelta,
  OriginSummaryText,
  QualityNotes,
  STAGE_COLORS,
} from "@/components/Indicators";
import { InsightPanel } from "@/components/InsightPanel";
import { ErrorBanner, LoadingRows } from "@/components/States";
import { TopicIcon } from "@/components/TopicIcon";
import { formatScore } from "@/lib/format";
import type { AIInsightRecord, LifecycleStage, TopicSummary } from "@/lib/types";
import styles from "./briefs.module.css";

type TopicOption = Pick<
  TopicSummary,
  | "id"
  | "name"
  | "category"
  | "lifecycle"
  | "trendScore"
  | "confidence"
  | "growthVelocity"
  | "recentMentions"
  | "mentionCount"
  | "origins"
> & { flags: TopicSummary["breakdown"]["flags"] };

interface AIResponse {
  executive: AIInsightRecord;
  topicInsight: AIInsightRecord | null;
  topics: TopicOption[];
}

function StageBreakdown({ topics }: { topics: TopicOption[] }) {
  const stages = (["Accelerating", "Emerging", "Established", "Declining"] as LifecycleStage[]).map(
    (stage) => ({ stage, count: topics.filter((topic) => topic.lifecycle === stage).length }),
  );

  return (
    <figure className={styles.stages} aria-label="All topics by lifecycle stage">
      <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-sm" aria-hidden="true">
        {stages
          .filter(({ count }) => count)
          .map(({ stage, count }) => (
            <div key={stage} style={{ flex: count, backgroundColor: STAGE_COLORS[stage] }} />
          ))}
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {stages.map(({ stage, count }) => (
          <span className="inline-flex items-center gap-1.5 text-xs" key={stage}>
            <LifecycleIndicator stage={stage} />
            <strong className="font-semibold tabular-nums">{count}</strong>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

function TopicStats({ topic }: { topic: TopicOption }) {
  return (
    <div className="space-y-3 text-xs text-ink-secondary">
      <div className="flex flex-wrap items-center gap-3">
        <LifecycleIndicator stage={topic.lifecycle} />
        <span>{topic.category}</span>
        <OriginSummaryText origins={topic.origins} />
        <Link
          className="inline-flex items-center gap-1 text-signal hover:underline"
          href={`/trends/${topic.id}`}
        >
          Open full dossier <ArrowUpRight size={14} aria-hidden />
        </Link>
      </div>
      <dl className={styles.stats}>
        <div>
          <dt>Trend score</dt>
          <dd>{formatScore(topic.trendScore)} / 100</dd>
        </div>
        <div>
          <dt>Velocity</dt>
          <dd>
            <MetricDelta value={topic.growthVelocity} />
          </dd>
        </div>
        <div>
          <dt>Confidence</dt>
          <dd>{topic.confidence.toFixed(1)}%</dd>
        </div>
        <div>
          <dt>Recent / total posts</dt>
          <dd>
            {topic.recentMentions} / {topic.mentionCount}
          </dd>
        </div>
      </dl>
      <QualityNotes flags={topic.flags} />
    </div>
  );
}

export default function AIIntelligencePage() {
  const [selection, setSelection] = useState("");
  const [data, setData] = useState<AIResponse | null>(null);
  const [pending, setPending] = useState<"load" | "regenerate" | null>("load");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const active = useRef<AbortController | null>(null);

  // A slow model response must never replace the brief selected more recently.
  const load = useCallback(async (topicId: string, regenerate = false) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setError(null);
    setNotice("");
    setSelection(topicId);
    setPending(regenerate ? "regenerate" : "load");

    try {
      const scope = topicId ? "topic" : "executive";
      const params = new URLSearchParams({ scope, topicId });
      const response = regenerate
        ? await fetch("/api/ai/insights", {
            method: "POST",
            signal: controller.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ scope, topicId, forceRefresh: true }),
          })
        : await fetch(`/api/ai/insights?${params}`, { cache: "no-store", signal: controller.signal });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(result.error || "Could not prepare this brief.");

      if (regenerate) {
        const field = topicId ? "topicInsight" : "executive";
        setData((previous) => previous && { ...previous, [field]: result.insight });
        setNotice("Brief regenerated");
      } else {
        setData(result);
        if (topicId && !result.topicInsight) {
          setSelection("");
          setNotice("This topic is no longer indexed. Showing the executive brief.");
        }
      }
    } catch (err) {
      if (!controller.signal.aborted)
        setError(err instanceof Error ? err.message : "Could not load the brief.");
    } finally {
      if (!controller.signal.aborted) setPending(null);
    }
  }, []);

  useEffect(() => {
    document.title = "AI Intelligence · TrendRadar";
    const timer = window.setTimeout(() => void load(""), 0);
    return () => {
      window.clearTimeout(timer);
      active.current?.abort();
    };
  }, [load]);

  useEffect(() => {
    const handler = () => void load(selection);
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [selection, load]);

  const topic = data?.topics.find((item) => item.id === selection);
  const insight = selection ? data?.topicInsight : data?.executive;

  return (
    <div className="space-y-5">
      <header className="page-head">
        <div>
          <h1>AI intelligence</h1>
          <p>Read the executive brief or follow a single trend back to its sources.</p>
        </div>
        <Link href="/settings" className={styles.settings}>
          <Settings2 size={15} aria-hidden /> Provider settings
        </Link>
      </header>

      {error && <ErrorBanner message={error} onRetry={() => void load(selection)} />}
      {!data && pending && <LoadingRows rows={7} label="Loading research briefs" />}
      {data && (
        <div className={styles.desk}>
          <nav className={styles.index} aria-label="Research briefs index">
            <div className={styles.compact}>
              <Select
                label="Research brief"
                hideLabel
                value={selection || "@executive"}
                onValueChange={(value) => void load(value === "@executive" ? "" : value)}
                options={[
                  { value: "@executive", label: "Executive brief" },
                  ...data.topics.map(({ name, id }) => ({ value: id, label: name })),
                ]}
              />
            </div>
            <div className={styles.library}>
              <button
                type="button"
                className={styles.entry}
                onClick={() => void load("")}
                aria-current={!selection ? "true" : undefined}
              >
                <BookOpenText size={17} aria-hidden />
                Executive brief
              </button>
              <div className="mt-5 flex justify-between border-b border-line pb-3 text-xs text-ink-muted">
                <span>Topic briefs ({data.topics.length})</span>
                <span>Score</span>
              </div>
              <ul>
                {data.topics.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => void load(item.id)}
                      aria-current={selection === item.id ? "true" : undefined}
                      className={styles.entry}
                    >
                      <TopicIcon category={item.category} />
                      <span className="min-w-0 flex-1">
                        <span className="block">{item.name}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs font-normal text-ink-muted">
                          <span style={{ color: STAGE_COLORS[item.lifecycle] }}>{item.lifecycle}</span>
                          <span>{Math.round(item.confidence)}% confidence</span>
                        </span>
                      </span>
                      <span className="self-start tabular-nums">{formatScore(item.trendScore)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </nav>

          <article className={`panel ${styles.paper}`} aria-busy={Boolean(pending)}>
            {pending === "load" ? (
              <LoadingRows rows={8} label="Preparing brief" />
            ) : insight && (!selection || (topic && insight.topicId === selection)) ? (
              <InsightPanel
                key={selection}
                insight={insight}
                title={topic?.name ?? "Executive brief"}
                regenerating={pending === "regenerate"}
                onRegenerate={() => void load(selection, true)}
                notice={notice}
                overview={topic ? <TopicStats topic={topic} /> : <StageBreakdown topics={data.topics} />}
                topics={data.topics}
              />
            ) : (
              <p className="text-sm text-ink-secondary">Select a brief to see its analysis and sources.</p>
            )}
          </article>
        </div>
      )}
    </div>
  );
}
