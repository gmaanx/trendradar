import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getOrGenerateExecutiveInsight, getOrGenerateTopicInsight } from "@/lib/ai/service";
import { SAMPLE_CSV_TEMPLATE } from "@/lib/collectors/csv";
import { createDatabase } from "@/lib/db";
import {
  acknowledgeAlert,
  createAlertRule,
  getAlerts,
  getAllTopics,
  getAppSettings,
  getCollectionRuns,
  getOriginCounts,
  setSettingValue,
} from "@/lib/db/repository";
import { evaluateAlertRules } from "@/lib/engine/alerts";
import {
  advanceDemoReplay,
  bootstrapDatabase,
  importCsvText,
  recomputeTrendsAndAlerts,
  resetDemoDataset,
  runLiveSync,
} from "@/lib/services/pipeline";
import { exportTrendsCsv, generateIntelligenceReport } from "@/lib/services/reports";
import type { AlertRule } from "@/lib/types";
import type { DatabaseSync } from "node:sqlite";

describe("end-to-end SQLite pipeline, replay, alerts, AI, and reports", () => {
  let db: DatabaseSync;
  const savedEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.YOUTUBE_API_KEY;
    delete process.env.REDDIT_CLIENT_ID;
    delete process.env.REDDIT_CLIENT_SECRET;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    db = createDatabase(":memory:");
    bootstrapDatabase(db);
  });

  afterEach(() => {
    db.close();
    process.env = { ...savedEnv };
  });

  it("filters report activity and evidence by UTC period without changing scoring windows", async () => {
    const week = await generateIntelligenceReport(db, "7d");
    const full = await generateIntelligenceReport(db, "all");
    expect(week.coverage.start).toBe("2026-12-07");
    expect(week.coverage.end).toBe("2026-12-13");
    expect(week.coverage.origins.simulated).toBe(103);
    expect(Object.values(week.coverage.mentionsByTopic).reduce((a, b) => a + b, 0)).toBe(103);
    expect(full.coverage.origins.simulated).toBe(336);
    expect(week.topTrends[0].trendScore).toBe(full.topTrends[0].trendScore);
    expect(week.evidence.length).toBeGreaterThan(0);
    expect(week.evidence.every(t => t.posts.every(p => p.publishedAt >= week.coverage.start))).toBe(true);
  });

  it("bootstraps deterministic demo data, deduplicates seed duplicates, and triggers initial alerts", () => {
    const origins = getOriginCounts(db);
    expect(origins.simulated).toBeGreaterThan(200);
    expect(origins.live).toBe(0);
    expect(origins.imported).toBe(0);

    const runs = getCollectionRuns(db);
    const seedRun = runs.find((r) => r.source === "demo_seed");
    expect(seedRun).toBeDefined();
    expect(seedRun!.recordsDeduplicated).toBeGreaterThanOrEqual(5);

    const alerts = getAlerts(db);
    expect(alerts.length).toBeGreaterThan(0);
  });

  it("handles missing live API credentials and unsupported stubs honestly without crashing", async () => {
    const liveRes = await runLiveSync(db, "all");
    expect(liveRes.totalInserted).toBe(0);
    expect(liveRes.runs).toHaveLength(2);
    expect(liveRes.runs.every((r) => r.status === "skipped")).toBe(true);

    const stubRes = await runLiveSync(db, "x");
    expect(stubRes.runs).toHaveLength(1);
    expect(stubRes.runs[0].status).toBe("unsupported");
    expect(stubRes.runs[0].recordsInserted).toBe(0);
  });

  it("imports CSV records tagged as imported and rejects duplicates on re-import", () => {
    const first = importCsvText(db, SAMPLE_CSV_TEMPLATE, "sample.csv");
    expect(first.run.status).toBe("success");
    expect(first.run.recordsInserted).toBe(3);
    expect(first.run.recordsDeduplicated).toBe(0);
    expect(getOriginCounts(db).imported).toBe(3);

    const second = importCsvText(db, SAMPLE_CSV_TEMPLATE, "sample.csv");
    expect(second.run.recordsInserted).toBe(0);
    expect(second.run.recordsDeduplicated).toBe(3);
    expect(getOriginCounts(db).imported).toBe(3);
  });

  it("advances demo replay, introduces Solid-State Micro-Coolers, deduplicates repeats, and resets cleanly", () => {
    const beforeCount = getOriginCounts(db).simulated;
    const beforeTopics = getAllTopics(db).map((t) => t.id);
    expect(beforeTopics).not.toContain("solid-state-micro-coolers");

    const step1 = advanceDemoReplay(db);
    expect("exhausted" in step1).toBe(false);
    if (!("exhausted" in step1)) {
      expect(step1.step).toBe(1);
      expect(step1.recordsInserted).toBeGreaterThan(10);
      expect(step1.recordsDeduplicated).toBeGreaterThanOrEqual(2);
      expect(step1.rankChanges.some((r) => r.topicId === "solid-state-micro-coolers")).toBe(true);
    }

    const step2 = advanceDemoReplay(db);
    const step3 = advanceDemoReplay(db);
    const step4 = advanceDemoReplay(db);
    expect("exhausted" in step2).toBe(false);
    expect("exhausted" in step3).toBe(false);
    expect("exhausted" in step4 && step4.exhausted).toBe(true);

    const reset = resetDemoDataset(db);
    expect(reset.inserted).toBe(beforeCount);
    expect(getAppSettings(db).replayState.currentStep).toBe(0);
    expect(getAllTopics(db).map((t) => t.id)).not.toContain("solid-state-micro-coolers");
  });

  it("evaluates score, growth, and keyword alert rules with confidence gating", () => {
    const topics = getAllTopics(db);
    const highConfRule: AlertRule = {
      id: 99,
      name: "Strict Glass Keyboard",
      ruleType: "keyword_watch",
      threshold: 1,
      keyword: "glass keyboard",
      minConfidence: 60,
      severity: "warning",
      enabled: true,
      createdAt: "",
      updatedAt: "",
    };
    const lowConfRule: AlertRule = { ...highConfRule, id: 100, minConfidence: 10 };

    expect(evaluateAlertRules([highConfRule], topics, "test")).toHaveLength(0);
    expect(evaluateAlertRules([lowConfRule], topics, "test")).toHaveLength(1);

    const created = createAlertRule(db, {
      name: "Sodium Watch",
      ruleType: "keyword_watch",
      keyword: "sodium-ion",
      threshold: 5,
      minConfidence: 30,
      severity: "info",
    });
    const { newAlerts } = recomputeTrendsAndAlerts(db, "unit-check");
    expect(newAlerts.some((a) => a.ruleId === created.id)).toBe(true);

    const acked = acknowledgeAlert(db, newAlerts[0].id, true);
    expect(acked?.acknowledged).toBe(true);
  });

  it("persists settings in SQLite and runs rule-based AI insights & report exports cleanly", async () => {
    setSettingValue(db, "ai_provider", "rule-based");
    setSettingValue(db, "windows", { recentDays: 5, baselineDays: 20, subWindowDays: 2 });
    const reloaded = getAppSettings(db);
    expect(reloaded.aiProvider).toBe("rule-based");
    expect(reloaded.windows.recentDays).toBe(5);

    const exec = await getOrGenerateExecutiveInsight(db, true);
    expect(exec.provider).toBe("rule-based");
    expect(exec.payload.groundingNote).toMatch(/rule-based/i);

    const detail = await getOrGenerateTopicInsight(db, "local-first-ai-coding-agents", true);
    expect(detail).not.toBeNull();
    expect(detail!.provider).toBe("rule-based");
    expect(detail!.payload.citations.length).toBeGreaterThan(0);

    const report = await generateIntelligenceReport(db, "30d");
    expect(report.topTrends.length).toBeGreaterThanOrEqual(6);
    expect(report.methodology.safeguards.length).toBeGreaterThanOrEqual(5);

    const csv = exportTrendsCsv(report.topTrends);
    const lines = csv.split("\n");
    expect(lines[0]).toContain("trend_score");
    expect(lines[0]).toContain("simulated_records");
    expect(lines.length).toBe(report.topTrends.length + 1);
  });
});
