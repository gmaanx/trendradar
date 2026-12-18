"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, ChartNoAxesCombined, ChevronDown, Search, X } from "lucide-react";
import Link from "next/link";
import { Fragment, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/arc/button/button";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import {
  LifecycleIndicator,
  MetricDelta,
  OriginCompactTag,
  OriginSummaryText,
  PlatformCoverage,
  QualityNotes,
  ScoreMeter,
  STAGE_COLORS,
} from "@/components/Indicators";
import { Sparkline } from "@/components/Sparkline";
import { EmptyState, ErrorBanner, LoadingRows } from "@/components/States";
import { TopicIcon } from "@/components/TopicIcon";
import { formatCompact, formatScore, platformLabel, rangeToDays } from "@/lib/format";
import type { TopicSummary } from "@/lib/types";
import { Comparison } from "./Comparison";
import { useResearch } from "./useResearch";
import styles from "./rankings.module.css";

const columns = {
  trendScore: "Score",
  growthVelocity: "Velocity",
  confidence: "Confidence",
  mentionCount: "Volume",
  growthAcceleration: "Acceleration",
  engagementVelocity: "Engagement",
  topicNovelty: "Novelty",
} as const;
type SortKey = keyof typeof columns;
const stages = ["all", "Accelerating", "Emerging", "Established", "Declining"] as const;
const ranges = ["7d", "14d", "30d", "all"];
const maxSelected = 4;

function TopicFacts({ topic }: { topic: TopicSummary }) {
  return (
    <dl className={styles.facts}>
      <div>
        <dt>Acceleration</dt>
        <dd>
          <MetricDelta value={topic.growthAcceleration} unit="pts" showIcon={false} />
        </dd>
      </div>
      <div>
        <dt>Engagement shift</dt>
        <dd>
          <MetricDelta value={topic.engagementVelocity} showIcon={false} />
        </dd>
      </div>
      <div>
        <dt>Novelty</dt>
        <dd>{formatScore(topic.topicNovelty)} / 100</dd>
      </div>
      <div>
        <dt>Recent / total</dt>
        <dd>
          {topic.recentMentions} / {topic.mentionCount}
        </dd>
      </div>
      <div>
        <dt>Sources</dt>
        <dd>
          <PlatformCoverage platforms={topic.platforms} />
        </dd>
      </div>
      <div>
        <dt>Data origin</dt>
        <dd>
          <OriginSummaryText origins={topic.origins} />
        </dd>
      </div>
      <div className="col-span-full">
        <dt>Top keywords</dt>
        <dd>
          {topic.keywords
            .slice(0, 5)
            .map((k) => k.term)
            .join(", ") || "None extracted"}
        </dd>
      </div>
    </dl>
  );
}

export default function TrendDiscoveryPage() {
  return (
    <Suspense fallback={<LoadingRows rows={8} label="Loading trend rankings" />}>
      <Rankings />
    </Suspense>
  );
}

function Rankings() {
  const params = useSearchParams();
  return (
    <ResearchWorkspace
      key={params.toString()}
      initialQuery={params.get("q") || ""}
      stage={params.get("lifecycle")}
    />
  );
}

function ResearchWorkspace({ initialQuery, stage }: { initialQuery: string; stage: string | null }) {
  const { data, error, reload } = useResearch<{ items: TopicSummary[] }>("/api/trends?range=all");
  const [q, setQ] = useState(initialQuery);
  const [lifecycle, setLifecycle] = useState(
    stages.find((s) => s.toLowerCase() === stage?.toLowerCase()) ?? "all",
  );
  const [platform, setPlatform] = useState("all");
  const [origin, setOrigin] = useState("all");
  const [sort, setSort] = useState<SortKey>("trendScore");
  const [dir, setDir] = useState<"desc" | "asc">("desc");
  const [range, setRange] = useState("30d");
  const [view, setView] = useState("table");
  const [selection, setSelection] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);

  useEffect(() => {
    document.title = "Trend discovery · TrendRadar";
  }, []);

  // Use one snapshot for filters, stage counts, sparklines and hidden selections.
  const all = data?.items ?? [];
  const days = rangeToDays(range);
  const byId = new Map(all.map((t) => [t.id, t]));
  const selected = selection.map((id) => byId.get(id)).filter((t): t is TopicSummary => !!t);
  const showComparison = comparing && selected.length >= 2;
  const changeMetric =
    sort === "growthAcceleration" || sort === "topicNovelty" || sort === "engagementVelocity"
      ? sort
      : "growthVelocity";
  const platforms = Array.from(
    new Set([
      "youtube",
      "reddit",
      "community",
      "csv",
      ...all.flatMap((t) => t.platforms.map((p) => p.platform)),
    ]),
  ).filter((p) => p !== "all");
  const search = q.trim().toLowerCase();
  const matching = all.filter(
    (topic) =>
      (!search ||
        [topic.name, topic.category, topic.lifecycle, ...topic.keywords.map((k) => k.term)]
          .join(" ")
          .toLowerCase()
          .includes(search)) &&
      (platform === "all" || topic.platforms.some((p) => p.platform === platform)) &&
      (origin === "all" || topic.origins[origin as keyof typeof topic.origins] > 0),
  );
  const hasFilters = !!search || platform !== "all" || origin !== "all" || lifecycle !== "all";
  const items = matching
    .filter((t) => lifecycle === "all" || t.lifecycle === lifecycle)
    .sort(
      (a, b) =>
        (a[sort] - b[sort]) * (dir === "asc" ? 1 : -1) ||
        b.confidence - a.confidence ||
        a.id.localeCompare(b.id),
    );

  function sortBy(column: SortKey) {
    setDir(column === sort && dir === "desc" ? "asc" : "desc");
    setSort(column);
  }
  function resetFilters() {
    setQ("");
    setLifecycle("all");
    setPlatform("all");
    setOrigin("all");
    setSort("trendScore");
    setDir("desc");
    setRange("30d");
  }
  function toggle(id: string) {
    const ids = selected.map((t) => t.id);
    const next = ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
    if (next.length < 2) setComparing(false);
    setSelection(next);
  }

  function checkbox(topic: TopicSummary) {
    const checked = selection.includes(topic.id);
    return (
      <label className={styles.check}>
        <input
          type="checkbox"
          aria-label={`Select ${topic.name} for comparison`}
          checked={checked}
          onChange={() => toggle(topic.id)}
          disabled={!checked && selected.length >= maxSelected}
        />
      </label>
    );
  }

  function sortHeader(column: SortKey, align = "right") {
    const active = sort === column;
    const Icon = active ? (dir === "desc" ? ArrowDown : ArrowUp) : ArrowUpDown;
    return (
      <th
        scope="col"
        aria-sort={active ? (dir === "desc" ? "descending" : "ascending") : "none"}
        className={align === "right" ? "text-right" : "text-left"}
      >
        <button
          onClick={() => sortBy(column)}
          className={`inline-flex items-center gap-1 hover:text-ink ${active ? "text-signal" : ""}`}
        >
          {columns[column]} <Icon size={13} aria-hidden="true" />
        </button>
      </th>
    );
  }

  function trajectory(topic: TopicSummary, width: number) {
    const values = topic.timeseries.slice(-days).map((p) => p.mentions);
    const sum = values.reduce((a, b) => a + b, 0);
    const summary = `${sum} mentions over ${days} days, daily peak ${Math.max(0, ...values)}`;
    return (
      <Tooltip content={summary}>
        <span tabIndex={0} className="inline-flex cursor-help">
          <Sparkline stage={topic.lifecycle} values={values} width={width} height={30} label={summary} />
        </span>
      </Tooltip>
    );
  }

  function topicName(topic: TopicSummary) {
    return (
      <div className="flex min-w-0 items-center gap-3 text-left">
        <TopicIcon category={topic.category} />
        <div className="min-w-0">
          <Link
            href={`/trends/${topic.id}`}
            className="block text-[13px] font-medium text-ink transition-colors hover:text-signal"
          >
            {topic.name}
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
            {topic.category}
            <QualityNotes flags={topic.breakdown.flags} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-5 tabular-nums ${styles.workspace}`}>
      <header className="page-head">
        <div>
          <h1>Trend discovery</h1>
          <p>Search by topic or keyword and compare up to four trends.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            label="Sparkline range"
            value={range}
            onValueChange={setRange}
            options={ranges.map((value) => ({ value, label: value === "all" ? "39d" : value }))}
          />
          <SegmentedControl
            label="Display mode"
            value={view}
            onValueChange={setView}
            options={[
              { value: "table", label: "Table" },
              { value: "grid", label: "Cards" },
            ]}
          />
        </div>
      </header>

      <div className={styles.filters}>
        <label className={styles.search}>
          <span className="sr-only">Search topics</span>
          <Search aria-hidden="true" size={16} />
          <input
            id="trend-search"
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search topics or keywords"
            className="tr-input"
          />
        </label>
        <Select
          label="Platform"
          hideLabel
          value={platform}
          onValueChange={setPlatform}
          options={[
            { value: "all", label: "All platforms" },
            ...platforms.map((value) => ({ value, label: platformLabel(value) })),
          ]}
        />
        <Select
          label="Origin"
          hideLabel
          value={origin}
          onValueChange={setOrigin}
          options={[
            { value: "all", label: "All origins" },
            { value: "live", label: "Live API" },
            { value: "imported", label: "Imported" },
            { value: "simulated", label: "Simulated" },
          ]}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5">
          <Select
            label="Sort by"
            hideLabel
            value={sort}
            onValueChange={(value) => sortBy(value as SortKey)}
            options={Object.entries(columns).map(([value, label]) => ({
              value,
              label: value === "trendScore" ? "Trend score" : label,
            }))}
          />
          <Button
            variant="secondary"
            aria-label={`Sort ${dir === "desc" ? "ascending" : "descending"}`}
            onClick={() => sortBy(sort)}
          >
            {dir === "desc" ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
          </Button>
        </div>
        <Button
          variant={selected.length > 1 ? "primary" : "secondary"}
          disabled={selected.length < 2}
          aria-expanded={showComparison}
          onClick={() => setComparing(!showComparison)}
        >
          <ChartNoAxesCombined size={16} /> {showComparison ? "Hide" : "Compare"}
          {selected.length ? ` (${selected.length})` : ""}
        </Button>
      </div>

      {(selected.length > 0 || hasFilters) && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary" aria-live="polite">
          {hasFilters && (
            <Button size="sm" variant="ghost" onClick={resetFilters}>
              <X size={14} /> Clear filters
            </Button>
          )}
          {origin !== "all" || platform !== "all" ? (
            <span>Metrics include all posts in matching topics.</span>
          ) : null}
          {selected.map((topic) => (
            <button
              key={topic.id}
              onClick={() => toggle(topic.id)}
              aria-label={`Remove ${topic.name} from comparison`}
              className="inline-flex items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5 hover:text-ink"
            >
              {topic.name} <X size={13} />
            </button>
          ))}
          {selected.length === 1 && "Select another topic to compare."}
          {selected.length === maxSelected && "Four topics selected."}
        </div>
      )}

      {showComparison && <Comparison topics={selected} days={days} onClose={() => setComparing(false)} />}

      <section className={`panel ${styles.results}`} aria-label="Research results">
        <div className={styles.tabs} role="group" aria-label="Lifecycle stage">
          {stages.map((value) => (
            <button key={value} onClick={() => setLifecycle(value)} aria-pressed={value === lifecycle}>
              {value !== "all" && (
                <span className="size-1.5 rounded-full" style={{ background: STAGE_COLORS[value] }} />
              )}
              {value === "all" ? "All topics" : value}
              <span className={styles.count}>
                {matching.filter((t) => value === "all" || t.lifecycle === value).length}
              </span>
            </button>
          ))}
        </div>
        {error ? (
          <div className="p-4">
            <ErrorBanner message={error} onRetry={reload} />
          </div>
        ) : !data ? (
          <div className="px-4">
            <LoadingRows rows={8} label="Loading trend rankings" />
          </div>
        ) : !items.length ? (
          <div className="p-4">
            <EmptyState
              title="No matching topics"
              description="Try a different keyword or broaden the platform, origin and stage filters."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
              }
            />
          </div>
        ) : view === "table" ? (
          <div role="region" aria-label="Trend discovery ranking table" className="table-scroll" tabIndex={0}>
            <table className={styles.rankings}>
              <caption className="sr-only">
                Topics ordered by {columns[sort]}. Volume shows total mentions. Expand a row for additional
                metrics.
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="w-10">
                    <span className="sr-only">Compare</span>
                  </th>
                  <th scope="col" className="w-8">
                    #
                  </th>
                  <th scope="col">Topic</th>
                  {sortHeader("trendScore", "left")}
                  <th scope="col">Trend · {days}d</th>
                  {sortHeader(changeMetric)}
                  {sortHeader("confidence")}
                  {sortHeader("mentionCount")}
                  <th scope="col" className={styles.stage}>
                    Lifecycle
                  </th>
                  <th scope="col" className={styles.origin}>
                    Origin
                  </th>
                  <th scope="col" className="w-10">
                    <span className="sr-only">More metrics</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((topic, i) => (
                  <Fragment key={topic.id}>
                    <tr data-selected={selection.includes(topic.id)}>
                      <td>{checkbox(topic)}</td>
                      <td className="text-ink-muted">{i + 1}</td>
                      <th scope="row" className={styles.topic}>
                        {topicName(topic)}
                      </th>
                      <td>
                        <ScoreMeter score={topic.trendScore} stage={topic.lifecycle} />
                      </td>
                      <td>{trajectory(topic, 100)}</td>
                      <td data-metric={columns[changeMetric]} className="text-right">
                        {changeMetric === "topicNovelty" ? (
                          topic.topicNovelty.toFixed(1)
                        ) : (
                          <MetricDelta
                            value={topic[changeMetric]}
                            unit={changeMetric === "growthAcceleration" ? "pts" : "pct"}
                          />
                        )}
                      </td>
                      <td className="text-right">{topic.confidence.toFixed(1)}%</td>
                      <td className="text-right">{formatCompact(topic.mentionCount)}</td>
                      <td className={styles.stage}>
                        <LifecycleIndicator stage={topic.lifecycle} />
                      </td>
                      <td className={styles.origin}>
                        <OriginCompactTag origins={topic.origins} />
                      </td>
                      <td>
                        <button
                          className="flex size-7 items-center justify-center rounded-md text-ink-muted hover:bg-raised hover:text-ink"
                          aria-label={`More metrics for ${topic.name}`}
                          aria-expanded={expanded === topic.id}
                          onClick={() => setExpanded(expanded === topic.id ? null : topic.id)}
                        >
                          <ChevronDown size={16} className={expanded === topic.id ? "rotate-180" : ""} />
                        </button>
                      </td>
                    </tr>
                    {expanded === topic.id && (
                      <tr>
                        <td colSpan={11} className="bg-canvas">
                          <TopicFacts topic={topic} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={styles.cards}>
            {items.map((topic, index) => (
              <article key={topic.id} data-selected={selection.includes(topic.id)}>
                <header className="flex items-center justify-between gap-2">
                  {topicName(topic)}
                  {checkbox(topic)}
                </header>
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                  #{index + 1} <LifecycleIndicator stage={topic.lifecycle} />
                  <span className="ml-auto">
                    <OriginCompactTag origins={topic.origins} />
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <ScoreMeter score={topic.trendScore} stage={topic.lifecycle} />
                  {trajectory(topic, 140)}
                </div>
                <dl className="flex flex-wrap justify-between gap-3 border-t border-line pt-3 text-xs">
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
                    <dt>Volume</dt>
                    <dd>{topic.mentionCount}</dd>
                  </div>
                </dl>
                <details>
                  <summary className="cursor-pointer text-xs text-ink-secondary hover:text-signal">
                    More metrics
                  </summary>
                  <TopicFacts topic={topic} />
                </details>
              </article>
            ))}
          </div>
        )}
        {data && items.length > 0 && (
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3.5 text-xs text-ink-muted">
            <span role="status">
              Showing {items.length} of {all.length} topics
            </span>
            <span>Trend lines show daily mentions. Volume counts all mentions.</span>
          </footer>
        )}
      </section>
    </div>
  );
}
