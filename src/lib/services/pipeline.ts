import type { DatabaseSync } from "node:sqlite";
import { parseCsvRecords } from "@/lib/collectors/csv";
import {
  generateDemoSeedDataset,
  getDemoReplayBatch,
} from "@/lib/collectors/demo";
import { normalizeRecord } from "@/lib/collectors/normalize";
import { redditAdapter } from "@/lib/collectors/reddit";
import { UNSUPPORTED_ADAPTERS } from "@/lib/collectors/stubs";
import type { RawSourceRecord, SourceAdapter } from "@/lib/collectors/types";
import { youtubeAdapter } from "@/lib/collectors/youtube";
import { getDb, isBootstrapped, markBootstrapped } from "@/lib/db";
import {
  createAlertRule,
  getAlertRules,
  getAllPosts,
  getAllTopics,
  getAppSettings,
  getCollectionRuns,
  getSettingValue,
  insertAlertsIgnoringDuplicates,
  insertPostsWithDedup,
  recordCollectionRun,
  replaceTopicsAndAssignments,
  setSettingValue,
} from "@/lib/db/repository";
import { evaluateAlertRules } from "@/lib/engine/alerts";
import { clusterPosts } from "@/lib/engine/clustering";
import { scoreAllClusters } from "@/lib/engine/scoring";
import {
  type AdapterStatus,
  type AlertEvent,
  type CollectionRun,
  type DataOrigin,
  DEFAULT_REPLAY_STATE,
  DEFAULT_SCORING_WEIGHTS,
  DEFAULT_SOURCE_QUERIES,
  DEFAULT_WINDOW_CONFIG,
  type ReplayDiffItem,
  type ReplayResult,
  type TopicSummary,
} from "@/lib/types";

export const LIVE_ADAPTERS: SourceAdapter[] = [youtubeAdapter, redditAdapter];
export const ALL_ADAPTERS: SourceAdapter[] = [...LIVE_ADAPTERS, ...UNSUPPORTED_ADAPTERS];

export function seedDefaultAlertRules(db: DatabaseSync): void {
  const existing = getAlertRules(db);
  if (existing.length > 0) return;

  createAlertRule(db, {
    name: "High-Momentum Breakout",
    ruleType: "score_threshold",
    threshold: 62,
    minConfidence: 50,
    severity: "critical",
    enabled: true,
  });
  createAlertRule(db, {
    name: "Rapid Velocity Inflection",
    ruleType: "growth_threshold",
    threshold: 140,
    minConfidence: 45,
    severity: "warning",
    enabled: true,
  });
  createAlertRule(db, {
    name: "Emerging Security & Hardware Watch",
    ruleType: "keyword_watch",
    keyword: "mcp",
    threshold: 8,
    minConfidence: 35,
    severity: "info",
    enabled: true,
  });
  createAlertRule(db, {
    name: "Micro-Cooler Radar",
    ruleType: "keyword_watch",
    keyword: "micro-cooler",
    threshold: 4,
    minConfidence: 20,
    severity: "info",
    enabled: true,
  });
}

export function recomputeTrendsAndAlerts(
  db: DatabaseSync,
  epochTag?: string,
): { topics: TopicSummary[]; newAlerts: AlertEvent[] } {
  const settings = getAppSettings(db);
  const posts = getAllPosts(db);
  const clusters = clusterPosts(posts);
  const scored = scoreAllClusters(
    clusters,
    posts,
    settings.scoringWeights,
    settings.windows,
  );

  const assignments: Array<{ dedupKey: string; topicId: string }> = [];
  for (const cluster of clusters) {
    for (const post of cluster.posts) {
      assignments.push({ dedupKey: post.dedupKey, topicId: cluster.id });
    }
  }
  replaceTopicsAndAssignments(db, scored, assignments);

  const rules = getAlertRules(db);
  const tag = epochTag ?? `step-${settings.replayState.currentStep}`;
  const candidates = evaluateAlertRules(rules, scored, tag);
  const newAlerts = insertAlertsIgnoringDuplicates(db, candidates);

  return { topics: scored, newAlerts };
}

export interface IngestSummary {
  run: CollectionRun;
  topics: TopicSummary[];
  newAlerts: AlertEvent[];
  rejectionReasons: string[];
}

export function ingestRecords(
  db: DatabaseSync,
  records: RawSourceRecord[],
  meta: {
    source: string;
    origin: DataOrigin;
    messagePrefix?: string;
    preRejected?: number;
    statusOverride?: CollectionRun["status"];
    epochTag?: string;
  },
): IngestSummary {
  const startedAt = new Date().toISOString();
  const normalized = [];
  const rejectionReasons: string[] = [];

  for (const raw of records) {
    const outcome = normalizeRecord(raw, startedAt);
    if (outcome.post) {
      normalized.push(outcome.post);
    } else {
      rejectionReasons.push(outcome.error ?? "Invalid record");
    }
  }

  const { inserted, deduplicated } = insertPostsWithDedup(db, normalized);
  const rejected = rejectionReasons.length + (meta.preRejected ?? 0);
  const fetched = records.length + (meta.preRejected ?? 0);

  let status: CollectionRun["status"] = meta.statusOverride ?? "success";
  if (!meta.statusOverride && rejected > 0 && inserted > 0) {
    status = "partial";
  } else if (!meta.statusOverride && rejected > 0 && inserted === 0 && deduplicated === 0) {
    status = "error";
  }

  const prefix = meta.messagePrefix ? `${meta.messagePrefix} — ` : "";
  const message = `${prefix}inserted ${inserted}, deduplicated ${deduplicated}, rejected ${rejected} of ${fetched} record(s).`;
  const finishedAt = new Date().toISOString();

  const run = recordCollectionRun(db, {
    source: meta.source,
    origin: meta.origin,
    status,
    recordsFetched: fetched,
    recordsInserted: inserted,
    recordsDeduplicated: deduplicated,
    recordsRejected: rejected,
    message,
    startedAt,
    finishedAt,
  });

  const { topics, newAlerts } =
    inserted > 0
      ? recomputeTrendsAndAlerts(db, meta.epochTag)
      : { topics: getAllTopics(db), newAlerts: [] };

  return { run, topics, newAlerts, rejectionReasons };
}

export function bootstrapDatabase(db: DatabaseSync): void {
  const seededFlag = getSettingValue<boolean>(db, "demo_initialized", false);
  const countRow = db.prepare("SELECT COUNT(*) AS count FROM posts").get() as {
    count: number;
  };
  if (seededFlag || Number(countRow.count) > 0) {
    // Ensure default settings & alert rules exist if DB came from older run.
    seedDefaultAlertRules(db);
    return;
  }

  setSettingValue(db, "scoring_weights", DEFAULT_SCORING_WEIGHTS);
  setSettingValue(db, "windows", DEFAULT_WINDOW_CONFIG);
  setSettingValue(db, "ai_provider", "auto");
  setSettingValue(db, "source_queries", DEFAULT_SOURCE_QUERIES);
  setSettingValue(db, "replay_state", DEFAULT_REPLAY_STATE);
  seedDefaultAlertRules(db);

  const { records, intentionalDuplicates } = generateDemoSeedDataset();
  ingestRecords(db, records, {
    source: "demo_seed",
    origin: "simulated",
    messagePrefix: `Deterministic 36-day simulated baseline seeded (includes ${intentionalDuplicates} intentional duplicate checks)`,
    epochTag: "step-0",
  });

  setSettingValue(db, "demo_initialized", true);
}

export function getReadyDb(): DatabaseSync {
  const db = getDb();
  if (!isBootstrapped()) {
    bootstrapDatabase(db);
    markBootstrapped(true);
  }
  return db;
}

export async function runLiveSync(
  db: DatabaseSync,
  adapterId: string = "all",
): Promise<{ runs: CollectionRun[]; totalInserted: number; totalDeduplicated: number }> {
  const settings = getAppSettings(db);
  const targets =
    adapterId === "all"
      ? LIVE_ADAPTERS
      : ALL_ADAPTERS.filter((adapter) => adapter.meta.id === adapterId);

  const runs: CollectionRun[] = [];
  let totalInserted = 0;
  let totalDeduplicated = 0;

  for (const adapter of targets) {
    const startedAt = new Date().toISOString();
    const result = await adapter.fetch(settings.sourceQueries);

    if (
      result.status === "skipped" ||
      result.status === "error" ||
      result.status === "unsupported"
    ) {
      const run = recordCollectionRun(db, {
        source: adapter.meta.id,
        origin: adapter.meta.origin,
        status: result.status,
        recordsFetched: 0,
        recordsInserted: 0,
        recordsDeduplicated: 0,
        recordsRejected: 0,
        message: result.message,
        startedAt,
        finishedAt: new Date().toISOString(),
      });
      runs.push(run);
      continue;
    }

    const summary = ingestRecords(db, result.records, {
      source: adapter.meta.id,
      origin: adapter.meta.origin,
      messagePrefix: result.message,
      preRejected: result.rejectedCount ?? 0,
      epochTag: `live-${new Date().toISOString().slice(0, 10)}`,
    });
    runs.push(summary.run);
    totalInserted += summary.run.recordsInserted;
    totalDeduplicated += summary.run.recordsDeduplicated;
  }

  return { runs, totalInserted, totalDeduplicated };
}

export function importCsvText(
  db: DatabaseSync,
  csvText: string,
  filename = "upload.csv",
): IngestSummary & { parseErrors: Array<{ row: number; reason: string }> } {
  const parsed = parseCsvRecords(csvText);
  const summary = ingestRecords(db, parsed.records, {
    source: "csv_import",
    origin: "imported",
    messagePrefix: `CSV import (${filename})`,
    preRejected: parsed.errors.length,
    epochTag: `csv-${Date.now().toString(36)}`,
  });
  return { ...summary, parseErrors: parsed.errors };
}

export function advanceDemoReplay(db: DatabaseSync): ReplayResult | { exhausted: true; maxSteps: number } {
  const settings = getAppSettings(db);
  const nextStep = settings.replayState.currentStep + 1;
  const batch = getDemoReplayBatch(nextStep);
  if (!batch) {
    return { exhausted: true, maxSteps: settings.replayState.maxSteps };
  }

  const beforeTopics = getAllTopics(db);
  const beforeMap = new Map(
    beforeTopics.map((t, index) => [
      t.id,
      { rank: index + 1, score: t.trendScore, lifecycle: t.lifecycle },
    ]),
  );

  const summary = ingestRecords(db, batch.records, {
    source: "demo_replay",
    origin: "simulated",
    messagePrefix: batch.label,
    epochTag: `step-${nextStep}`,
  });

  const now = new Date().toISOString();
  setSettingValue(db, "replay_state", {
    currentStep: nextStep,
    maxSteps: settings.replayState.maxSteps,
    lastReplayedAt: now,
  });

  const rankChanges: ReplayDiffItem[] = summary.topics.map((topic, index) => {
    const prev = beforeMap.get(topic.id);
    return {
      topicId: topic.id,
      topicName: topic.name,
      previousRank: prev ? prev.rank : null,
      newRank: index + 1,
      previousScore: prev ? prev.score : null,
      newScore: topic.trendScore,
      previousLifecycle: prev ? prev.lifecycle : null,
      newLifecycle: topic.lifecycle,
    };
  });

  return {
    step: nextStep,
    maxSteps: settings.replayState.maxSteps,
    label: batch.label,
    recordsFetched: summary.run.recordsFetched,
    recordsInserted: summary.run.recordsInserted,
    recordsDeduplicated: summary.run.recordsDeduplicated,
    newAlertsCount: summary.newAlerts.length,
    newAlerts: summary.newAlerts,
    rankChanges,
    finishedAt: now,
  };
}

export function resetDemoDataset(db: DatabaseSync): {
  inserted: number;
  deduplicated: number;
  topicsCount: number;
} {
  db.prepare("DELETE FROM posts WHERE origin = 'simulated'").run();
  db.prepare("DELETE FROM alerts").run();
  db.prepare("DELETE FROM ai_insights").run();
  setSettingValue(db, "replay_state", DEFAULT_REPLAY_STATE);

  const { records, intentionalDuplicates } = generateDemoSeedDataset();
  const summary = ingestRecords(db, records, {
    source: "demo_seed",
    origin: "simulated",
    messagePrefix: `Demo dataset reset to clean 36-day baseline (${intentionalDuplicates} duplicate checks included)`,
    epochTag: "step-0",
  });

  return {
    inserted: summary.run.recordsInserted,
    deduplicated: summary.run.recordsDeduplicated,
    topicsCount: summary.topics.length,
  };
}

export function getAdapterStatuses(db: DatabaseSync): AdapterStatus[] {
  const runs = getCollectionRuns(db, 100);
  const liveRows = db
    .prepare(
      "SELECT platform, COUNT(*) AS count FROM posts WHERE origin = 'live' GROUP BY platform",
    )
    .all() as Array<{ platform: string; count: number }>;
  const liveCounts: Record<string, number> = {};
  for (const row of liveRows) liveCounts[row.platform] = Number(row.count);
  const settings = getAppSettings(db);

  const latestRunFor = (source: string) => runs.find((r) => r.source === source) ?? null;

  const liveAndStubs: AdapterStatus[] = ALL_ADAPTERS.map((adapter) => {
    const configured = adapter.isConfigured();
    const last = latestRunFor(adapter.meta.id);
    return {
      id: adapter.meta.id,
      name: adapter.meta.name,
      origin: adapter.meta.origin,
      supported: adapter.meta.supported,
      configured,
      statusLabel: !adapter.meta.supported
        ? "Unsupported stub"
        : configured
          ? "Configured"
          : "Missing credentials",
      description: adapter.meta.description,
      requiredEnvVars: adapter.meta.requiredEnvVars,
      lastRunAt: last?.finishedAt ?? null,
      lastStatus: last?.status ?? null,
      postCount: liveCounts[adapter.meta.id] ?? 0,
    };
  });

  const csvLast = latestRunFor("csv_import");
  const importedCountRow = db
    .prepare("SELECT COUNT(*) AS count FROM posts WHERE origin = 'imported'")
    .get() as { count: number };

  const demoLast = latestRunFor("demo_replay") ?? latestRunFor("demo_seed");
  const simCountRow = db
    .prepare("SELECT COUNT(*) AS count FROM posts WHERE origin = 'simulated'")
    .get() as { count: number };

  const csvStatus: AdapterStatus = {
    id: "csv_import",
    name: "CSV Historical Import",
    origin: "imported",
    supported: true,
    configured: true,
    statusLabel: "Ready",
    description:
      "Ingests historical social exports in RFC-4180 CSV format with automatic column mapping, normalization, and deduplication.",
    requiredEnvVars: [],
    lastRunAt: csvLast?.finishedAt ?? null,
    lastStatus: csvLast?.status ?? null,
    postCount: Number(importedCountRow.count),
  };

  const demoStatus: AdapterStatus = {
    id: "demo_replay",
    name: "Deterministic Demo Dataset",
    origin: "simulated",
    supported: true,
    configured: true,
    statusLabel: `Active · Replay ${settings.replayState.currentStep}/${settings.replayState.maxSteps}`,
    description:
      "Seeded 36-day simulated corpus covering emerging, accelerating, established, declining, low-volume, and spike-decay patterns.",
    requiredEnvVars: [],
    lastRunAt: demoLast?.finishedAt ?? null,
    lastStatus: demoLast?.status ?? null,
    postCount: Number(simCountRow.count),
  };

  return [
    liveAndStubs[0],
    liveAndStubs[1],
    csvStatus,
    demoStatus,
    ...liveAndStubs.slice(2),
  ];
}
