"use client";

import {
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DATA_CHANGED_EVENT, notifyDataChanged } from "@/components/AppShell";
import { OriginBadge, RunStatusBadge } from "@/components/Badges";
import { EmptyState, ErrorBanner, LoadingPanel } from "@/components/States";
import { formatCompact, formatDateTimeUtc, platformLabel } from "@/lib/format";
import type {
  AdapterStatus,
  CollectionRun,
  NormalizedPost,
  ReplayState,
} from "@/lib/types";

interface SourcesResponse {
  adapters: AdapterStatus[];
  runs: CollectionRun[];
  lastSync: CollectionRun | null;
  replayState: ReplayState;
}

interface PostsResponse {
  items: NormalizedPost[];
  total: number;
  topics: Array<{ id: string; name: string }>;
}

export default function SocialMonitoringPage() {
  const [sources, setSources] = useState<SourcesResponse | null>(null);
  const [postsData, setPostsData] = useState<PostsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [platform, setPlatform] = useState("all");
  const [origin, setOrigin] = useState("all");
  const [topic, setTopic] = useState("all");
  const [offset, setOffset] = useState(0);

  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Social Monitoring | TrendRadar";
  }, []);

  const loadSources = useCallback(async () => {
    const res = await fetch("/api/sources", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load sources");
    setSources(json as SourcesResponse);
  }, []);

  const loadPosts = useCallback(async () => {
    const params = new URLSearchParams({
      q,
      platform,
      origin,
      topic,
      limit: "25",
      offset: String(offset),
    });
    const res = await fetch(`/api/posts?${params.toString()}`, {
      cache: "no-store",
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Failed to load posts");
    setPostsData(json as PostsResponse);
  }, [q, platform, origin, topic, offset]);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      await Promise.all([loadSources(), loadPosts()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load monitoring data");
    } finally {
      setLoading(false);
    }
  }, [loadSources, loadPosts]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  useEffect(() => {
    const handler = () => void loadAll();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [loadAll]);

  const handleManualSync = async (adapter = "all") => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/collect/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adapter }),
      });
      const json = (await res.json()) as {
        runs?: CollectionRun[];
        totalInserted?: number;
        totalDeduplicated?: number;
        error?: string;
      };
      if (!res.ok || json.error) {
        setSyncMessage(`Sync error: ${json.error || "Unexpected failure"}`);
        return;
      }
      const summary = (json.runs ?? [])
        .map((r) => `${platformLabel(r.source)}: ${r.status}`)
        .join(" · ");
      setSyncMessage(
        `Sync completed (${summary}). Inserted ${json.totalInserted ?? 0}, deduplicated ${json.totalDeduplicated ?? 0}. See collection logs below for details.`,
      );
      await loadAll();
      notifyDataChanged();
    } finally {
      setSyncing(false);
    }
  };

  const handleCsvFile = async (file: File) => {
    setImporting(true);
    setImportFeedback(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/collect/csv", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) {
        setImportFeedback(`Import failed: ${json.error || "Invalid CSV"}`);
        return;
      }
      setImportFeedback(json.run?.message || "CSV imported.");
      setCsvText("");
      await loadAll();
      notifyDataChanged();
    } finally {
      setImporting(false);
    }
  };

  const handleCsvPasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) return;
    setImporting(true);
    setImportFeedback(null);
    try {
      const res = await fetch("/api/collect/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: csvText, filename: "pasted-import.csv" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setImportFeedback(`Import failed: ${json.error || "Invalid CSV"}`);
        return;
      }
      setImportFeedback(json.run?.message || "CSV imported.");
      setCsvText("");
      await loadAll();
      notifyDataChanged();
    } finally {
      setImporting(false);
    }
  };

  const topicNameMap = new Map((postsData?.topics ?? []).map((t) => [t.id, t.name]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            Social Monitoring &amp; Ingestion
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Last successful synchronization:{" "}
            <span className="font-mono text-zinc-300">
              {sources?.lastSync
                ? `${formatDateTimeUtc(sources.lastSync.finishedAt)} (${sources.lastSync.source})`
                : "None yet"}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCsvOpen((v) => !v)}
            aria-expanded={csvOpen}
            className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-surface-hover"
          >
            <Upload className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={() => handleManualSync("all")}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {syncing ? "Syncing..." : "Manual Sync (Live APIs)"}
          </button>
        </div>
      </div>

      {syncMessage && (
        <div
          role="status"
          className="rounded-md border border-line-strong bg-surface px-3.5 py-2.5 text-xs text-zinc-200"
        >
          {syncMessage}
        </div>
      )}

      {csvOpen && (
        <section className="space-y-3 rounded-md border border-sky-500/30 bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Import Historical Social CSV
              </h2>
              <p className="text-xs text-zinc-500">
                Imported records are normalized, deduplicated by platform:post_id and content hash, tagged{" "}
                <span className="font-mono text-sky-300">IMPORTED</span>, and immediately clustered.
              </p>
            </div>
            <a
              href="/api/collect/csv/template"
              download
              className="inline-flex items-center gap-1.5 rounded border border-line-strong bg-shell px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-surface-hover"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download sample CSV
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="csv-file-input"
              className="inline-flex cursor-pointer items-center gap-2 rounded border border-dashed border-line-strong bg-shell px-3 py-2 text-xs text-zinc-300 hover:border-sky-500/50"
            >
              <Upload className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span>Choose .csv file (max 2 MB)</span>
              <input
                id="csv-file-input"
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleCsvFile(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          <form onSubmit={handleCsvPasteSubmit} className="space-y-2">
            <label htmlFor="csv-paste-area" className="block text-xs text-zinc-400">
              Or paste CSV rows directly
            </label>
            <textarea
              id="csv-paste-area"
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="platform,post_id,title,content,author,topic,published_at,likes,comments,shares,views,source_url"
              className="w-full rounded-md border border-line-strong bg-shell p-2.5 font-mono text-[11px] text-zinc-200 placeholder:text-zinc-600"
            />
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={importing || !csvText.trim()}
                className="rounded-md border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
              >
                {importing ? "Importing..." : "Ingest CSV rows"}
              </button>
              {importFeedback && (
                <span className="text-xs text-zinc-300">{importFeedback}</span>
              )}
            </div>
          </form>
        </section>
      )}

      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {loading && !sources ? (
        <LoadingPanel rows={5} />
      ) : (
        <>
          {/* Source adapters grid */}
          {sources && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-medium text-zinc-100">
                Modular Source Adapters
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                {sources.adapters.map((adapter) => (
                  <div
                    key={adapter.id}
                    className={`flex flex-col justify-between rounded-md border bg-surface p-3.5 ${
                      adapter.supported ? "border-line" : "border-line/70 opacity-75"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <OriginBadge origin={adapter.origin} />
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                            !adapter.supported
                              ? "border-zinc-800 bg-zinc-900 text-zinc-500"
                              : adapter.configured
                                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                          }`}
                        >
                          {adapter.statusLabel}
                        </span>
                      </div>
                      <h3 className="text-xs font-semibold text-zinc-100">
                        {adapter.name}
                      </h3>
                      <p className="text-[11px] leading-relaxed text-zinc-500">
                        {adapter.description}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-line pt-2 font-mono text-[10px] text-zinc-500">
                      <span>
                        {adapter.postCount}{" "}
                        {adapter.origin === "live"
                          ? "live"
                          : adapter.origin === "imported"
                            ? "imported"
                            : "simulated"}{" "}
                        stored
                      </span>
                      {adapter.supported && adapter.origin === "live" ? (
                        <button
                          type="button"
                          onClick={() => handleManualSync(adapter.id)}
                          disabled={syncing}
                          className="text-emerald-400 hover:underline disabled:opacity-50"
                        >
                          Run adapter
                        </button>
                      ) : !adapter.supported ? (
                        <span>Not implemented</span>
                      ) : (
                        <span>Built-in</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Incoming post feed */}
          <section className="rounded-md border border-line bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div>
                <h2 className="text-sm font-medium text-zinc-100">
                  Incoming Post Feed
                </h2>
                <p className="text-xs text-zinc-500">
                  {postsData ? `${postsData.total.toLocaleString("en-US")} matching normalized records` : "Loading..."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <label htmlFor="feed-search" className="sr-only">
                    Filter feed by keyword
                  </label>
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                    aria-hidden="true"
                  />
                  <input
                    id="feed-search"
                    type="search"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setOffset(0);
                    }}
                    placeholder="Keyword..."
                    className="w-44 rounded border border-line-strong bg-shell py-1 pl-8 pr-2 text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <select
                  aria-label="Filter feed by platform"
                  value={platform}
                  onChange={(e) => {
                    setPlatform(e.target.value);
                    setOffset(0);
                  }}
                  className="rounded border border-line-strong bg-shell px-2 py-1 text-xs text-zinc-200"
                >
                  <option value="all">All platforms</option>
                  <option value="youtube">YouTube</option>
                  <option value="reddit">Reddit</option>
                  <option value="community">Community</option>
                  <option value="csv">CSV</option>
                </select>
                <select
                  aria-label="Filter feed by origin"
                  value={origin}
                  onChange={(e) => {
                    setOrigin(e.target.value);
                    setOffset(0);
                  }}
                  className="rounded border border-line-strong bg-shell px-2 py-1 text-xs text-zinc-200"
                >
                  <option value="all">All origins</option>
                  <option value="live">Live</option>
                  <option value="imported">Imported</option>
                  <option value="simulated">Simulated</option>
                </select>
                <select
                  aria-label="Filter feed by topic"
                  value={topic}
                  onChange={(e) => {
                    setTopic(e.target.value);
                    setOffset(0);
                  }}
                  className="max-w-[180px] rounded border border-line-strong bg-shell px-2 py-1 text-xs text-zinc-200"
                >
                  <option value="all">All topics</option>
                  {(postsData?.topics ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!postsData || postsData.items.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No posts match these filters"
                  description="Clear filters, import a CSV dataset, or advance Demo Replay."
                />
              </div>
            ) : (
              <>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Incoming post feed table"
                  className="table-scroll"
                >
                  <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                    <caption className="sr-only">Normalized incoming social posts</caption>
                    <thead>
                      <tr className="border-b border-line bg-shell/60 text-[11px] font-medium text-zinc-400">
                        <th scope="col" className="px-4 py-2">Content</th>
                        <th scope="col" className="px-3 py-2">Topic</th>
                        <th scope="col" className="px-3 py-2">Platform</th>
                        <th scope="col" className="px-3 py-2">Origin</th>
                        <th scope="col" className="px-3 py-2 text-right">Engagement</th>
                        <th scope="col" className="px-3 py-2">Published</th>
                        <th scope="col" className="px-4 py-2 text-right">Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {postsData.items.map((post) => (
                        <tr key={post.dedupKey} className="hover:bg-surface-hover/60">
                          <th scope="row" className="max-w-md px-4 py-2.5 font-normal">
                            <p className="font-medium text-zinc-200">{post.title}</p>
                            <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500">
                              {post.content}
                            </p>
                          </th>
                          <td className="px-3 py-2.5">
                            {post.topicId ? (
                              <Link
                                href={`/trends/${post.topicId}`}
                                className="text-zinc-300 hover:text-emerald-300 hover:underline"
                              >
                                {topicNameMap.get(post.topicId) ?? post.topicId}
                              </Link>
                            ) : (
                              <span className="text-zinc-600">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-zinc-300">
                            {platformLabel(post.platform)}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1">
                              <OriginBadge origin={post.origin} compact />
                              {post.replayBatch > 0 && (
                                <span className="font-mono text-[10px] text-amber-400/80">
                                  R{post.replayBatch}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-zinc-300">
                            {post.metrics.likes !== null ? `${formatCompact(post.metrics.likes)}L` : "—"} ·{" "}
                            {post.metrics.comments !== null ? `${formatCompact(post.metrics.comments)}C` : "—"} ·{" "}
                            {post.metrics.views !== null ? `${formatCompact(post.metrics.views)}V` : "—"}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-400">
                            {formatDateTimeUtc(post.publishedAt)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {post.sourceUrl ? (
                              <a
                                href={post.sourceUrl}
                                target="_blank"
                                rel="noreferrer noopener"
                                className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                              >
                                Link
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-xs text-zinc-400">
                  <span className="font-mono text-[11px] tabular-nums">
                    Showing {offset + 1}–{Math.min(offset + 25, postsData.total)} of{" "}
                    {postsData.total}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={offset === 0}
                      onClick={() => setOffset((o) => Math.max(0, o - 25))}
                      className="rounded border border-line-strong bg-shell px-2.5 py-1 text-xs text-zinc-200 hover:bg-surface-hover disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={offset + 25 >= postsData.total}
                      onClick={() => setOffset((o) => o + 25)}
                      className="rounded border border-line-strong bg-shell px-2.5 py-1 text-xs text-zinc-200 hover:bg-surface-hover disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Collection run status logs */}
          {sources && (
            <section className="rounded-md border border-line bg-surface">
              <div className="border-b border-line px-4 py-3">
                <h2 className="text-sm font-medium text-zinc-100">
                  Collection Status Logs
                </h2>
                <p className="text-xs text-zinc-500">
                  Audit trail of ingestion runs, deduplication counts, skipped unconfigured adapters, and errors
                </p>
              </div>
              <div
                tabIndex={0}
                role="region"
                aria-label="Collection run logs"
                className="table-scroll"
              >
                <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                  <caption className="sr-only">Collection run history</caption>
                  <thead>
                    <tr className="border-b border-line bg-shell/60 text-[11px] font-medium text-zinc-400">
                      <th scope="col" className="px-4 py-2">Source</th>
                      <th scope="col" className="px-3 py-2">Origin</th>
                      <th scope="col" className="px-3 py-2">Status</th>
                      <th scope="col" className="px-3 py-2 text-right">Ins / Dup / Rej</th>
                      <th scope="col" className="px-3 py-2">Message</th>
                      <th scope="col" className="px-4 py-2 text-right">Finished</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {sources.runs.map((run) => (
                      <tr key={run.id} className="hover:bg-surface-hover/50">
                        <td className="px-4 py-2 font-mono text-[11px] text-zinc-200">
                          {run.source}
                        </td>
                        <td className="px-3 py-2">
                          <OriginBadge origin={run.origin} compact />
                        </td>
                        <td className="px-3 py-2">
                          <RunStatusBadge status={run.status} />
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[11px] tabular-nums text-zinc-300">
                          <span className="text-emerald-400">{run.recordsInserted}</span> /{" "}
                          <span className="text-amber-300">{run.recordsDeduplicated}</span> /{" "}
                          <span className="text-zinc-500">{run.recordsRejected}</span>
                        </td>
                        <td className="max-w-md px-3 py-2 text-[11px] text-zinc-400">
                          {run.message}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-[11px] text-zinc-500">
                          {formatDateTimeUtc(run.finishedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
