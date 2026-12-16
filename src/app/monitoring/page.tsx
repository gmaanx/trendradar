"use client";

import {
  ArrowUpRight,
  Download,
  RefreshCw,
  Search,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/arc/button/button";
import {
  Dialog,
  DialogContent,
} from "@/components/arc/dialog/dialog";
import { Select } from "@/components/arc/select/select";
import { DATA_CHANGED_EVENT, notifyDataChanged } from "@/components/AppShell";
import {
  OriginIndicator,
  RunStatusIndicator,
} from "@/components/Indicators";
import { EmptyState, ErrorBanner, LoadingRows } from "@/components/States";
import {
  formatCompact,
  formatDateTimeUtc,
  formatTimeShortUtc,
  platformLabel,
} from "@/lib/format";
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
    document.title = "Social monitoring · TrendRadar";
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
      setError(
        err instanceof Error ? err.message : "Failed to load monitoring data",
      );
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
        .join(", ");
      setSyncMessage(
        `Sync finished (${summary}). ${json.totalInserted ?? 0} inserted, ${json.totalDeduplicated ?? 0} deduplicated.`,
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
  const supportedAdapters = (sources?.adapters ?? []).filter((a) => a.supported);
  const stubAdapters = (sources?.adapters ?? []).filter((a) => !a.supported);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium tracking-[-0.02em] text-ink">
            Social monitoring
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            Adapter health, ingestion logs, and normalized incoming records
            {sources?.lastSync && (
              <>
                {" · "}last sync{" "}
                <span className="font-mono text-ink-secondary">
                  {formatDateTimeUtc(sources.lastSync.finishedAt)}
                </span>{" "}
                ({sources.lastSync.source})
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setCsvOpen(true)}>
            <Upload className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            Import CSV
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={syncing}
            onClick={() => void handleManualSync("all")}
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            Sync live APIs
          </Button>
        </div>
      </div>

      {syncMessage && (
        <div
          role="status"
          className="rounded-[8px] border border-line bg-surface px-4 py-2.5 text-xs text-ink-secondary"
        >
          {syncMessage}
        </div>
      )}

      {/* UIArc Dialog for CSV import */}
      <Dialog open={csvOpen} onOpenChange={setCsvOpen}>
        <DialogContent
          title="Import historical CSV"
          description="Records are normalized, deduplicated by platform:post_id and content hash, tagged Imported, and clustered automatically."
          className="tr-dialog-wide"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="csv-file-input"
                className="inline-flex cursor-pointer items-center gap-2 rounded-[8px] border border-dashed border-line-strong bg-surface px-3 py-2 text-xs text-ink-secondary transition-colors hover:border-signal hover:text-ink"
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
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

              <a
                href="/api/collect/csv/template"
                download
                className="inline-flex items-center gap-1.5 text-xs font-medium text-signal hover:underline"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                Download sample template
              </a>
            </div>

            <form onSubmit={handleCsvPasteSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="csv-paste-area"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Or paste CSV rows
                </label>
                <textarea
                  id="csv-paste-area"
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="platform,post_id,title,content,author,topic,published_at,likes,comments,shares,views,source_url"
                  className="tr-textarea font-mono text-[11px]"
                />
              </div>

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
                  onClick={() => setCsvOpen(false)}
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
                  Ingest rows
                </Button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {loading && !sources ? (
        <LoadingRows rows={7} label="Loading source telemetry" />
      ) : (
        <>
          {/* Compact operational adapter health ledger (replaces 7 boxy cards) */}
          {sources && (
            <section className="border-t border-line pt-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-medium text-ink">Source adapters</h2>
                <span className="text-xs text-ink-muted">
                  Live counts reflect verified API rows only; simulated records remain isolated under Demo
                </span>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Source adapter health table"
                className="table-scroll"
              >
                <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                  <caption className="sr-only">
                    Status of live, imported, simulated, and unsupported stub adapters
                  </caption>
                  <thead>
                    <tr className="border-b border-line text-ink-muted">
                      <th scope="col" className="py-2 pr-4 font-medium">Adapter</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Origin</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Status</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Stored</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Last run (UTC)</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Requirements / notes</th>
                      <th scope="col" className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {supportedAdapters.map((adapter) => (
                      <tr key={adapter.id} className="hover:bg-surface">
                        <th scope="row" className="whitespace-nowrap py-2.5 pr-4 font-medium text-ink">
                          {adapter.name}
                        </th>
                        <td className="py-2.5 pr-4">
                          <OriginIndicator origin={adapter.origin} />
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-4">
                          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{
                                backgroundColor: adapter.configured
                                  ? "#58b88f"
                                  : "#c89a64",
                              }}
                              aria-hidden="true"
                            />
                            {adapter.statusLabel}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-4 text-right font-mono tabular-nums text-ink-secondary">
                          {adapter.postCount}{" "}
                          <span className="text-ink-muted">{adapter.origin}</span>
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] tabular-nums text-ink-muted">
                          {formatTimeShortUtc(adapter.lastRunAt)}
                        </td>
                        <td className="max-w-xs truncate py-2.5 pr-4 text-ink-muted">
                          {adapter.requiredEnvVars.length > 0
                            ? adapter.requiredEnvVars.join(", ")
                            : "Built-in, no credentials required"}
                        </td>
                        <td className="whitespace-nowrap py-2.5 text-right">
                          {adapter.origin === "live" ? (
                            <button
                              type="button"
                              onClick={() => void handleManualSync(adapter.id)}
                              disabled={syncing}
                              className="text-xs font-medium text-signal hover:underline disabled:opacity-50"
                            >
                              Run
                            </button>
                          ) : adapter.id === "csv_import" ? (
                            <button
                              type="button"
                              onClick={() => setCsvOpen(true)}
                              className="text-xs font-medium text-signal hover:underline"
                            >
                              Import
                            </button>
                          ) : (
                            <span className="text-ink-muted">Top bar menu</span>
                          )}
                        </td>
                      </tr>
                    ))}

                    {stubAdapters.map((adapter) => (
                      <tr key={adapter.id} className="text-ink-muted opacity-65">
                        <th scope="row" className="whitespace-nowrap py-2 pr-4 font-normal text-ink-secondary">
                          {adapter.name}
                        </th>
                        <td className="py-2 pr-4 text-xs text-ink-muted">
                          Planned
                        </td>
                        <td className="whitespace-nowrap py-2 pr-4">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#4b5663]" aria-hidden="true" />
                            Unsupported stub
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-2 pr-4 text-right font-mono tabular-nums">
                          —
                        </td>
                        <td className="py-2 pr-4 font-mono text-[11px]">—</td>
                        <td className="max-w-xs truncate py-2 pr-4">
                          {adapter.requiredEnvVars.join(", ")} · interface only
                        </td>
                        <td className="py-2 text-right">—</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Operational split: Incoming post feed + Run audit rail */}
          <div className="grid grid-cols-1 gap-8 border-t border-line pt-6 xl:grid-cols-12">
            <section className="min-w-0 space-y-4 xl:col-span-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-medium text-ink">Incoming post feed</h2>
                <span className="font-mono text-xs tabular-nums text-ink-muted">
                  {postsData
                    ? `${postsData.total.toLocaleString("en-US")} matching`
                    : ""}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[160px] flex-1">
                  <label htmlFor="feed-search" className="sr-only">
                    Filter feed by keyword
                  </label>
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                    strokeWidth={1.6}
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
                    placeholder="Filter by keyword"
                    className="tr-input pl-8"
                  />
                </div>
                <div className="w-[128px]">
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
                      { value: "youtube", label: "YouTube" },
                      { value: "reddit", label: "Reddit" },
                      { value: "community", label: "Community" },
                      { value: "csv", label: "CSV" },
                    ]}
                  />
                </div>
                <div className="w-[120px]">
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
                </div>
                <div className="w-[172px]">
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
                      ...(postsData?.topics ?? []).map((t) => ({
                        value: t.id,
                        label: t.name,
                      })),
                    ]}
                  />
                </div>
              </div>

              {!postsData || postsData.items.length === 0 ? (
                <EmptyState
                  title="No posts match these filters"
                  description="Clear active filters, import a CSV file, or advance demo replay from the top bar."
                />
              ) : (
                <>
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label="Incoming post feed"
                    className="table-scroll"
                  >
                    <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                      <caption className="sr-only">Normalized incoming posts</caption>
                      <thead>
                        <tr className="border-b border-line text-ink-muted">
                          <th scope="col" className="py-2 pr-4 font-medium">Post</th>
                          <th scope="col" className="py-2 pr-3 font-medium">Platform</th>
                          <th scope="col" className="py-2 pr-3 font-medium">Origin</th>
                          <th scope="col" className="py-2 pr-3 text-right font-medium">
                            L / C / V
                          </th>
                          <th scope="col" className="py-2 pr-3 font-medium">Published</th>
                          <th scope="col" className="py-2 text-right font-medium">Link</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-subtle">
                        {postsData.items.map((post) => (
                          <tr key={post.dedupKey} className="hover:bg-surface">
                            <th scope="row" className="max-w-sm py-2.5 pr-4 font-normal">
                              <p className="line-clamp-1 font-medium text-ink">
                                {post.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-ink-muted">
                                {post.topicId ? (
                                  <Link
                                    href={`/trends/${post.topicId}`}
                                    className="hover:text-signal hover:underline"
                                  >
                                    {topicNameMap.get(post.topicId) ?? post.topicId}
                                  </Link>
                                ) : (
                                  "Unassigned"
                                )}
                                {post.author ? ` · ${post.author}` : ""}
                              </p>
                            </th>
                            <td className="whitespace-nowrap py-2.5 pr-3 text-ink-secondary">
                              {platformLabel(post.platform)}
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="flex items-center gap-1.5">
                                <OriginIndicator origin={post.origin} />
                                {post.replayBatch > 0 && (
                                  <span className="font-mono text-[11px] text-ink-muted">
                                    R{post.replayBatch}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-3 text-right font-mono text-[11px] tabular-nums text-ink-secondary">
                              {formatCompact(post.metrics.likes)} /{" "}
                              {formatCompact(post.metrics.comments)} /{" "}
                              {formatCompact(post.metrics.views)}
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] tabular-nums text-ink-muted">
                              {formatTimeShortUtc(post.publishedAt)}
                            </td>
                            <td className="whitespace-nowrap py-2.5 text-right">
                              {post.sourceUrl ? (
                                <a
                                  href={post.sourceUrl}
                                  target="_blank"
                                  rel="noreferrer noopener"
                                  className="inline-flex items-center gap-0.5 text-signal hover:underline"
                                >
                                  Open
                                  <ArrowUpRight className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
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

                  <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-ink-muted">
                    <span className="font-mono tabular-nums">
                      {offset + 1}–{Math.min(offset + 25, postsData.total)} of{" "}
                      {postsData.total}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={offset === 0}
                        onClick={() => setOffset((o) => Math.max(0, o - 25))}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={offset + 25 >= postsData.total}
                        onClick={() => setOffset((o) => o + 25)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </section>

            {/* Right audit trail */}
            {sources && (
              <aside className="xl:col-span-4 xl:border-l xl:border-line xl:pl-8">
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <h2 className="text-sm font-medium text-ink">Collection runs</h2>
                  <span className="font-mono text-xs text-ink-muted">
                    ins / dup / rej
                  </span>
                </div>
                <ul className="divide-y divide-line-subtle">
                  {sources.runs.slice(0, 12).map((run) => (
                    <li key={run.id} className="space-y-1 py-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-ink">{run.source}</span>
                        <RunStatusIndicator status={run.status} />
                      </div>
                      <p className="leading-relaxed text-ink-muted">
                        {run.message}
                      </p>
                      <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-ink-muted">
                        <span>{formatTimeShortUtc(run.finishedAt)} UTC</span>
                        <span className="text-ink-secondary">
                          +{run.recordsInserted} / {run.recordsDeduplicated} /{" "}
                          {run.recordsRejected}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </aside>
            )}
          </div>
        </>
      )}
    </div>
  );
}
