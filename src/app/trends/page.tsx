"use client";

import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/arc/button/button";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import {
  LifecycleIndicator,
  MetricDelta,
  OriginCompactTag,
  PlatformCoverage,
  QualityNotes,
  ScoreMeter,
} from "@/components/Indicators";
import { Sparkline } from "@/components/Sparkline";
import { EmptyState, ErrorBanner, LoadingRows } from "@/components/States";
import { formatCompact, formatScore, platformLabel } from "@/lib/format";
import type { TopicSummary } from "@/lib/types";

type SortKey =
  | "score"
  | "growth"
  | "acceleration"
  | "engagement"
  | "confidence"
  | "novelty"
  | "mentions";

function SortHeader({
  label,
  column,
  activeSort,
  dir,
  onSort,
  align = "right",
}: {
  label: string;
  column: SortKey;
  activeSort: SortKey;
  dir: "asc" | "desc";
  onSort: (col: SortKey) => void;
  align?: "left" | "right";
}) {
  const isActive = activeSort === column;
  const Icon = !isActive ? ArrowUpDown : dir === "desc" ? ArrowDown : ArrowUp;
  return (
    <th
      scope="col"
      aria-sort={isActive ? (dir === "desc" ? "descending" : "ascending") : "none"}
      className={`py-2.5 pr-4 font-medium ${align === "right" ? "text-right" : "text-left"}`}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium transition-colors ${
          isActive ? "text-ink" : "text-ink-muted hover:text-ink-secondary"
        }`}
      >
        <span>{label}</span>
        <Icon className="h-3 w-3 shrink-0 opacity-75" strokeWidth={1.6} aria-hidden="true" />
      </button>
    </th>
  );
}

export default function TrendDiscoveryPage() {
  const [q, setQ] = useState("");
  const [lifecycle, setLifecycle] = useState("all");
  const [platform, setPlatform] = useState("all");
  const [origin, setOrigin] = useState("all");
  const [sort, setSort] = useState<SortKey>("score");
  const [dir, setDir] = useState<"desc" | "asc">("desc");
  const [range, setRange] = useState("30d");
  const [view, setView] = useState<"table" | "grid">("table");

  const [items, setItems] = useState<TopicSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Trend discovery · TrendRadar";
  }, []);

  const loadTrends = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams({
        q,
        lifecycle,
        platform,
        origin,
        sort,
        dir,
        range,
      });
      const res = await fetch(`/api/trends?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load trends");
      setItems(json.items as TopicSummary[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load trends");
    } finally {
      setLoading(false);
    }
  }, [q, lifecycle, platform, origin, sort, dir, range]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadTrends();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loadTrends]);

  useEffect(() => {
    const handler = () => void loadTrends();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [loadTrends]);

  const handleSort = (column: SortKey) => {
    if (sort === column) {
      setDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSort(column);
      setDir("desc");
    }
  };

  const hasFilters =
    q.trim() !== "" || lifecycle !== "all" || platform !== "all" || origin !== "all";

  const resetFilters = () => {
    setQ("");
    setLifecycle("all");
    setPlatform("all");
    setOrigin("all");
    setSort("score");
    setDir("desc");
    setRange("30d");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium tracking-[-0.02em] text-ink">
            Trend discovery
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            Compare clustered topics across momentum, engagement shift, novelty, and statistical confidence
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            label="Sparkline range"
            value={range}
            onValueChange={setRange}
            options={[
              { value: "7d", label: "7d" },
              { value: "14d", label: "14d" },
              { value: "30d", label: "30d" },
              { value: "all", label: "All" },
            ]}
          />
          <SegmentedControl
            label="Display mode"
            value={view}
            onValueChange={(v) => setView(v as "table" | "grid")}
            options={[
              { value: "table", label: "Table" },
              { value: "grid", label: "Cards" },
            ]}
          />
        </div>
      </div>

      {/* Inline filter strip */}
      <div className="space-y-3 border-y border-line py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 max-w-sm">
            <label htmlFor="trend-search" className="sr-only">
              Search topics
            </label>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.6}
              aria-hidden="true"
            />
            <input
              id="trend-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search topics or keywords"
              className="tr-input pl-8"
            />
          </div>

          <div className="w-[144px]">
            <Select
              label="Platform"
              hideLabel
              value={platform}
              onValueChange={setPlatform}
              options={[
                { value: "all", label: "All platforms" },
                { value: "youtube", label: "YouTube" },
                { value: "reddit", label: "Reddit" },
                { value: "community", label: "Community" },
                { value: "csv", label: "CSV" },
              ]}
            />
          </div>

          <div className="w-[140px]">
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
          </div>

          <div className="w-[168px]">
            <Select
              label="Sort by"
              hideLabel
              value={sort}
              onValueChange={(v) => setSort(v as SortKey)}
              options={[
                { value: "score", label: "Sort: Trend score" },
                { value: "growth", label: "Sort: Velocity" },
                { value: "acceleration", label: "Sort: Acceleration" },
                { value: "engagement", label: "Sort: Engagement" },
                { value: "confidence", label: "Sort: Confidence" },
                { value: "novelty", label: "Sort: Novelty" },
                { value: "mentions", label: "Sort: Total mentions" },
              ]}
            />
          </div>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Clear filters
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            label="Lifecycle stage"
            value={lifecycle}
            onValueChange={setLifecycle}
            options={[
              { value: "all", label: "All" },
              { value: "Accelerating", label: "Accelerating" },
              { value: "Emerging", label: "Emerging" },
              { value: "Established", label: "Established" },
              { value: "Declining", label: "Declining" },
            ]}
          />
          <span className="font-mono text-xs tabular-nums text-ink-muted">
            {items.length} {items.length === 1 ? "topic" : "topics"}
          </span>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadTrends} />}

      {loading && items.length === 0 ? (
        <LoadingRows rows={8} label="Loading trend rankings" />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching topics"
          description="Broaden your search term or clear active stage, platform, and origin filters."
          action={
            <Button variant="secondary" size="sm" onClick={resetFilters}>
              Reset filters
            </Button>
          }
        />
      ) : view === "table" ? (
        <div
          tabIndex={0}
          role="region"
          aria-label="Trend discovery ranking table"
          className="table-scroll"
        >
          <table className="w-full min-w-[980px] border-collapse text-left text-xs">
            <caption className="sr-only">
              Sortable comparison table of clustered trends
            </caption>
            <thead>
              <tr className="border-b border-line text-xs font-medium text-ink-muted">
                <th scope="col" className="w-8 py-2.5 pr-2 font-medium">
                  #
                </th>
                <th scope="col" className="py-2.5 pr-4 font-medium">
                  Topic
                </th>
                <th scope="col" className="py-2.5 pr-4 font-medium">
                  Stage
                </th>
                <SortHeader
                  label="Score"
                  column="score"
                  activeSort={sort}
                  dir={dir}
                  onSort={handleSort}
                  align="left"
                />
                <SortHeader
                  label="Velocity"
                  column="growth"
                  activeSort={sort}
                  dir={dir}
                  onSort={handleSort}
                />
                <SortHeader
                  label="Accel."
                  column="acceleration"
                  activeSort={sort}
                  dir={dir}
                  onSort={handleSort}
                />
                <SortHeader
                  label="Eng. shift"
                  column="engagement"
                  activeSort={sort}
                  dir={dir}
                  onSort={handleSort}
                />
                <SortHeader
                  label="Novelty"
                  column="novelty"
                  activeSort={sort}
                  dir={dir}
                  onSort={handleSort}
                />
                <SortHeader
                  label="Confidence"
                  column="confidence"
                  activeSort={sort}
                  dir={dir}
                  onSort={handleSort}
                />
                <SortHeader
                  label="Volume"
                  column="mentions"
                  activeSort={sort}
                  dir={dir}
                  onSort={handleSort}
                />
                <th scope="col" className="py-2.5 pr-4 font-medium">
                  Sources
                </th>
                <th scope="col" className="py-2.5 pr-4 font-medium">
                  Origin
                </th>
                <th scope="col" className="py-2.5 text-right font-medium">
                  {range === "all" ? "Full" : range}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle">
              {items.map((topic, index) => (
                <tr
                  key={topic.id}
                  className="group transition-colors hover:bg-surface"
                >
                  <td className="py-3.5 pr-2 font-mono tabular-nums text-ink-muted">
                    {index + 1}
                  </td>
                  <th scope="row" className="max-w-[260px] py-3.5 pr-4 font-normal">
                    <Link href={`/trends/${topic.id}`} className="block space-y-0.5">
                      <span className="inline-flex items-center gap-1 font-medium text-ink group-hover:text-signal">
                        <span>{topic.name}</span>
                        <ArrowUpRight
                          className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                      </span>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-muted">
                        <span>{topic.category}</span>
                        {topic.keywords.slice(0, 2).map((kw) => (
                          <span key={kw.term} className="truncate">
                            · {kw.term}
                          </span>
                        ))}
                        <QualityNotes flags={topic.breakdown.flags} />
                      </div>
                    </Link>
                  </th>
                  <td className="py-3.5 pr-4">
                    <LifecycleIndicator stage={topic.lifecycle} />
                  </td>
                  <td className="py-3.5 pr-4">
                    <ScoreMeter score={topic.trendScore} stage={topic.lifecycle} />
                  </td>
                  <td className="py-3.5 pr-4 text-right">
                    <MetricDelta value={topic.growthVelocity} unit="pct" />
                  </td>
                  <td className="py-3.5 pr-4 text-right">
                    <MetricDelta value={topic.growthAcceleration} unit="pts" showIcon={false} />
                  </td>
                  <td className="py-3.5 pr-4 text-right">
                    <MetricDelta value={topic.engagementVelocity} unit="pct" showIcon={false} />
                  </td>
                  <td className="whitespace-nowrap py-3.5 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                    {Math.round(topic.topicNovelty)}
                  </td>
                  <td className="whitespace-nowrap py-3.5 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                    {Math.round(topic.confidence)}%
                  </td>
                  <td className="whitespace-nowrap py-3.5 pr-4 text-right font-mono tabular-nums text-ink-muted">
                    <span className="text-ink-secondary">{topic.recentMentions}</span>
                    {" / "}
                    {formatCompact(topic.mentionCount)}
                  </td>
                  <td className="py-3.5 pr-4">
                    <PlatformCoverage platforms={topic.platforms} />
                  </td>
                  <td className="py-3.5 pr-4">
                    <OriginCompactTag origins={topic.origins} />
                  </td>
                  <td className="py-3.5">
                    <div className="flex justify-end">
                      <Sparkline
                        values={topic.timeseries.map((p) => p.mentions)}
                        stage={topic.lifecycle}
                        width={76}
                        height={22}
                        label={`${topic.name} trend sparkline`}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((topic, index) => (
            <Link
              key={topic.id}
              href={`/trends/${topic.id}`}
              className="group flex flex-col justify-between gap-4 rounded-[10px] border border-line bg-surface p-5 transition-colors hover:border-line-strong hover:bg-surface-hover"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <span className="font-mono tabular-nums">#{index + 1}</span>
                    <LifecycleIndicator stage={topic.lifecycle} />
                    <span>· {topic.category}</span>
                  </div>
                  <h2 className="text-[15px] font-medium text-ink group-hover:text-signal">
                    {topic.name}
                  </h2>
                  <QualityNotes flags={topic.breakdown.flags} />
                </div>
                <div className="shrink-0 text-right">
                  <span className="font-mono text-2xl font-medium tabular-nums text-ink">
                    {formatScore(topic.trendScore)}
                  </span>
                  <p className="font-mono text-[11px] tabular-nums text-ink-muted">
                    {Math.round(topic.confidence)}% conf
                  </p>
                </div>
              </div>

              <div className="flex items-end justify-between gap-4 border-t border-line-subtle pt-3">
                <dl className="grid grid-cols-3 gap-x-5 gap-y-1 text-xs">
                  <div>
                    <dt className="text-ink-muted">Velocity</dt>
                    <dd>
                      <MetricDelta value={topic.growthVelocity} unit="pct" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Accel.</dt>
                    <dd>
                      <MetricDelta
                        value={topic.growthAcceleration}
                        unit="pts"
                        showIcon={false}
                      />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Volume</dt>
                    <dd className="font-mono tabular-nums text-ink-secondary">
                      {topic.recentMentions} / {topic.mentionCount}
                    </dd>
                  </div>
                </dl>

                <Sparkline
                  values={topic.timeseries.map((p) => p.mentions)}
                  stage={topic.lifecycle}
                  width={108}
                  height={32}
                  label={`${topic.name} trend sparkline`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                <span>
                  {topic.platforms.map((p) => platformLabel(p.platform)).join(", ")}
                </span>
                <OriginCompactTag origins={topic.origins} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
