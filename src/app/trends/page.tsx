"use client";

import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  ArrowUpRight,
  LayoutGrid,
  List,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DATA_CHANGED_EVENT } from "@/components/AppShell";
import {
  LifecycleBadge,
  OriginMixPills,
  QualityFlagPills,
  ScoreBar,
} from "@/components/Badges";
import { Sparkline } from "@/components/Sparkline";
import { EmptyState, ErrorBanner, LoadingPanel } from "@/components/States";
import { formatSignedPct, formatSignedPts, platformLabel } from "@/lib/format";
import type { TopicSummary } from "@/lib/types";

const LIFECYCLES = ["all", "Accelerating", "Emerging", "Established", "Declining"] as const;

export default function TrendDiscoveryPage() {
  const [q, setQ] = useState("");
  const [lifecycle, setLifecycle] = useState<string>("all");
  const [platform, setPlatform] = useState<string>("all");
  const [origin, setOrigin] = useState<string>("all");
  const [sort, setSort] = useState<string>("score");
  const [dir, setDir] = useState<"desc" | "asc">("desc");
  const [range, setRange] = useState<string>("30d");
  const [view, setView] = useState<"grid" | "table">("grid");

  const [items, setItems] = useState<TopicSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Trend Discovery | TrendRadar";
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
    const timer = setTimeout(() => {
      void loadTrends();
    }, 120);
    return () => clearTimeout(timer);
  }, [loadTrends]);

  useEffect(() => {
    const handler = () => void loadTrends();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [loadTrends]);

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
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            Trend Discovery
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Filter, rank, and compare clustered topics across momentum, engagement, and statistical confidence
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex rounded-md border border-line-strong bg-surface p-0.5 text-xs"
            role="group"
            aria-label="Sparkline time range"
          >
            {(["7d", "14d", "30d", "all"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                aria-pressed={range === r}
                className={`rounded px-2.5 py-1 font-mono text-[11px] uppercase ${
                  range === r
                    ? "bg-surface-elevated text-zinc-100"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div
            className="inline-flex rounded-md border border-line-strong bg-surface p-0.5"
            role="group"
            aria-label="Layout view"
          >
            <button
              type="button"
              onClick={() => setView("grid")}
              aria-label="Card grid view"
              aria-pressed={view === "grid"}
              className={`rounded p-1.5 ${
                view === "grid" ? "bg-surface-elevated text-zinc-100" : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setView("table")}
              aria-label="Table view"
              aria-pressed={view === "table"}
              className={`rounded p-1.5 ${
                view === "table" ? "bg-surface-elevated text-zinc-100" : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter toolbar */}
      <section className="space-y-3 rounded-md border border-line bg-surface p-3.5">
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <label htmlFor="trend-search" className="sr-only">
              Search topics or keywords
            </label>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              id="trend-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search topic, category, or keyword..."
              className="w-full rounded-md border border-line-strong bg-shell py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="trend-platform" className="sr-only">
              Platform filter
            </label>
            <select
              id="trend-platform"
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="w-full rounded-md border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="all">All platforms</option>
              <option value="youtube">YouTube</option>
              <option value="reddit">Reddit</option>
              <option value="community">Community</option>
              <option value="csv">CSV Import</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="trend-origin" className="sr-only">
              Data origin filter
            </label>
            <select
              id="trend-origin"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="w-full rounded-md border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="all">All origins</option>
              <option value="live">Live API</option>
              <option value="imported">Imported CSV</option>
              <option value="simulated">Simulated</option>
            </select>
          </div>

          <div className="flex gap-1.5 md:col-span-4">
            <label htmlFor="trend-sort" className="sr-only">
              Sort trends by
            </label>
            <select
              id="trend-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="flex-1 rounded-md border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="score">Sort: Trend Score</option>
              <option value="growth">Sort: Growth Velocity</option>
              <option value="acceleration">Sort: Acceleration</option>
              <option value="engagement">Sort: Engagement Velocity</option>
              <option value="confidence">Sort: Confidence</option>
              <option value="novelty">Sort: Topic Novelty</option>
              <option value="mentions">Sort: Mention Volume</option>
            </select>
            <button
              type="button"
              onClick={() => setDir((d) => (d === "desc" ? "asc" : "desc"))}
              aria-label={`Toggle sort direction, currently ${dir === "desc" ? "descending" : "ascending"}`}
              className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-surface-hover"
            >
              {dir === "desc" ? (
                <ArrowDownWideNarrow className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowUpNarrowWide className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="font-mono text-[10px] uppercase">{dir}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lifecycle stage filter">
            {LIFECYCLES.map((stage) => (
              <button
                key={stage}
                type="button"
                onClick={() => setLifecycle(stage)}
                aria-pressed={lifecycle === stage}
                className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  lifecycle === stage
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                    : "border-line bg-shell text-zinc-400 hover:border-line-strong hover:text-zinc-200"
                }`}
              >
                {stage === "all" ? "All stages" : stage}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            {items.length} topic{items.length === 1 ? "" : "s"} shown
          </span>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={loadTrends} />}

      {loading && items.length === 0 ? (
        <LoadingPanel rows={6} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching trends found"
          description="Try broadening your search keyword or clearing lifecycle, platform, and origin filters."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-surface-hover"
            >
              Reset filters
            </button>
          }
        />
      ) : view === "grid" ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {items.map((topic) => (
            <Link
              key={topic.id}
              href={`/trends/${topic.id}`}
              className="group flex flex-col justify-between rounded-md border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-surface-hover/70"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <LifecycleBadge stage={topic.lifecycle} />
                    <OriginMixPills origins={topic.origins} />
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-xl font-semibold tabular-nums text-zinc-100 group-hover:text-emerald-300">
                      {topic.trendScore.toFixed(1)}
                    </span>
                    <span className="ml-0.5 font-mono text-[10px] text-zinc-500">/100</span>
                  </div>
                </div>

                <div>
                  <h2 className="flex items-center gap-1 text-sm font-semibold text-zinc-100 group-hover:text-emerald-300">
                    <span className="truncate">{topic.name}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                  </h2>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {topic.category} · {topic.platforms.map((p) => platformLabel(p.platform)).join(", ")}
                  </p>
                </div>

                <QualityFlagPills flags={topic.breakdown.flags} />

                <div className="flex items-center justify-between gap-3 rounded border border-line bg-shell/70 px-3 py-2">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                    <div>
                      <span className="text-zinc-500">Velocity</span>
                      <p
                        className={`font-mono font-medium tabular-nums ${
                          topic.growthVelocity >= 20
                            ? "text-emerald-400"
                            : topic.growthVelocity <= -10
                              ? "text-rose-400"
                              : "text-zinc-200"
                        }`}
                      >
                        {formatSignedPct(topic.growthVelocity)}
                      </p>
                    </div>
                    <div>
                      <span className="text-zinc-500">Accel.</span>
                      <p className="font-mono font-medium tabular-nums text-zinc-200">
                        {formatSignedPts(topic.growthAcceleration)}
                      </p>
                    </div>
                    <div>
                      <span className="text-zinc-500">Eng. Vel.</span>
                      <p className="font-mono font-medium tabular-nums text-zinc-200">
                        {formatSignedPct(topic.engagementVelocity)}
                      </p>
                    </div>
                    <div>
                      <span className="text-zinc-500">Conf.</span>
                      <p className="font-mono font-medium tabular-nums text-zinc-200">
                        {Math.round(topic.confidence)}%
                      </p>
                    </div>
                  </div>
                  <Sparkline
                    values={topic.timeseries.map((p) => p.mentions)}
                    stage={topic.lifecycle}
                    width={106}
                    height={40}
                    label={`${topic.name} mention sparkline`}
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-[11px]">
                <div className="flex flex-wrap gap-1">
                  {topic.keywords.slice(0, 3).map((kw) => (
                    <span
                      key={kw.term}
                      className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
                    >
                      {kw.term}
                    </span>
                  ))}
                </div>
                <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                  {topic.recentMentions} recent / {topic.mentionCount} total
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="Filtered trends table"
          className="table-scroll rounded-md border border-line bg-surface"
        >
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <caption className="sr-only">Filtered and sorted trend clusters</caption>
            <thead>
              <tr className="border-b border-line bg-shell/70 text-[11px] font-medium text-zinc-400">
                <th scope="col" className="px-4 py-2.5">Topic</th>
                <th scope="col" className="px-3 py-2.5">Lifecycle</th>
                <th scope="col" className="px-3 py-2.5">Score</th>
                <th scope="col" className="px-3 py-2.5 text-right">Velocity</th>
                <th scope="col" className="px-3 py-2.5 text-right">Accel.</th>
                <th scope="col" className="px-3 py-2.5 text-right">Eng. Vel.</th>
                <th scope="col" className="px-3 py-2.5 text-right">Novelty</th>
                <th scope="col" className="px-3 py-2.5 text-right">Conf.</th>
                <th scope="col" className="px-4 py-2.5 text-right">Mentions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.map((topic) => (
                <tr key={topic.id} className="hover:bg-surface-hover/70">
                  <th scope="row" className="px-4 py-2.5 font-normal">
                    <Link href={`/trends/${topic.id}`} className="font-medium text-zinc-100 hover:text-emerald-300">
                      {topic.name}
                    </Link>
                    <div className="mt-1 flex items-center gap-1.5">
                      <OriginMixPills origins={topic.origins} />
                      <QualityFlagPills flags={topic.breakdown.flags} />
                    </div>
                  </th>
                  <td className="px-3 py-2.5"><LifecycleBadge stage={topic.lifecycle} /></td>
                  <td className="px-3 py-2.5"><ScoreBar score={topic.trendScore} compact /></td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-200">{formatSignedPct(topic.growthVelocity)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-300">{formatSignedPts(topic.growthAcceleration)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-300">{formatSignedPct(topic.engagementVelocity)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-300">{Math.round(topic.topicNovelty)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-200">{Math.round(topic.confidence)}%</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-400">
                    {topic.recentMentions} / {topic.mentionCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
