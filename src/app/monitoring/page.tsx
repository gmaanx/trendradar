"use client";

import {
  ArrowUpRight,
  Download,
  Database,
  FileSpreadsheet,
  MessageSquareText,
  Users,
  History,
  ChevronRight,
  ThumbsUp,
  Eye,
  RefreshCw,
  Search,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/arc/dialog/dialog";
import { Select } from "@/components/arc/select/select";
import { DATA_CHANGED_EVENT, notifyDataChanged } from "@/components/AppShell";
import { OriginIndicator, InfoHint, RunStatusIndicator } from "@/components/Indicators";
import { EmptyState, ErrorBanner, LoadingRows } from "@/components/States";
import { formatCompact, formatDateTimeUtc, formatTimeShortUtc, platformLabel } from "@/lib/format";
import type { AdapterStatus, CollectionRun, NormalizedPost, ReplayState } from "@/lib/types";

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

function SourceMark({ source }: { source: string }) {
  const size = 21;
  if (source === "youtube") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <rect x="1" y="4" width="22" height="16" rx="5" fill="#f04954" />
        <path d="M10 8.5v7l6-3.5z" fill="white" />
      </svg>
    );
  }
  if (source === "reddit") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="#fa6436" />
        <path d="M12 10l1.3-5 4 .8" fill="none" stroke="white" strokeWidth="1.2" />
        <g fill="white">
          <circle cx="17.6" cy="6" r="1.4" />
          <circle cx="5" cy="11" r="2.1" />
          <circle cx="19" cy="11" r="2.1" />
          <ellipse cx="12" cy="13.4" rx="8" ry="5.2" />
        </g>
        <circle cx="9" cy="12.5" r="1.1" fill="#fa6436" />
        <circle cx="15" cy="12.5" r="1.1" fill="#fa6436" />
        <path d="M9.5 15.5q2.5 1.5 5 0" fill="none" stroke="#fa6436" strokeLinecap="round" />
      </svg>
    );
  }
  const Icon = source === "community" ? Users : source.startsWith("csv") ? FileSpreadsheet : Database;
  return (
    <Icon
      size={size}
      strokeWidth={1.7}
      className={source.startsWith("csv") ? "text-signal" : "text-info"}
      aria-hidden="true"
    />
  );
}

function sourceName(source: string) {
  if (source === "csv_import") return "CSV import";
  if (source === "demo_seed") return "Demo baseline";
  if (source === "demo_replay") return "Demo replay";
  return platformLabel(source);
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

  const [syncError, setSyncError] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [importing, setImporting] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Social monitoring · TrendRadar";
  }, []);

  const loadId = useRef(0);
  const cancelPending = useCallback(() => {
    loadId.current += 1;
  }, []);
  const loadAll = useCallback(async () => {
    const id = ++loadId.current;
    setError(null);
    setLoading(true);
    const params = new URLSearchParams({
      q,
      platform,
      origin,
      topic,
      limit: "25",
      offset: String(offset),
    });
    try {
      const [sourcesRes, postsRes] = await Promise.all([
        fetch("/api/sources", { cache: "no-store" }),
        fetch(`/api/posts?${params}`, { cache: "no-store" }),
      ]);
      const [sourcesJson, postsJson] = await Promise.all([sourcesRes.json(), postsRes.json()]);
      if (!sourcesRes.ok) throw new Error(sourcesJson.error || "Could not load sources.");
      if (!postsRes.ok) throw new Error(postsJson.error || "Could not load posts.");
      if (id !== loadId.current) return;
      setSources(sourcesJson);
      setPostsData(postsJson);
      if (offset && offset >= postsJson.total) setOffset(0);
    } catch (err) {
      if (id === loadId.current)
        setError(err instanceof Error ? err.message : "Could not load monitoring data.");
    } finally {
      if (id === loadId.current) setLoading(false);
    }
  }, [q, platform, origin, topic, offset]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadAll(), q ? 170 : 0);
    const handler = () => void loadAll();
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => {
      cancelPending();
      window.clearTimeout(timer);
      window.removeEventListener(DATA_CHANGED_EVENT, handler);
    };
  }, [cancelPending, loadAll, q]);

  const handleManualSync = async (adapter = "all") => {
    setSyncing(true);
    setSyncMessage(null);
    setSyncError(false);
    try {
      const res = await fetch("/api/collect/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adapter }),
      });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || "Sync failed. Try again.");
      const runs: CollectionRun[] = json.runs ?? [];
      const summary = runs.map((r) => `${sourceName(r.source)} ${r.status}`).join(", ");
      setSyncError(runs.some((r) => r.status === "error"));
      setSyncMessage(
        `${summary}. ${json.totalInserted ?? 0} inserted, ${json.totalDeduplicated ?? 0} duplicates. ` +
          (runs.some((r) => r.status === "skipped")
            ? "Check missing credentials in Settings."
            : "See collection history for details."),
      );
      notifyDataChanged();
    } catch (err) {
      setSyncError(true);
      setSyncMessage(err instanceof Error ? err.message : "Sync failed. Try again.");
    } finally {
      setSyncing(false);
    }
  };

  const handleImport = async (file?: File) => {
    if (!file && !csvText.trim()) return;
    setImporting(true);
    setImportFeedback(null);
    setIssues([]);
    try {
      const form = new FormData();
      if (file) form.append("file", file);
      const res = await fetch("/api/collect/csv", {
        method: "POST",
        headers: file ? undefined : { "Content-Type": "application/json" },
        body: file ? form : JSON.stringify({ csv: csvText, filename: "pasted-import.csv" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Invalid CSV file.");
      setImportFeedback(json.run?.message || "CSV imported.");
      const errors: { row: number; reason: string }[] = json.parseErrors ?? [];
      setIssues([...errors.map((e) => `Row ${e.row} · ${e.reason}`), ...(json.rejectionReasons ?? [])]);
      if (!file && json.run?.recordsInserted) setCsvText("");
      setOffset(0);
      notifyDataChanged();
    } catch (err) {
      setIssues([err instanceof Error ? err.message : "Import failed. Try again."]);
    } finally {
      setImporting(false);
    }
  };

  const clearFilters = () => {
    setQ("");
    setPlatform("all");
    setOrigin("all");
    setTopic("all");
    setOffset(0);
  };
  const filtered = !!q || platform !== "all" || origin !== "all" || topic !== "all";
  const openImport = (open: boolean) => {
    if (importing) return;
    setIssues([]);
    setImportFeedback(null);
    setCsvOpen(open);
  };
  const topicNameMap = new Map((postsData?.topics ?? []).map((t) => [t.id, t.name]));
  const supported = (sources?.adapters ?? []).filter((a) => a.supported);
  const unsupported = (sources?.adapters ?? []).filter((a) => !a.supported);

  return (
    <div className="space-y-5">
      <Dialog open={csvOpen} onOpenChange={openImport}>
        <div className="page-head">
          <div>
            <h1>Social monitoring</h1>
            <p>
              {sources?.lastSync
                ? `Last collection · ${sourceName(sources.lastSync.source)} · ${formatDateTimeUtc(sources.lastSync.finishedAt)}`
                : "Monitor connections and inspect collected posts."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <DialogTrigger asChild>
              <Button variant="secondary" size="md" disabled={syncing}>
                <Upload size={15} aria-hidden="true" /> Import CSV
              </Button>
            </DialogTrigger>
            <Button variant="primary" size="md" loading={syncing} onClick={() => void handleManualSync()}>
              <RefreshCw size={15} aria-hidden="true" /> Sync live APIs
            </Button>
          </div>
        </div>
        <DialogContent
          title="Import historical CSV"
          description="Choose a file to import immediately or paste rows below. We label records IMPORTED and skip duplicates."
          className="tr-dialog-wide"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="csv-file-input"
                className="inline-flex cursor-pointer focus-within:outline-2 focus-within:outline-signal items-center gap-2 rounded-[8px] border border-dashed border-line-strong bg-surface px-3 py-2 text-xs text-ink-secondary transition-colors hover:border-signal hover:text-ink"
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                <span>Choose .csv file (max 2 MB)</span>
                <input
                  id="csv-file-input"
                  type="file"
                  disabled={importing}
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleImport(file);
                    e.target.value = "";
                  }}
                />
              </label>

              <a
                href="/api/collect/csv/template"
                download
                className="inline-flex items-center gap-1.5 text-xs font-medium text-signal hover:underline"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                Download sample template
              </a>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleImport();
              }}
              className="space-y-3"
            >
              <div>
                <label
                  htmlFor="csv-paste-area"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Or paste CSV rows
                </label>
                <textarea
                  id="csv-paste-area"
                  disabled={importing}
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="platform,post_id,title,content,author,topic,published_at,likes,comments,shares,views,source_url"
                  className="tr-textarea font-mono text-[11px]"
                />
              </div>

              {issues.length > 0 && (
                <ul role="alert" className="space-y-1 text-xs text-warning [overflow-wrap:anywhere]">
                  {issues.slice(0, 5).map((issue, i) => (
                    <li key={i}>{issue}</li>
                  ))}
                  {issues.length > 5 && <li>{issues.length - 5} additional issues</li>}
                </ul>
              )}
              {importFeedback && (
                <p role="status" className="text-xs text-ink-secondary">
                  {importFeedback}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={importing}
                  onClick={() => openImport(false)}
                >
                  Close
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={importing}
                  disabled={!csvText.trim()}
                >
                  Import rows
                </Button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      {syncMessage &&
        (syncError ? (
          <ErrorBanner message={syncMessage} />
        ) : (
          <p role="status" className="text-[13px] text-ink-secondary">
            {syncMessage}
          </p>
        ))}
      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {loading && !sources ? (
        <LoadingRows rows={7} label="Loading sources" />
      ) : sources && postsData ? (
        <>
          <section className="panel">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-4 sm:px-5">
              <h2 className="panel-title">Data sources</h2>
              <Link
                href="/settings#sources"
                className="inline-flex items-center gap-1 text-xs text-ink-secondary hover:text-signal"
              >
                Configure queries <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <ul className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4">
              {supported.map((adapter) => (
                <li
                  key={adapter.id}
                  className="min-w-0 p-4 max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:items-center max-sm:gap-x-2 max-sm:gap-y-2 sm:odd:border-r sm:odd:border-line sm:[&:nth-child(n+3)]:border-t sm:[&:nth-child(n+3)]:border-line xl:border-r xl:border-line xl:p-5 xl:last:border-r-0 xl:[&:nth-child(n+3)]:border-t-0"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <SourceMark source={adapter.id} />
                    <h3 className="text-sm font-medium text-ink">
                      {adapter.id === "demo_replay" ? "Demo dataset" : sourceName(adapter.id)}
                    </h3>
                    <InfoHint
                      label={`About ${adapter.name}`}
                      text={`${adapter.name}. ${adapter.description} ${adapter.requiredEnvVars.length ? "Requires " + adapter.requiredEnvVars.join(", ") : "No credentials required."}`}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs sm:mt-3">
                    <span className={adapter.configured ? "text-signal" : "text-warning"}>
                      {adapter.statusLabel}
                    </span>
                    <span className="text-ink-muted">·</span>
                    <span className="text-ink-secondary tabular-nums">
                      {adapter.postCount.toLocaleString("en-US")} {adapter.origin.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs max-sm:col-start-2 max-sm:row-start-1 max-sm:row-span-2 max-sm:flex-col-reverse max-sm:items-end sm:mt-3">
                    <span className="text-ink-muted">
                      {adapter.lastRunAt ? `${formatTimeShortUtc(adapter.lastRunAt)} UTC` : "No runs yet"}
                    </span>
                    {adapter.origin === "live" ? (
                      <button
                        type="button"
                        className="py-1 font-medium text-signal hover:underline disabled:opacity-50"
                        aria-label={`Sync ${sourceName(adapter.id)}`}
                        disabled={syncing}
                        onClick={() => void handleManualSync(adapter.id)}
                      >
                        Sync
                      </button>
                    ) : adapter.origin === "imported" ? (
                      <button
                        type="button"
                        className="py-1 font-medium text-signal hover:underline"
                        onClick={() => openImport(true)}
                      >
                        Import
                      </button>
                    ) : (
                      <Link className="py-1 font-medium text-signal hover:underline" href="/settings#demo">
                        Replay
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <details className="group border-t border-line px-4 text-xs text-ink-muted sm:px-5">
              <summary className="flex cursor-pointer list-none items-center gap-2 py-3 hover:text-ink">
                <ChevronRight
                  className="transition-transform group-open:rotate-90"
                  size={14}
                  aria-hidden="true"
                />
                Unsupported integrations ({unsupported.map((a) => platformLabel(a.id)).join(", ")})
              </summary>
              <ul className="space-y-1.5 pb-4">
                {unsupported.map((a) => (
                  <li key={a.id}>
                    {a.name} · Interface only · {a.requiredEnvVars.join(", ")}
                  </li>
                ))}
              </ul>
            </details>
          </section>

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(280px,27%)]">
            <section className="panel min-w-0">
              <div className="p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="panel-title">
                    Collected posts{" "}
                    <span className="ml-1.5 text-sm font-normal text-ink-muted tabular-nums" role="status">
                      {loading ? "Updating…" : postsData.total.toLocaleString("en-US")}
                    </span>
                  </h2>
                  {filtered && (
                    <button
                      type="button"
                      className="text-xs font-medium text-signal hover:underline"
                      onClick={clearFilters}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[minmax(140px,1fr)_128px_120px_minmax(145px,0.8fr)]">
                  <div className="relative">
                    <label htmlFor="feed-search" className="sr-only">
                      Filter feed by keyword
                    </label>
                    <Search
                      className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-muted"
                      size={15}
                      aria-hidden="true"
                    />
                    <input
                      id="feed-search"
                      type="search"
                      value={q}
                      placeholder="Search posts"
                      className="tr-input pl-8"
                      onChange={(e) => {
                        setQ(e.target.value);
                        setOffset(0);
                      }}
                    />
                  </div>
                  <Select
                    label="Platform"
                    hideLabel
                    value={platform}
                    onValueChange={(v) => {
                      setPlatform(v);
                      setOffset(0);
                    }}
                    options={[
                      { value: "all", label: "All platforms" },
                      ...["youtube", "reddit", "community", "csv", "x", "tiktok", "instagram"].map(
                        (value) => ({ value, label: platformLabel(value) }),
                      ),
                    ]}
                  />
                  <Select
                    label="Origin"
                    hideLabel
                    value={origin}
                    onValueChange={(v) => {
                      setOrigin(v);
                      setOffset(0);
                    }}
                    options={[
                      { value: "all", label: "All origins" },
                      { value: "live", label: "Live" },
                      { value: "imported", label: "Imported" },
                      { value: "simulated", label: "Simulated" },
                    ]}
                  />
                  <Select
                    label="Topic"
                    hideLabel
                    value={topic}
                    onValueChange={(v) => {
                      setTopic(v);
                      setOffset(0);
                    }}
                    options={[
                      { value: "all", label: "All topics" },
                      ...postsData.topics.map((t) => ({ value: t.id, label: t.name })),
                    ]}
                  />
                </div>
              </div>
              {!postsData.items.length ? (
                <div className="p-4">
                  <EmptyState
                    title="No matching posts"
                    description="Try another filter, import a CSV or advance the demo."
                  />
                </div>
              ) : (
                <>
                  <ul
                    className="divide-y divide-line border-t border-line"
                    aria-label="Collected posts"
                    aria-busy={loading}
                  >
                    {postsData.items.map((post) => (
                      <li
                        key={post.dedupKey}
                        className="flex items-start gap-3 px-4 py-4 hover:bg-surface-hover sm:px-5"
                      >
                        <div className="shrink-0">
                          <SourceMark source={post.platform} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                            <span className="font-medium text-ink-secondary">
                              {platformLabel(post.platform)}
                            </span>
                            <OriginIndicator origin={post.origin} />
                            {post.replayBatch > 0 && <span>Replay {post.replayBatch}</span>}
                            {post.author && <span>{post.author}</span>}
                            <time dateTime={post.publishedAt} className="sm:ml-auto">
                              {formatTimeShortUtc(post.publishedAt)} UTC
                            </time>
                          </div>
                          <details className="group mt-1.5">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-ink hover:text-signal">
                              {post.title || post.content}
                              <ChevronRight
                                size={14}
                                aria-hidden="true"
                                className="shrink-0 text-ink-muted transition-transform group-open:rotate-90"
                              />
                            </summary>
                            <p className="my-2 text-[13px] leading-relaxed text-ink-secondary">
                              {post.content}
                            </p>
                            <p className="text-xs text-ink-muted">
                              Shares {formatCompact(post.metrics.shares)} · Engagement{" "}
                              {formatCompact(post.engagementScore)}
                            </p>
                          </details>
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
                            {post.topicId ? (
                              <Link
                                className="mr-auto text-info hover:underline"
                                href={`/trends/${post.topicId}`}
                              >
                                {topicNameMap.get(post.topicId) ?? post.topicId}
                              </Link>
                            ) : (
                              <span className="mr-auto">Unassigned</span>
                            )}
                            <span className="inline-flex items-center gap-1" title="Likes">
                              <ThumbsUp size={13} aria-label="Likes" /> {formatCompact(post.metrics.likes)}
                            </span>
                            <span className="inline-flex items-center gap-1" title="Comments">
                              <MessageSquareText size={13} aria-label="Comments" />{" "}
                              {formatCompact(post.metrics.comments)}
                            </span>
                            <span className="inline-flex items-center gap-1" title="Views">
                              <Eye size={14} aria-label="Views" /> {formatCompact(post.metrics.views)}
                            </span>
                            {post.sourceUrl && (
                              <a
                                className="inline-flex items-center gap-1 text-signal hover:underline"
                                href={post.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Source <ArrowUpRight size={13} aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-4 text-xs text-ink-muted">
                    <span>
                      {offset + 1}–{Math.min(offset + 25, postsData.total)} of {postsData.total}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={loading || offset === 0}
                        onClick={() => setOffset((o) => Math.max(0, o - 25))}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={loading || offset + 25 >= postsData.total}
                        onClick={() => setOffset((o) => o + 25)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </section>

            <aside className="panel max-xl:row-start-1">
              <div className="flex items-center gap-2 border-b border-line p-4 sm:px-5">
                <History size={17} className="text-ink-secondary" aria-hidden="true" />
                <h2 className="panel-title">Collection history</h2>
              </div>
              <ol className="max-h-60 divide-y divide-line overflow-y-auto xl:max-h-[70vh]">
                {sources.runs.map((run) => (
                  <li key={run.id} className="space-y-2 p-4 text-xs sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-medium">{sourceName(run.source)}</span>
                      <RunStatusIndicator status={run.status} />
                    </div>
                    <p className="text-ink-muted">
                      {formatDateTimeUtc(run.finishedAt)} · {run.origin.toUpperCase()}
                    </p>
                    <dl className="flex flex-wrap justify-between gap-1 py-1">
                      {(
                        [
                          ["Inserted", run.recordsInserted],
                          ["Duplicates", run.recordsDeduplicated],
                          ["Rejected", run.recordsRejected],
                        ] as const
                      ).map(([label, count]) => (
                        <div key={label}>
                          <dt className="text-ink-muted">{label}</dt>
                          <dd className="mt-0.5 text-sm font-medium">{count}</dd>
                        </div>
                      ))}
                    </dl>
                    <details open={run.status !== "success"}>
                      <summary className="cursor-pointer text-ink-secondary hover:text-signal">
                        Run details
                      </summary>
                      <p className="mt-2 leading-relaxed text-ink-muted">{run.message}</p>
                    </details>
                  </li>
                ))}
              </ol>
              {!sources.runs.length && <p className="p-4 text-xs text-ink-muted">No collection runs yet.</p>}
            </aside>
          </div>
        </>
      ) : null}
    </div>
  );
}
