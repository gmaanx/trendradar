import {
  type DailyPoint,
  DEFAULT_SCORING_WEIGHTS,
  DEFAULT_WINDOW_CONFIG,
  type LifecycleStage,
  type NormalizedPost,
  normalizeWeights,
  type OriginCounts,
  type PlatformBreakdownItem,
  type ScoreFactor,
  type ScoringWeights,
  type TopicSummary,
  type WindowConfig,
} from "@/lib/types";
import type { TopicCluster } from "./clustering";

const MS_PER_DAY = 86_400_000;
const BASELINE_LAPLACE_PRIOR = 3.0; // Prevents infinite % spikes when baseline = 0

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const index = (sorted.length - 1) * clamp(p, 0, 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

/**
 * Winsorizes extreme engagement outliers using Tukey's upper fence
 * `Q3 + 1.5 * IQR` (with a sensible minimum cap so normal organic posts
 * are untouched). Returns winsorized values plus count of capped records.
 */
export function winsorizeEngagement(values: number[]): {
  capped: number[];
  capValue: number;
  outlierCount: number;
} {
  if (values.length < 4) {
    return { capped: [...values], capValue: Number.POSITIVE_INFINITY, outlierCount: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = percentile(sorted, 0.25);
  const q3 = percentile(sorted, 0.75);
  const iqr = Math.max(0, q3 - q1);
  const fence = Math.max(q3 + 1.5 * iqr, q3 * 2.5, 500);

  let outlierCount = 0;
  const capped = values.map((v) => {
    if (v > fence) {
      outlierCount++;
      return fence;
    }
    return v;
  });
  return { capped, capValue: fence, outlierCount };
}

/**
 * Smooth bounded mapping of percentage growth to 0-100:
 *  -100% -> ~0
 *   -50% -> ~5
 *     0% -> ~20
 *   +50% -> ~48
 *  +150% -> ~76
 *  +400% -> ~93
 */
function normalizeGrowthPct(pct: number): number {
  if (!Number.isFinite(pct)) return 0;
  const clamped = clamp(pct, -100, 1000);
  if (clamped <= 0) {
    return clamp(20 * (1 + clamped / 100) ** 2, 0, 20);
  }
  return clamp(20 + 80 * (1 - Math.exp(-clamped / 135)), 20, 100);
}

/**
 * Maps growth acceleration (percentage-point delta between latest sub-window
 * growth and preceding sub-window growth) onto 0-100 via logistic curve.
 */
function normalizeAcceleration(accelPts: number): number {
  if (!Number.isFinite(accelPts)) return 50;
  const z = clamp(accelPts, -400, 400) / 95;
  return clamp((1 / (1 + Math.exp(-z))) * 100, 0, 100);
}

function computeCrossPlatformScore(platformCounts: Map<string, number>): number {
  const entries = Array.from(platformCounts.values()).filter((v) => v > 0);
  const count = entries.length;
  if (count === 0) return 0;
  if (count === 1) return 26;

  const total = entries.reduce((acc, v) => acc + v, 0);
  let entropy = 0;
  for (const v of entries) {
    const p = v / total;
    entropy -= p * Math.log2(p);
  }
  const maxEntropy = Math.log2(count);
  const balance = maxEntropy > 0 ? entropy / maxEntropy : 0;

  if (count === 2) return round1(58 + 20 * balance);
  return round1(Math.min(100, 82 + 18 * balance));
}

function classifyLifecycle(params: {
  growthVelocity: number;
  growthAcceleration: number;
  topicNovelty: number;
  recentMentions: number;
  baselineMentions: number;
  totalMentions: number;
  confidence: number;
  spikeDecayDetected: boolean;
}): LifecycleStage {
  const {
    growthVelocity,
    growthAcceleration,
    topicNovelty,
    recentMentions,
    baselineMentions,
    totalMentions,
    confidence,
    spikeDecayDetected,
  } = params;

  if (
    growthVelocity <= -15 ||
    (spikeDecayDetected && growthVelocity < 5 && totalMentions >= 6)
  ) {
    return "Declining";
  }

  if (
    growthVelocity >= 65 &&
    growthAcceleration > 5 &&
    recentMentions >= 12 &&
    baselineMentions >= 6 &&
    confidence >= 52 &&
    !spikeDecayDetected
  ) {
    return "Accelerating";
  }

  if (
    !spikeDecayDetected &&
    (growthVelocity >= 22 || topicNovelty >= 54) &&
    baselineMentions < 42
  ) {
    return "Emerging";
  }

  return "Established";
}

function buildDailyTimeseries(
  posts: NormalizedPost[],
  asOfMs: number,
  spanDays: number,
): DailyPoint[] {
  const endDayMs = Date.UTC(
    new Date(asOfMs).getUTCFullYear(),
    new Date(asOfMs).getUTCMonth(),
    new Date(asOfMs).getUTCDate(),
  );
  const buckets = new Map<string, DailyPoint>();
  for (let offset = spanDays - 1; offset >= 0; offset--) {
    const key = new Date(endDayMs - offset * MS_PER_DAY).toISOString().slice(0, 10);
    buckets.set(key, {
      date: key,
      mentions: 0,
      engagement: 0,
      live: 0,
      imported: 0,
      simulated: 0,
      byPlatform: {},
    });
  }

  for (const post of posts) {
    const key = post.publishedAt.slice(0, 10);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.mentions += 1;
    bucket.engagement = round2(bucket.engagement + post.engagementScore);
    bucket[post.origin] += 1;
    bucket.byPlatform[post.platform] = (bucket.byPlatform[post.platform] ?? 0) + 1;
  }

  return Array.from(buckets.values());
}

export function resolveDatasetAsOf(posts: NormalizedPost[]): number {
  if (posts.length === 0) return Date.now();
  let maxMs = 0;
  for (const post of posts) {
    const ms = Date.parse(post.publishedAt);
    if (!Number.isNaN(ms) && ms > maxMs) maxMs = ms;
  }
  return maxMs || Date.now();
}

export function scoreTopicCluster(
  cluster: TopicCluster,
  options: {
    asOfMs: number;
    weights?: ScoringWeights;
    windows?: WindowConfig;
    timeseriesDays?: number;
  },
): TopicSummary {
  const weights = normalizeWeights(options.weights ?? DEFAULT_SCORING_WEIGHTS);
  const recentDays = clamp(Math.round(options.windows?.recentDays ?? DEFAULT_WINDOW_CONFIG.recentDays), 3, 21);
  const baselineDays = clamp(Math.round(options.windows?.baselineDays ?? DEFAULT_WINDOW_CONFIG.baselineDays), 7, 90);
  const subWindowDays = clamp(
    Math.round(options.windows?.subWindowDays ?? DEFAULT_WINDOW_CONFIG.subWindowDays),
    2,
    Math.max(2, recentDays - 1),
  );
  const asOfMs = options.asOfMs;
  const timeseriesDays = Math.max(30, options.timeseriesDays ?? 36);

  const recentStartMs = asOfMs - recentDays * MS_PER_DAY;
  const baselineStartMs = recentStartMs - baselineDays * MS_PER_DAY;
  const currSubStartMs = asOfMs - subWindowDays * MS_PER_DAY;
  const prevSubStartMs = currSubStartMs - subWindowDays * MS_PER_DAY;
  const midSpikeStartMs = asOfMs - (recentDays + 6) * MS_PER_DAY;

  const posts = cluster.posts;
  const totalMentions = posts.length;

  // Global cluster outlier winsorization before engagement velocity aggregation
  const rawEngagements = posts.map((p) => p.engagementScore);
  const { capped: cappedEngagements, outlierCount } = winsorizeEngagement(rawEngagements);

  let recentMentions = 0;
  let baselineMentions = 0;
  let currSubMentions = 0;
  let prevSubMentions = 0;
  let midSpikeMentions = 0;
  let earlierBaselineMentions = 0;

  let recentEngSum = 0;
  let baselineEngSum = 0;
  let allEngSum = 0;

  let missingMetricFields = 0;
  const totalMetricFields = totalMentions * 4;

  const allPlatformMap = new Map<string, { mentions: number; engagement: number }>();
  const recentPlatformMap = new Map<string, number>();
  const dailyRecentCounts = new Map<string, number>();
  const origins: OriginCounts = { live: 0, imported: 0, simulated: 0 };

  let firstSeenAt = posts[0]?.publishedAt ?? new Date(asOfMs).toISOString();
  let lastSeenAt = firstSeenAt;

  for (let i = 0; i < posts.length; i++) {
    const post = posts[i];
    const cappedEng = cappedEngagements[i];
    const ms = Date.parse(post.publishedAt);
    if (Number.isNaN(ms)) continue;

    if (post.publishedAt < firstSeenAt) firstSeenAt = post.publishedAt;
    if (post.publishedAt > lastSeenAt) lastSeenAt = post.publishedAt;

    origins[post.origin] += 1;
    allEngSum += cappedEng;

    if (post.metrics.likes === null) missingMetricFields++;
    if (post.metrics.comments === null) missingMetricFields++;
    if (post.metrics.shares === null) missingMetricFields++;
    if (post.metrics.views === null) missingMetricFields++;

    const pEntry = allPlatformMap.get(post.platform) ?? { mentions: 0, engagement: 0 };
    pEntry.mentions += 1;
    pEntry.engagement += post.engagementScore;
    allPlatformMap.set(post.platform, pEntry);

    if (ms >= recentStartMs && ms <= asOfMs) {
      recentMentions += 1;
      recentEngSum += cappedEng;
      recentPlatformMap.set(post.platform, (recentPlatformMap.get(post.platform) ?? 0) + 1);
      const dayKey = post.publishedAt.slice(0, 10);
      dailyRecentCounts.set(dayKey, (dailyRecentCounts.get(dayKey) ?? 0) + 1);
    } else if (ms >= baselineStartMs && ms < recentStartMs) {
      baselineMentions += 1;
      baselineEngSum += cappedEng;
    }

    if (ms >= currSubStartMs && ms <= asOfMs) {
      currSubMentions += 1;
    } else if (ms >= prevSubStartMs && ms < currSubStartMs) {
      prevSubMentions += 1;
    }

    if (ms >= midSpikeStartMs && ms < recentStartMs) {
      midSpikeMentions += 1;
    } else if (ms >= baselineStartMs && ms < midSpikeStartMs) {
      earlierBaselineMentions += 1;
    }
  }

  // Daily rates + Laplace-smoothed baseline to protect against zero baselines
  const recentDailyRate = recentMentions / recentDays;
  const baselineDailyRate = baselineMentions / baselineDays;
  const smoothedBaselineDailyRate =
    (baselineMentions + BASELINE_LAPLACE_PRIOR) / baselineDays;
  const zeroBaselineSmoothed = baselineMentions === 0;

  const growthVelocity =
    ((recentDailyRate - smoothedBaselineDailyRate) / smoothedBaselineDailyRate) * 100;

  // Growth acceleration: compare latest sub-window vs prior sub-window against baseline
  const currSubDailyRate = currSubMentions / subWindowDays;
  const prevSubDailyRate = prevSubMentions / subWindowDays;
  const currSubGrowth =
    ((currSubDailyRate - smoothedBaselineDailyRate) / smoothedBaselineDailyRate) * 100;
  const prevSubGrowth =
    ((prevSubDailyRate - smoothedBaselineDailyRate) / smoothedBaselineDailyRate) * 100;
  const growthAcceleration = currSubGrowth - prevSubGrowth;

  // Spike-and-decay detection:
  // A true temporary spike must surge above the *earlier* baseline before collapsing
  // sharply in the recent window / latest sub-window (distinguishing it from a steady decline).
  const midSpikeRate = midSpikeMentions / 6;
  const earlierBaselineDays = Math.max(1, baselineDays - 6);
  const earlierBaselineRate = earlierBaselineMentions / earlierBaselineDays;
  const surgedAboveEarlierBaseline = midSpikeRate > Math.max(0.5, earlierBaselineRate * 1.8);
  const collapsedAfterMidSpike =
    midSpikeMentions >= 6 &&
    surgedAboveEarlierBaseline &&
    midSpikeRate > Math.max(0.6, recentDailyRate * 2.2) &&
    currSubMentions <= 1;
  const collapsedInsideRecent =
    prevSubMentions >= 6 &&
    currSubDailyRate < prevSubDailyRate * 0.25 &&
    baselineMentions < 4;
  const spikeDecayDetected = collapsedAfterMidSpike || collapsedInsideRecent;
  const spikeDecayMultiplier = spikeDecayDetected ? 0.62 : 1.0;

  // Engagement velocity (winsorized total daily engagement rate + mean engagement shift)
  const recentEngDaily = recentEngSum / recentDays;
  const recentMeanEng = recentMentions > 0 ? recentEngSum / recentMentions : 0;
  const baselineMeanEng = baselineMentions > 0 ? baselineEngSum / baselineMentions : 0;
  const globalFallbackMean = totalMentions > 0 ? allEngSum / totalMentions : 150;
  const smoothedBaselineEngDaily =
    (baselineEngSum + BASELINE_LAPLACE_PRIOR * Math.max(180, globalFallbackMean * 0.75)) /
    baselineDays;
  const engagementVelocity =
    ((recentEngDaily - smoothedBaselineEngDaily) / smoothedBaselineEngDaily) * 100;

  // Topic novelty (high when a large share of lifetime mentions occurred recently, damped for tiny N)
  const ageDays = Math.max(1, (asOfMs - Date.parse(firstSeenAt)) / MS_PER_DAY);
  const recencyShare = recentMentions / (totalMentions + 2);
  const youthBonus = clamp((1 - ageDays / (baselineDays + recentDays + 8)) * 28, 0, 22);
  const topicNovelty = clamp(recencyShare * 92 + youthBonus * (recentMentions / (recentMentions + 4)), 0, 100);

  // Cross-platform presence (recent window preferred; falls back lightly to lifetime if recent = 0)
  const crossPlatformScore =
    recentPlatformMap.size > 0
      ? computeCrossPlatformScore(recentPlatformMap)
      : round1(computeCrossPlatformScore(new Map(Array.from(allPlatformMap, ([k, v]) => [k, v.mentions]))) * 0.45);

  // Volume support (diminishing returns so incumbents don't win purely on size,
  // while 2-3 post noise clusters remain muted)
  const volumeSupportScore = clamp(100 * (1 - Math.exp(-recentMentions / 11)), 0, 100);

  // Normalized factor sub-scores (0-100)
  const normGrowthVelocity = normalizeGrowthPct(growthVelocity);
  const normGrowthAcceleration = normalizeAcceleration(growthAcceleration);
  const normEngagementVelocity = normalizeGrowthPct(engagementVelocity);
  const normNovelty = topicNovelty;
  const normCrossPlatform = crossPlatformScore;
  const normVolumeSupport = volumeSupportScore;

  // Data quality & confidence (0-100)
  const dataCompleteness =
    totalMetricFields > 0
      ? (totalMetricFields - missingMetricFields) / totalMetricFields
      : 0;
  const sampleFactor = recentMentions / (recentMentions + 8);
  const historyFactor = Math.min(1, totalMentions / 20);
  const platformFactor = Math.min(1, (recentPlatformMap.size || allPlatformMap.size) / 3);

  let maxSingleDay = 0;
  for (const c of dailyRecentCounts.values()) {
    if (c > maxSingleDay) maxSingleDay = c;
  }
  const singleDayConcentrationPct =
    recentMentions > 0 ? round1((maxSingleDay / recentMentions) * 100) : 0;
  const dispersionFactor =
    recentMentions <= 2
      ? 0.45
      : clamp(1 - Math.max(0, singleDayConcentrationPct - 45) / 65, 0.35, 1);

  const outlierPenalty = outlierCount > 0 ? Math.min(0.18, outlierCount * 0.08) : 0;
  const rawConfidence =
    (sampleFactor * 0.42 +
      historyFactor * 0.14 +
      dataCompleteness * 0.16 +
      platformFactor * 0.16 +
      dispersionFactor * 0.12 -
      outlierPenalty) *
    100;
  const confidence = round1(clamp(rawConfidence, 5, 99));
  const lowSampleSize = recentMentions < 5 && totalMentions < 15;

  // Weighted score & Bayesian confidence damping
  const confidenceDamping = 0.28 + 0.72 * (confidence / 100);
  const combinedMultiplier = confidenceDamping * spikeDecayMultiplier;

  const makeFactor = (
    key: keyof ScoringWeights,
    label: string,
    rawValue: number,
    rawDisplay: string,
    normalizedScore: number,
    explanation: string,
  ): ScoreFactor => {
    const weight = weights[key];
    const weightedPoints = normalizedScore * weight;
    return {
      key,
      label,
      rawValue: round1(rawValue),
      rawDisplay,
      normalizedScore: round1(normalizedScore),
      weight: round2(weight),
      weightedPoints: round2(weightedPoints),
      effectivePoints: round2(weightedPoints * combinedMultiplier),
      explanation,
    };
  };

  const factors: ScoreFactor[] = [
    makeFactor(
      "growthVelocity",
      "Growth Velocity",
      growthVelocity,
      `${growthVelocity >= 0 ? "+" : ""}${Math.round(growthVelocity)}%`,
      normGrowthVelocity,
      `${round2(recentDailyRate)}/day recent vs ${round2(smoothedBaselineDailyRate)}/day smoothed baseline${zeroBaselineSmoothed ? " (zero-baseline prior applied)" : ""}.`,
    ),
    makeFactor(
      "growthAcceleration",
      "Growth Acceleration",
      growthAcceleration,
      `${growthAcceleration >= 0 ? "+" : ""}${Math.round(growthAcceleration)} pts`,
      normGrowthAcceleration,
      `Last ${subWindowDays}d averaged ${round2(currSubDailyRate)}/day vs ${round2(prevSubDailyRate)}/day in the prior ${subWindowDays}d.`,
    ),
    makeFactor(
      "engagementVelocity",
      "Engagement Velocity",
      engagementVelocity,
      `${engagementVelocity >= 0 ? "+" : ""}${Math.round(engagementVelocity)}%`,
      normEngagementVelocity,
      `Winsorized daily engagement rate vs smoothed baseline${outlierCount > 0 ? ` (${outlierCount} outlier${outlierCount > 1 ? "s" : ""} capped)` : ""}.`,
    ),
    makeFactor(
      "novelty",
      "Topic Novelty",
      topicNovelty,
      `${Math.round(topicNovelty)} / 100`,
      normNovelty,
      `${recentMentions} of ${totalMentions} total mentions occurred in the last ${recentDays}d (damped for small samples).`,
    ),
    makeFactor(
      "crossPlatform",
      "Cross-Platform Presence",
      crossPlatformScore,
      `${recentPlatformMap.size || allPlatformMap.size} platform${(recentPlatformMap.size || allPlatformMap.size) === 1 ? "" : "s"}`,
      normCrossPlatform,
      recentPlatformMap.size > 0
        ? `Active across ${recentPlatformMap.size} source platform(s) in the recent window with balance-weighted scoring.`
        : "No recent-window mentions; scored at reduced historical platform weight.",
    ),
    makeFactor(
      "volumeSupport",
      "Volume Support",
      recentMentions,
      `${recentMentions} recent`,
      normVolumeSupport,
      lowSampleSize
        ? `Only ${recentMentions} recent mention(s) — low-volume support prevents tiny spikes from dominating.`
        : `Diminishing-returns support from ${recentMentions} recent mentions (avoids raw-size bias toward incumbents).`,
    ),
  ];

  const rawWeightedScore = round2(
    factors.reduce((acc, f) => acc + f.weightedPoints, 0),
  );
  const finalScore = round1(clamp(rawWeightedScore * combinedMultiplier, 0, 100));

  const lifecycle = classifyLifecycle({
    growthVelocity,
    growthAcceleration,
    topicNovelty,
    recentMentions,
    baselineMentions,
    totalMentions,
    confidence,
    spikeDecayDetected,
  });

  const platforms: PlatformBreakdownItem[] = Array.from(allPlatformMap.entries())
    .map(([platform, stat]) => ({
      platform,
      mentions: stat.mentions,
      engagement: Math.round(stat.engagement),
      sharePct: totalMentions > 0 ? round1((stat.mentions / totalMentions) * 100) : 0,
    }))
    .sort((a, b) => b.mentions - a.mentions || a.platform.localeCompare(b.platform));

  return {
    id: cluster.id,
    name: cluster.name,
    category: cluster.category,
    keywords: cluster.keywords,
    lifecycle,
    trendScore: finalScore,
    confidence,
    mentionCount: totalMentions,
    recentMentions,
    baselineMentions,
    growthVelocity: round1(growthVelocity),
    growthAcceleration: round1(growthAcceleration),
    engagementVelocity: round1(engagementVelocity),
    topicNovelty: round1(topicNovelty),
    crossPlatformScore: round1(crossPlatformScore),
    platformCount: allPlatformMap.size,
    platforms,
    breakdown: {
      factors,
      rawWeightedScore,
      confidenceDamping: round2(confidenceDamping),
      spikeDecayMultiplier,
      finalScore,
      flags: {
        zeroBaselineSmoothed,
        lowSampleSize,
        outlierWinsorizedCount: outlierCount,
        missingMetricFields,
        totalMetricFields,
        dataCompletenessPct: round1(dataCompleteness * 100),
        spikeDecayDetected,
        singleDayConcentrationPct,
      },
      windowSummary: {
        asOf: new Date(asOfMs).toISOString(),
        recentDays,
        baselineDays,
        recentMentions,
        baselineMentions,
        recentDailyRate: round2(recentDailyRate),
        baselineDailyRate: round2(baselineDailyRate),
        smoothedBaselineDailyRate: round2(smoothedBaselineDailyRate),
        currSubDailyRate: round2(currSubDailyRate),
        prevSubDailyRate: round2(prevSubDailyRate),
        recentMeanEngagement: round1(recentMeanEng),
        baselineMeanEngagement: round1(baselineMeanEng),
      },
    },
    timeseries: buildDailyTimeseries(posts, asOfMs, timeseriesDays),
    origins,
    firstSeenAt,
    lastSeenAt,
    updatedAt: new Date().toISOString(),
  };
}

export function scoreAllClusters(
  clusters: TopicCluster[],
  posts: NormalizedPost[],
  weights?: ScoringWeights,
  windows?: WindowConfig,
  asOfOverrideMs?: number,
): TopicSummary[] {
  const asOfMs = asOfOverrideMs ?? resolveDatasetAsOf(posts);
  const scored = clusters.map((cluster) =>
    scoreTopicCluster(cluster, { asOfMs, weights, windows, timeseriesDays: 39 }),
  );
  scored.sort(
    (a, b) =>
      b.trendScore - a.trendScore ||
      b.confidence - a.confidence ||
      b.recentMentions - a.recentMentions ||
      a.id.localeCompare(b.id),
  );
  return scored;
}
