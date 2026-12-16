import type { DatabaseSync } from "node:sqlite";
import { getOrGenerateExecutiveInsight } from "@/lib/ai/service";
import {
  getAllTopics,
  getAppSettings,
  getOriginCounts,
  getRepresentativePosts,
} from "@/lib/db/repository";
import type {
  AIInsightRecord,
  AppSettings,
  NormalizedPost,
  OriginCounts,
  TopicSummary,
} from "@/lib/types";
import { normalizeWeights } from "@/lib/types";

export interface IntelligenceReport {
  generatedAt: string;
  range: string;
  totalMentions: number;
  topicCount: number;
  origins: OriginCounts;
  executiveInsight: AIInsightRecord;
  topTrends: TopicSummary[];
  evidence: Array<{
    topicId: string;
    topicName: string;
    lifecycle: TopicSummary["lifecycle"];
    trendScore: number;
    posts: NormalizedPost[];
  }>;
  methodology: {
    weights: AppSettings["scoringWeights"];
    windows: AppSettings["windows"];
    formulaSummary: string;
    safeguards: string[];
  };
  actionableInsights: Array<{
    priority: "High" | "Medium" | "Watch";
    topicName: string;
    lifecycle: TopicSummary["lifecycle"];
    recommendation: string;
  }>;
}

export async function generateIntelligenceReport(
  db: DatabaseSync,
  range = "30d",
): Promise<IntelligenceReport> {
  const topics = getAllTopics(db);
  const settings = getAppSettings(db);
  const origins = getOriginCounts(db);
  const totalMentions = origins.live + origins.imported + origins.simulated;
  const executiveInsight = await getOrGenerateExecutiveInsight(db, false);

  const topTrends = topics.slice(0, 12);
  const evidence = topTrends.slice(0, 4).map((topic) => ({
    topicId: topic.id,
    topicName: topic.name,
    lifecycle: topic.lifecycle,
    trendScore: topic.trendScore,
    posts: getRepresentativePosts(db, topic.id, 3),
  }));

  const actionableInsights = topTrends.slice(0, 5).map((topic) => {
    if (topic.lifecycle === "Accelerating") {
      return {
        priority: "High" as const,
        topicName: topic.name,
        lifecycle: topic.lifecycle,
        recommendation: `Prioritize rapid research, benchmark content, or product positioning. Recent velocity is +${Math.round(topic.growthVelocity)}% with ${topic.confidence.toFixed(0)}% confidence across ${topic.platformCount} platform(s).`,
      };
    }
    if (topic.lifecycle === "Emerging" && !topic.breakdown.flags.lowSampleSize) {
      return {
        priority: "Medium" as const,
        topicName: topic.name,
        lifecycle: topic.lifecycle,
        recommendation: `Begin early signal tracking and draft exploratory briefs before mainstream saturation. ${topic.recentMentions} recent mentions at +${Math.round(topic.growthVelocity)}% growth velocity.`,
      };
    }
    if (topic.lifecycle === "Declining") {
      return {
        priority: "Watch" as const,
        topicName: topic.name,
        lifecycle: topic.lifecycle,
        recommendation: `Avoid new incremental spend while momentum contracts (${Math.round(topic.growthVelocity)}% velocity${topic.breakdown.flags.spikeDecayDetected ? "; prior isolated spike decayed" : ""}).`,
      };
    }
    return {
      priority: "Watch" as const,
      topicName: topic.name,
      lifecycle: topic.lifecycle,
      recommendation: `Maintain baseline monitoring only. Steady category volume (${topic.mentionCount} total mentions) shows low breakout surprise (${Math.round(topic.topicNovelty)}/100 novelty).`,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    range,
    totalMentions,
    topicCount: topics.length,
    origins,
    executiveInsight,
    topTrends,
    evidence,
    methodology: {
      weights: normalizeWeights(settings.scoringWeights),
      windows: settings.windows,
      formulaSummary:
        "Trend Score = (Σ normalized_factor_i × weight_i) × (0.28 + 0.72 × confidence / 100) × spike_decay_multiplier, bounded to [0, 100].",
      safeguards: [
        "Laplace baseline smoothing (α = 3.0 posts) prevents infinite percentage spikes when historical baseline mentions equal zero.",
        "Tukey IQR upper-fence winsorization (Q3 + 1.5 × IQR, floor 500) prevents a single viral outlier from skewing engagement velocity.",
        "Bayesian sample-size confidence damping (n / (n + 8)) plus single-day concentration checks suppress low-volume false positives.",
        "Spike-decay penalty (×0.62) dampens brief bursts whose final sub-window collapses sharply after a mid-window spike.",
        "Missing engagement fields stay null on stored records and directly reduce the data-completeness component of confidence.",
        "Two-layer deduplication rejects both duplicate platform:post_id keys and identical platform/day/content SHA-256 hashes.",
      ],
    },
    actionableInsights,
  };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTrendsCsv(topics: TopicSummary[]): string {
  const headers = [
    "rank",
    "topic_id",
    "topic_name",
    "category",
    "lifecycle",
    "trend_score",
    "confidence_pct",
    "total_mentions",
    "recent_mentions",
    "baseline_mentions",
    "growth_velocity_pct",
    "growth_acceleration_pts",
    "engagement_velocity_pct",
    "topic_novelty",
    "cross_platform_score",
    "platform_count",
    "live_records",
    "imported_records",
    "simulated_records",
    "data_completeness_pct",
    "low_sample_flag",
    "spike_decay_flag",
    "outliers_capped",
    "top_keywords",
    "first_seen_at",
    "last_seen_at",
  ];

  const rows = topics.map((t, index) =>
    [
      index + 1,
      t.id,
      t.name,
      t.category,
      t.lifecycle,
      t.trendScore,
      t.confidence,
      t.mentionCount,
      t.recentMentions,
      t.baselineMentions,
      t.growthVelocity,
      t.growthAcceleration,
      t.engagementVelocity,
      t.topicNovelty,
      t.crossPlatformScore,
      t.platformCount,
      t.origins.live,
      t.origins.imported,
      t.origins.simulated,
      t.breakdown.flags.dataCompletenessPct,
      t.breakdown.flags.lowSampleSize,
      t.breakdown.flags.spikeDecayDetected,
      t.breakdown.flags.outlierWinsorizedCount,
      t.keywords.slice(0, 5).map((k) => k.term).join("; "),
      t.firstSeenAt,
      t.lastSeenAt,
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  return [headers.join(","), ...rows].join("\n");
}
