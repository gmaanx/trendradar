import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dedup_key TEXT NOT NULL UNIQUE,
  content_hash TEXT NOT NULL,
  platform TEXT NOT NULL,
  post_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  topic_hint TEXT NOT NULL DEFAULT '',
  topic_id TEXT,
  published_at TEXT NOT NULL,
  likes INTEGER,
  comments INTEGER,
  shares INTEGER,
  views INTEGER,
  engagement_score REAL NOT NULL DEFAULT 0,
  source_url TEXT NOT NULL DEFAULT '',
  collected_at TEXT NOT NULL,
  origin TEXT NOT NULL CHECK(origin IN ('live', 'imported', 'simulated')),
  replay_batch INTEGER NOT NULL DEFAULT 0,
  raw_metadata TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_posts_published_at ON posts(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_platform ON posts(platform);
CREATE INDEX IF NOT EXISTS idx_posts_origin ON posts(origin);
CREATE INDEX IF NOT EXISTS idx_posts_topic_id ON posts(topic_id);
CREATE INDEX IF NOT EXISTS idx_posts_content_hash ON posts(content_hash);

CREATE TABLE IF NOT EXISTS topics (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  keywords_json TEXT NOT NULL,
  lifecycle TEXT NOT NULL CHECK(lifecycle IN ('Emerging', 'Accelerating', 'Established', 'Declining')),
  trend_score REAL NOT NULL,
  confidence REAL NOT NULL,
  mention_count INTEGER NOT NULL,
  recent_mentions INTEGER NOT NULL,
  baseline_mentions INTEGER NOT NULL,
  growth_velocity REAL NOT NULL,
  growth_acceleration REAL NOT NULL,
  engagement_velocity REAL NOT NULL,
  topic_novelty REAL NOT NULL,
  cross_platform_score REAL NOT NULL,
  platform_count INTEGER NOT NULL,
  platforms_json TEXT NOT NULL,
  breakdown_json TEXT NOT NULL,
  timeseries_json TEXT NOT NULL,
  origins_json TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_topics_score ON topics(trend_score DESC);
CREATE INDEX IF NOT EXISTS idx_topics_lifecycle ON topics(lifecycle);

CREATE TABLE IF NOT EXISTS collection_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  origin TEXT NOT NULL CHECK(origin IN ('live', 'imported', 'simulated')),
  status TEXT NOT NULL CHECK(status IN ('success', 'partial', 'skipped', 'error', 'unsupported')),
  records_fetched INTEGER NOT NULL DEFAULT 0,
  records_inserted INTEGER NOT NULL DEFAULT 0,
  records_deduplicated INTEGER NOT NULL DEFAULT 0,
  records_rejected INTEGER NOT NULL DEFAULT 0,
  message TEXT NOT NULL DEFAULT '',
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_runs_finished ON collection_runs(finished_at DESC);

CREATE TABLE IF NOT EXISTS alert_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  rule_type TEXT NOT NULL CHECK(rule_type IN ('score_threshold', 'growth_threshold', 'keyword_watch')),
  threshold REAL NOT NULL DEFAULT 70,
  keyword TEXT NOT NULL DEFAULT '',
  min_confidence REAL NOT NULL DEFAULT 40,
  severity TEXT NOT NULL CHECK(severity IN ('info', 'warning', 'critical')) DEFAULT 'warning',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_id INTEGER REFERENCES alert_rules(id) ON DELETE SET NULL,
  rule_name TEXT NOT NULL,
  topic_id TEXT NOT NULL,
  topic_name TEXT NOT NULL,
  severity TEXT NOT NULL CHECK(severity IN ('info', 'warning', 'critical')),
  message TEXT NOT NULL,
  metric_value REAL NOT NULL,
  threshold_value REAL NOT NULL,
  origin_summary TEXT NOT NULL,
  fingerprint TEXT NOT NULL UNIQUE,
  acknowledged INTEGER NOT NULL DEFAULT 0,
  triggered_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_alerts_triggered ON alerts(triggered_at DESC);

CREATE TABLE IF NOT EXISTS ai_insights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope TEXT NOT NULL CHECK(scope IN ('executive', 'topic')),
  topic_id TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL CHECK(provider IN ('gemini', 'openai', 'rule-based')),
  model TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  data_fingerprint TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_insights_cache
  ON ai_insights(scope, topic_id, data_fingerprint);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

declare global {
  var __trendradarDb: DatabaseSync | undefined;
  var __trendradarDbPath: string | undefined;
  var __trendradarBootstrapped: boolean | undefined;
}

export function resolveDbPath(): string {
  const configured = process.env.TRENDRADAR_DB_PATH?.trim();
  if (configured) return configured;
  if (process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return "/tmp/trendradar.db";
  }
  return path.join(process.cwd(), "data", "trendradar.db");
}

export function createDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ":memory:") {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);
  return db;
}

export function getDb(): DatabaseSync {
  const targetPath = resolveDbPath();
  if (globalThis.__trendradarDb && globalThis.__trendradarDbPath === targetPath) {
    return globalThis.__trendradarDb;
  }
  if (globalThis.__trendradarDb) {
    try {
      globalThis.__trendradarDb.close();
    } catch {
      // Ignore close errors when swapping path in tests.
    }
  }
  const db = createDatabase(targetPath);
  globalThis.__trendradarDb = db;
  globalThis.__trendradarDbPath = targetPath;
  globalThis.__trendradarBootstrapped = false;
  return db;
}

export function resetDbHandleForTests(): void {
  if (globalThis.__trendradarDb) {
    try {
      globalThis.__trendradarDb.close();
    } catch {
      // Ignore close error.
    }
  }
  globalThis.__trendradarDb = undefined;
  globalThis.__trendradarDbPath = undefined;
  globalThis.__trendradarBootstrapped = false;
}

export function isBootstrapped(): boolean {
  return Boolean(globalThis.__trendradarBootstrapped);
}

export function markBootstrapped(value: boolean): void {
  globalThis.__trendradarBootstrapped = value;
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback error if no active transaction.
    }
    throw error;
  }
}
