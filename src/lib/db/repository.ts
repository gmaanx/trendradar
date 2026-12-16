import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  type AIInsightPayload,
  type AIInsightRecord,
  type AIProviderMode,
  type AlertEvent,
  type AlertRule,
  type AlertRuleType,
  type AlertSeverity,
  type AppSettings,
  type CollectionRun,
  DEFAULT_REPLAY_STATE,
  DEFAULT_SCORING_WEIGHTS,
  DEFAULT_SOURCE_QUERIES,
  DEFAULT_WINDOW_CONFIG,
  type NormalizedPost,
  type OriginCounts,
  type ReplayState,
  type ResolvedAIProvider,
  type ScoringWeights,
  type SourceQueryConfig,
  type TopicSummary,
  type WindowConfig,
} from "@/lib/types";
import { runInTransaction } from "./index";

interface PostRow {
  id: number;
  dedup_key: string;
  content_hash: string;
  platform: string;
  post_id: string;
  title: string;
  content: string;
  author: string;
  topic_hint: string;
  topic_id: string | null;
  published_at: string;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
  engagement_score: number;
  source_url: string;
  collected_at: string;
  origin: NormalizedPost["origin"];
  replay_batch: number;
  raw_metadata: string;
}

interface TopicRow {
  id: string;
  name: string;
  category: string;
  keywords_json: string;
  lifecycle: TopicSummary["lifecycle"];
  trend_score: number;
  confidence: number;
  mention_count: number;
  recent_mentions: number;
  baseline_mentions: number;
  growth_velocity: number;
  growth_acceleration: number;
  engagement_velocity: number;
  topic_novelty: number;
  cross_platform_score: number;
  platform_count: number;
  platforms_json: string;
  breakdown_json: string;
  timeseries_json: string;
  origins_json: string;
  first_seen_at: string;
  last_seen_at: string;
  updated_at: string;
}

interface RunRow {
  id: number;
  source: string;
  origin: CollectionRun["origin"];
  status: CollectionRun["status"];
  records_fetched: number;
  records_inserted: number;
  records_deduplicated: number;
  records_rejected: number;
  message: string;
  started_at: string;
  finished_at: string;
}

interface RuleRow {
  id: number;
  name: string;
  rule_type: AlertRuleType;
  threshold: number;
  keyword: string;
  min_confidence: number;
  severity: AlertSeverity;
  enabled: number;
  created_at: string;
  updated_at: string;
}

interface AlertRow {
  id: number;
  rule_id: number | null;
  rule_name: string;
  topic_id: string;
  topic_name: string;
  severity: AlertSeverity;
  message: string;
  metric_value: number;
  threshold_value: number;
  origin_summary: string;
  acknowledged: number;
  triggered_at: string;
}

interface InsightRow {
  id: number;
  scope: "executive" | "topic";
  topic_id: string;
  provider: ResolvedAIProvider;
  model: string;
  payload_json: string;
  generated_at: string;
  data_fingerprint: string;
}

function mapPostRow(row: PostRow): NormalizedPost {
  let rawMetadata: Record<string, unknown> = {};
  try {
    rawMetadata = JSON.parse(row.raw_metadata || "{}");
  } catch {
    rawMetadata = {};
  }
  return {
    id: row.id,
    dedupKey: row.dedup_key,
    contentHash: row.content_hash,
    platform: row.platform,
    postId: row.post_id,
    title: row.title,
    content: row.content,
    author: row.author,
    topicHint: row.topic_hint,
    topicId: row.topic_id,
    publishedAt: row.published_at,
    metrics: {
      likes: row.likes,
      comments: row.comments,
      shares: row.shares,
      views: row.views,
    },
    engagementScore: row.engagement_score,
    sourceUrl: row.source_url,
    collectedAt: row.collected_at,
    origin: row.origin,
    replayBatch: row.replay_batch,
    rawMetadata,
  };
}

function mapTopicRow(row: TopicRow): TopicSummary {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    keywords: JSON.parse(row.keywords_json),
    lifecycle: row.lifecycle,
    trendScore: row.trend_score,
    confidence: row.confidence,
    mentionCount: row.mention_count,
    recentMentions: row.recent_mentions,
    baselineMentions: row.baseline_mentions,
    growthVelocity: row.growth_velocity,
    growthAcceleration: row.growth_acceleration,
    engagementVelocity: row.engagement_velocity,
    topicNovelty: row.topic_novelty,
    crossPlatformScore: row.cross_platform_score,
    platformCount: row.platform_count,
    platforms: JSON.parse(row.platforms_json),
    breakdown: JSON.parse(row.breakdown_json),
    timeseries: JSON.parse(row.timeseries_json),
    origins: JSON.parse(row.origins_json),
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    updatedAt: row.updated_at,
  };
}

function mapRunRow(row: RunRow): CollectionRun {
  return {
    id: row.id,
    source: row.source,
    origin: row.origin,
    status: row.status,
    recordsFetched: row.records_fetched,
    recordsInserted: row.records_inserted,
    recordsDeduplicated: row.records_deduplicated,
    recordsRejected: row.records_rejected,
    message: row.message,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

function mapRuleRow(row: RuleRow): AlertRule {
  return {
    id: row.id,
    name: row.name,
    ruleType: row.rule_type,
    threshold: row.threshold,
    keyword: row.keyword,
    minConfidence: row.min_confidence,
    severity: row.severity,
    enabled: row.enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAlertRow(row: AlertRow): AlertEvent {
  return {
    id: row.id,
    ruleId: row.rule_id,
    ruleName: row.rule_name,
    topicId: row.topic_id,
    topicName: row.topic_name,
    severity: row.severity,
    message: row.message,
    metricValue: row.metric_value,
    thresholdValue: row.threshold_value,
    originSummary: row.origin_summary,
    acknowledged: row.acknowledged === 1,
    triggeredAt: row.triggered_at,
  };
}

export function getSettingValue<T>(db: DatabaseSync, key: string, fallback: T): T {
  const row = db
    .prepare("SELECT value_json FROM settings WHERE key = ?")
    .get(key) as { value_json: string } | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return fallback;
  }
}

export function setSettingValue(db: DatabaseSync, key: string, value: unknown): void {
  db.prepare(
    `INSERT INTO settings (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
  ).run(key, JSON.stringify(value), new Date().toISOString());
}

export function getAppSettings(db: DatabaseSync): AppSettings {
  return {
    scoringWeights: {
      ...DEFAULT_SCORING_WEIGHTS,
      ...getSettingValue<Partial<ScoringWeights>>(db, "scoring_weights", {}),
    },
    windows: {
      ...DEFAULT_WINDOW_CONFIG,
      ...getSettingValue<Partial<WindowConfig>>(db, "windows", {}),
    },
    aiProvider: getSettingValue<AIProviderMode>(db, "ai_provider", "auto"),
    sourceQueries: {
      ...DEFAULT_SOURCE_QUERIES,
      ...getSettingValue<Partial<SourceQueryConfig>>(db, "source_queries", {}),
    },
    replayState: {
      ...DEFAULT_REPLAY_STATE,
      ...getSettingValue<Partial<ReplayState>>(db, "replay_state", {}),
    },
  };
}

export function insertPostsWithDedup(
  db: DatabaseSync,
  posts: NormalizedPost[],
): { inserted: number; deduplicated: number } {
  if (posts.length === 0) return { inserted: 0, deduplicated: 0 };

  let inserted = 0;
  let deduplicated = 0;

  runInTransaction(db, () => {
    const checkKey = db.prepare("SELECT 1 FROM posts WHERE dedup_key = ? LIMIT 1");
    const checkHash = db.prepare("SELECT 1 FROM posts WHERE content_hash = ? LIMIT 1");
    const insertStmt = db.prepare(`
      INSERT INTO posts (
        dedup_key, content_hash, platform, post_id, title, content, author,
        topic_hint, topic_id, published_at, likes, comments, shares, views,
        engagement_score, source_url, collected_at, origin, replay_batch, raw_metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const post of posts) {
      const keyExists = checkKey.get(post.dedupKey);
      if (keyExists) {
        deduplicated++;
        continue;
      }
      const hashExists = checkHash.get(post.contentHash);
      if (hashExists) {
        deduplicated++;
        continue;
      }
      insertStmt.run(
        post.dedupKey,
        post.contentHash,
        post.platform,
        post.postId,
        post.title,
        post.content,
        post.author,
        post.topicHint,
        post.topicId,
        post.publishedAt,
        post.metrics.likes,
        post.metrics.comments,
        post.metrics.shares,
        post.metrics.views,
        post.engagementScore,
        post.sourceUrl,
        post.collectedAt,
        post.origin,
        post.replayBatch,
        JSON.stringify(post.rawMetadata ?? {}),
      );
      inserted++;
    }
  });

  return { inserted, deduplicated };
}

export function getAllPosts(db: DatabaseSync): NormalizedPost[] {
  const rows = db
    .prepare("SELECT * FROM posts ORDER BY published_at DESC, id DESC")
    .all() as unknown as PostRow[];
  return rows.map(mapPostRow);
}

export function queryPosts(
  db: DatabaseSync,
  filters: {
    q?: string;
    platform?: string;
    origin?: string;
    topicId?: string;
    limit?: number;
    offset?: number;
  },
): { items: NormalizedPost[]; total: number } {
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (filters.platform && filters.platform !== "all") {
    where.push("platform = ?");
    params.push(filters.platform);
  }
  if (filters.origin && filters.origin !== "all") {
    where.push("origin = ?");
    params.push(filters.origin);
  }
  if (filters.topicId && filters.topicId !== "all") {
    where.push("topic_id = ?");
    params.push(filters.topicId);
  }
  if (filters.q && filters.q.trim()) {
    const pattern = `%${filters.q.trim().toLowerCase()}%`;
    where.push(
      "(LOWER(title) LIKE ? OR LOWER(content) LIKE ? OR LOWER(author) LIKE ? OR LOWER(topic_hint) LIKE ?)",
    );
    params.push(pattern, pattern, pattern, pattern);
  }

  const clause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const countRow = db
    .prepare(`SELECT COUNT(*) AS count FROM posts ${clause}`)
    .get(...params) as { count: number };

  const limit = Math.min(Math.max(1, filters.limit ?? 40), 200);
  const offset = Math.max(0, filters.offset ?? 0);
  const rows = db
    .prepare(
      `SELECT * FROM posts ${clause} ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset) as unknown as PostRow[];

  return { items: rows.map(mapPostRow), total: Number(countRow.count) };
}

export function getRepresentativePosts(
  db: DatabaseSync,
  topicId: string,
  limit = 8,
): NormalizedPost[] {
  const rows = db
    .prepare(
      `SELECT * FROM posts
       WHERE topic_id = ?
       ORDER BY published_at DESC, engagement_score DESC
       LIMIT ?`,
    )
    .all(topicId, limit) as unknown as PostRow[];
  return rows.map(mapPostRow);
}

export function getOriginCounts(db: DatabaseSync): OriginCounts {
  const rows = db
    .prepare("SELECT origin, COUNT(*) AS count FROM posts GROUP BY origin")
    .all() as Array<{ origin: string; count: number }>;
  const counts: OriginCounts = { live: 0, imported: 0, simulated: 0 };
  for (const row of rows) {
    if (row.origin === "live" || row.origin === "imported" || row.origin === "simulated") {
      counts[row.origin] = Number(row.count);
    }
  }
  return counts;
}

export function getPlatformPostCounts(db: DatabaseSync): Record<string, number> {
  const rows = db
    .prepare("SELECT platform, COUNT(*) AS count FROM posts GROUP BY platform")
    .all() as Array<{ platform: string; count: number }>;
  const out: Record<string, number> = {};
  for (const row of rows) {
    out[row.platform] = Number(row.count);
  }
  return out;
}

export function replaceTopicsAndAssignments(
  db: DatabaseSync,
  topics: TopicSummary[],
  assignments: Array<{ dedupKey: string; topicId: string }>,
): void {
  runInTransaction(db, () => {
    db.prepare("UPDATE posts SET topic_id = NULL").run();
    const assignStmt = db.prepare("UPDATE posts SET topic_id = ? WHERE dedup_key = ?");
    for (const item of assignments) {
      assignStmt.run(item.topicId, item.dedupKey);
    }

    db.prepare("DELETE FROM topics").run();
    const insertTopic = db.prepare(`
      INSERT INTO topics (
        id, name, category, keywords_json, lifecycle, trend_score, confidence,
        mention_count, recent_mentions, baseline_mentions, growth_velocity,
        growth_acceleration, engagement_velocity, topic_novelty, cross_platform_score,
        platform_count, platforms_json, breakdown_json, timeseries_json, origins_json,
        first_seen_at, last_seen_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const topic of topics) {
      insertTopic.run(
        topic.id,
        topic.name,
        topic.category,
        JSON.stringify(topic.keywords),
        topic.lifecycle,
        topic.trendScore,
        topic.confidence,
        topic.mentionCount,
        topic.recentMentions,
        topic.baselineMentions,
        topic.growthVelocity,
        topic.growthAcceleration,
        topic.engagementVelocity,
        topic.topicNovelty,
        topic.crossPlatformScore,
        topic.platformCount,
        JSON.stringify(topic.platforms),
        JSON.stringify(topic.breakdown),
        JSON.stringify(topic.timeseries),
        JSON.stringify(topic.origins),
        topic.firstSeenAt,
        topic.lastSeenAt,
        topic.updatedAt,
      );
    }
  });
}

export function getAllTopics(db: DatabaseSync): TopicSummary[] {
  const rows = db
    .prepare("SELECT * FROM topics ORDER BY trend_score DESC, confidence DESC, id ASC")
    .all() as unknown as TopicRow[];
  return rows.map(mapTopicRow);
}

export function getTopicById(db: DatabaseSync, id: string): TopicSummary | null {
  const row = db
    .prepare("SELECT * FROM topics WHERE id = ?")
    .get(id) as unknown as TopicRow | undefined;
  return row ? mapTopicRow(row) : null;
}

export function recordCollectionRun(
  db: DatabaseSync,
  run: Omit<CollectionRun, "id">,
): CollectionRun {
  const res = db
    .prepare(
      `INSERT INTO collection_runs (
        source, origin, status, records_fetched, records_inserted,
        records_deduplicated, records_rejected, message, started_at, finished_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      run.source,
      run.origin,
      run.status,
      run.recordsFetched,
      run.recordsInserted,
      run.recordsDeduplicated,
      run.recordsRejected,
      run.message,
      run.startedAt,
      run.finishedAt,
    );
  return { id: Number(res.lastInsertRowid), ...run };
}

export function getCollectionRuns(db: DatabaseSync, limit = 25): CollectionRun[] {
  const rows = db
    .prepare("SELECT * FROM collection_runs ORDER BY id DESC LIMIT ?")
    .all(limit) as unknown as RunRow[];
  return rows.map(mapRunRow);
}

export function getLastSuccessfulSync(db: DatabaseSync): CollectionRun | null {
  const row = db
    .prepare(
      "SELECT * FROM collection_runs WHERE status IN ('success', 'partial') ORDER BY id DESC LIMIT 1",
    )
    .get() as unknown as RunRow | undefined;
  return row ? mapRunRow(row) : null;
}

export function getAlertRules(db: DatabaseSync): AlertRule[] {
  const rows = db
    .prepare("SELECT * FROM alert_rules ORDER BY id ASC")
    .all() as unknown as RuleRow[];
  return rows.map(mapRuleRow);
}

export function createAlertRule(
  db: DatabaseSync,
  input: {
    name: string;
    ruleType: AlertRuleType;
    threshold: number;
    keyword?: string;
    minConfidence?: number;
    severity?: AlertSeverity;
    enabled?: boolean;
  },
): AlertRule {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO alert_rules (
        name, rule_type, threshold, keyword, min_confidence, severity, enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.name.trim(),
      input.ruleType,
      input.threshold,
      (input.keyword ?? "").trim(),
      input.minConfidence ?? 40,
      input.severity ?? "warning",
      input.enabled === false ? 0 : 1,
      now,
      now,
    );
  const row = db
    .prepare("SELECT * FROM alert_rules WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as unknown as RuleRow;
  return mapRuleRow(row);
}

export function updateAlertRule(
  db: DatabaseSync,
  id: number,
  patch: Partial<{
    name: string;
    threshold: number;
    keyword: string;
    minConfidence: number;
    severity: AlertSeverity;
    enabled: boolean;
  }>,
): AlertRule | null {
  const existing = db
    .prepare("SELECT * FROM alert_rules WHERE id = ?")
    .get(id) as unknown as RuleRow | undefined;
  if (!existing) return null;

  const next = {
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    threshold: patch.threshold !== undefined ? patch.threshold : existing.threshold,
    keyword: patch.keyword !== undefined ? patch.keyword.trim() : existing.keyword,
    minConfidence:
      patch.minConfidence !== undefined ? patch.minConfidence : existing.min_confidence,
    severity: patch.severity !== undefined ? patch.severity : existing.severity,
    enabled: patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : existing.enabled,
  };

  db.prepare(
    `UPDATE alert_rules
     SET name = ?, threshold = ?, keyword = ?, min_confidence = ?, severity = ?, enabled = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    next.name,
    next.threshold,
    next.keyword,
    next.minConfidence,
    next.severity,
    next.enabled,
    new Date().toISOString(),
    id,
  );

  const row = db
    .prepare("SELECT * FROM alert_rules WHERE id = ?")
    .get(id) as unknown as RuleRow;
  return mapRuleRow(row);
}

export function deleteAlertRule(db: DatabaseSync, id: number): boolean {
  const res = db.prepare("DELETE FROM alert_rules WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function insertAlertsIgnoringDuplicates(
  db: DatabaseSync,
  candidates: Array<{
    ruleId: number;
    ruleName: string;
    topicId: string;
    topicName: string;
    severity: AlertSeverity;
    message: string;
    metricValue: number;
    thresholdValue: number;
    originSummary: string;
    fingerprint: string;
  }>,
): AlertEvent[] {
  const inserted: AlertEvent[] = [];
  if (candidates.length === 0) return inserted;
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO alerts (
        rule_id, rule_name, topic_id, topic_name, severity, message,
        metric_value, threshold_value, origin_summary, fingerprint, acknowledged, triggered_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);
    for (const c of candidates) {
      const res = stmt.run(
        c.ruleId,
        c.ruleName,
        c.topicId,
        c.topicName,
        c.severity,
        c.message,
        c.metricValue,
        c.thresholdValue,
        c.originSummary,
        c.fingerprint,
        now,
      );
      if (Number(res.changes) > 0) {
        inserted.push({
          id: Number(res.lastInsertRowid),
          ruleId: c.ruleId,
          ruleName: c.ruleName,
          topicId: c.topicId,
          topicName: c.topicName,
          severity: c.severity,
          message: c.message,
          metricValue: c.metricValue,
          thresholdValue: c.thresholdValue,
          originSummary: c.originSummary,
          acknowledged: false,
          triggeredAt: now,
        });
      }
    }
  });

  return inserted;
}

export function getAlerts(db: DatabaseSync, limit = 100): AlertEvent[] {
  const rows = db
    .prepare("SELECT * FROM alerts ORDER BY acknowledged ASC, id DESC LIMIT ?")
    .all(limit) as unknown as AlertRow[];
  return rows.map(mapAlertRow);
}

export function getUnacknowledgedAlertCount(db: DatabaseSync): number {
  const row = db
    .prepare("SELECT COUNT(*) AS count FROM alerts WHERE acknowledged = 0")
    .get() as { count: number };
  return Number(row.count);
}

export function acknowledgeAlert(
  db: DatabaseSync,
  id: number,
  acknowledged = true,
): AlertEvent | null {
  db.prepare("UPDATE alerts SET acknowledged = ? WHERE id = ?").run(
    acknowledged ? 1 : 0,
    id,
  );
  const row = db
    .prepare("SELECT * FROM alerts WHERE id = ?")
    .get(id) as unknown as AlertRow | undefined;
  return row ? mapAlertRow(row) : null;
}

export function computeDataFingerprint(payload: unknown): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 24);
}

export function getCachedInsight(
  db: DatabaseSync,
  scope: "executive" | "topic",
  topicId: string,
  fingerprint: string,
): AIInsightRecord | null {
  const row = db
    .prepare(
      `SELECT * FROM ai_insights
       WHERE scope = ? AND topic_id = ? AND data_fingerprint = ?
       LIMIT 1`,
    )
    .get(scope, topicId, fingerprint) as unknown as InsightRow | undefined;
  if (!row) return null;
  return {
    id: row.id,
    scope: row.scope,
    topicId: row.topic_id,
    provider: row.provider,
    model: row.model,
    payload: JSON.parse(row.payload_json) as AIInsightPayload,
    generatedAt: row.generated_at,
    dataFingerprint: row.data_fingerprint,
  };
}

export function saveInsight(
  db: DatabaseSync,
  record: Omit<AIInsightRecord, "id">,
): AIInsightRecord {
  db.prepare(
    `INSERT INTO ai_insights (
      scope, topic_id, provider, model, payload_json, generated_at, data_fingerprint
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(scope, topic_id, data_fingerprint) DO UPDATE SET
      provider = excluded.provider,
      model = excluded.model,
      payload_json = excluded.payload_json,
      generated_at = excluded.generated_at`,
  ).run(
    record.scope,
    record.topicId,
    record.provider,
    record.model,
    JSON.stringify(record.payload),
    record.generatedAt,
    record.dataFingerprint,
  );
  return { ...record };
}
