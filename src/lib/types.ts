export type DataOrigin = "live" | "imported" | "simulated";

export type PlatformId =
  | "youtube"
  | "reddit"
  | "community"
  | "csv"
  | "x"
  | "tiktok"
  | "instagram";

export type LifecycleStage =
  | "Emerging"
  | "Accelerating"
  | "Established"
  | "Declining";

export type AlertRuleType =
  | "score_threshold"
  | "growth_threshold"
  | "keyword_watch";

export type AlertSeverity = "info" | "warning" | "critical";

export type AIProviderMode = "auto" | "gemini" | "openai" | "rule-based";
export type ResolvedAIProvider = "gemini" | "openai" | "rule-based";

export interface EngagementMetrics {
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
}

export interface NormalizedPost {
  id?: number;
  dedupKey: string;
  contentHash: string;
  platform: string;
  postId: string;
  title: string;
  content: string;
  author: string;
  topicHint: string;
  topicId: string | null;
  publishedAt: string;
  metrics: EngagementMetrics;
  engagementScore: number;
  sourceUrl: string;
  collectedAt: string;
  origin: DataOrigin;
  replayBatch: number;
  rawMetadata: Record<string, unknown>;
}

export interface ScoringWeights {
  growthVelocity: number;
  growthAcceleration: number;
  engagementVelocity: number;
  novelty: number;
  crossPlatform: number;
  volumeSupport: number;
}

export interface WindowConfig {
  recentDays: number;
  baselineDays: number;
  subWindowDays: number;
}

export interface SourceQueryConfig {
  youtubeQuery: string;
  youtubeMaxResults: number;
  redditSubreddits: string[];
  redditQuery: string;
  redditLimit: number;
}

export interface ReplayState {
  currentStep: number;
  maxSteps: number;
  lastReplayedAt: string | null;
}

export interface AppSettings {
  scoringWeights: ScoringWeights;
  windows: WindowConfig;
  aiProvider: AIProviderMode;
  sourceQueries: SourceQueryConfig;
  replayState: ReplayState;
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  growthVelocity: 0.28,
  growthAcceleration: 0.22,
  engagementVelocity: 0.16,
  novelty: 0.14,
  crossPlatform: 0.1,
  volumeSupport: 0.1,
};

export const DEFAULT_WINDOW_CONFIG: WindowConfig = {
  recentDays: 7,
  baselineDays: 23,
  subWindowDays: 3,
};

export const DEFAULT_SOURCE_QUERIES: SourceQueryConfig = {
  youtubeQuery: "local AI coding agents OR sodium ion battery",
  youtubeMaxResults: 15,
  redditSubreddits: ["LocalLLaMA", "programming", "technology", "energy"],
  redditQuery: "local coding agent OR MCP security OR sodium ion",
  redditLimit: 20,
};

export const DEFAULT_REPLAY_STATE: ReplayState = {
  currentStep: 0,
  maxSteps: 3,
  lastReplayedAt: null,
};

export interface ScoreFactor {
  key: keyof ScoringWeights;
  label: string;
  rawValue: number;
  rawDisplay: string;
  normalizedScore: number; // 0-100
  weight: number; // normalized 0-1
  weightedPoints: number; // contribution before damping
  effectivePoints: number; // contribution after confidence/decay multipliers
  explanation: string;
}

export interface QualityFlags {
  zeroBaselineSmoothed: boolean;
  lowSampleSize: boolean;
  outlierWinsorizedCount: number;
  missingMetricFields: number;
  totalMetricFields: number;
  dataCompletenessPct: number;
  spikeDecayDetected: boolean;
  singleDayConcentrationPct: number;
}

export interface ScoreBreakdown {
  factors: ScoreFactor[];
  rawWeightedScore: number;
  confidenceDamping: number;
  spikeDecayMultiplier: number;
  finalScore: number;
  flags: QualityFlags;
  windowSummary: {
    asOf: string;
    recentDays: number;
    baselineDays: number;
    recentMentions: number;
    baselineMentions: number;
    recentDailyRate: number;
    baselineDailyRate: number;
    smoothedBaselineDailyRate: number;
    currSubDailyRate: number;
    prevSubDailyRate: number;
    recentMeanEngagement: number;
    baselineMeanEngagement: number;
  };
}

export interface DailyPoint {
  date: string; // YYYY-MM-DD
  mentions: number;
  engagement: number;
  live: number;
  imported: number;
  simulated: number;
  byPlatform: Record<string, number>;
}

export interface PlatformBreakdownItem {
  platform: string;
  mentions: number;
  engagement: number;
  sharePct: number;
}

export interface KeywordItem {
  term: string;
  score: number;
  count: number;
}

export interface OriginCounts {
  live: number;
  imported: number;
  simulated: number;
}

export interface TopicSummary {
  id: string;
  name: string;
  category: string;
  keywords: KeywordItem[];
  lifecycle: LifecycleStage;
  trendScore: number;
  confidence: number;
  mentionCount: number;
  recentMentions: number;
  baselineMentions: number;
  growthVelocity: number;
  growthAcceleration: number;
  engagementVelocity: number;
  topicNovelty: number;
  crossPlatformScore: number;
  platformCount: number;
  platforms: PlatformBreakdownItem[];
  breakdown: ScoreBreakdown;
  timeseries: DailyPoint[];
  origins: OriginCounts;
  firstSeenAt: string;
  lastSeenAt: string;
  updatedAt: string;
}

export interface CollectionRun {
  id: number;
  source: string;
  origin: DataOrigin;
  status: "success" | "partial" | "skipped" | "error" | "unsupported";
  recordsFetched: number;
  recordsInserted: number;
  recordsDeduplicated: number;
  recordsRejected: number;
  message: string;
  startedAt: string;
  finishedAt: string;
}

export interface AdapterStatus {
  id: string;
  name: string;
  origin: DataOrigin;
  supported: boolean;
  configured: boolean;
  statusLabel: string;
  description: string;
  requiredEnvVars: string[];
  lastRunAt: string | null;
  lastStatus: CollectionRun["status"] | null;
  postCount: number;
}

export interface AlertRule {
  id: number;
  name: string;
  ruleType: AlertRuleType;
  threshold: number;
  keyword: string;
  minConfidence: number;
  severity: AlertSeverity;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AlertEvent {
  id: number;
  ruleId: number | null;
  ruleName: string;
  topicId: string;
  topicName: string;
  severity: AlertSeverity;
  message: string;
  metricValue: number;
  thresholdValue: number;
  originSummary: string;
  acknowledged: boolean;
  triggeredAt: string;
}

export interface InsightCitation {
  postId: string;
  platform: string;
  title: string;
  sourceUrl: string;
  publishedAt: string;
  engagementScore: number;
  origin: DataOrigin;
}

export interface AIInsightPayload {
  headline: string;
  summary: string;
  momentumExplanation: string;
  opportunities: string[];
  contentRecommendations: string[];
  risks: string[];
  citations: InsightCitation[];
  groundingNote: string;
  fallbackReason?: string;
}

export interface AIInsightRecord {
  id?: number;
  scope: "executive" | "topic";
  topicId: string;
  provider: ResolvedAIProvider;
  model: string;
  payload: AIInsightPayload;
  generatedAt: string;
  dataFingerprint: string;
}

export interface ReplayDiffItem {
  topicId: string;
  topicName: string;
  previousRank: number | null;
  newRank: number;
  previousScore: number | null;
  newScore: number;
  previousLifecycle: LifecycleStage | null;
  newLifecycle: LifecycleStage;
}

export interface ReplayResult {
  step: number;
  maxSteps: number;
  label: string;
  recordsFetched: number;
  recordsInserted: number;
  recordsDeduplicated: number;
  newAlertsCount: number;
  newAlerts: AlertEvent[];
  rankChanges: ReplayDiffItem[];
  finishedAt: string;
}

export function normalizeWeights(weights: ScoringWeights): ScoringWeights {
  const safe = {
    growthVelocity: Math.max(0, Number(weights.growthVelocity) || 0),
    growthAcceleration: Math.max(0, Number(weights.growthAcceleration) || 0),
    engagementVelocity: Math.max(0, Number(weights.engagementVelocity) || 0),
    novelty: Math.max(0, Number(weights.novelty) || 0),
    crossPlatform: Math.max(0, Number(weights.crossPlatform) || 0),
    volumeSupport: Math.max(0, Number(weights.volumeSupport) || 0),
  };
  const total = Object.values(safe).reduce((acc, v) => acc + v, 0);
  if (total <= 0) return { ...DEFAULT_SCORING_WEIGHTS };
  return {
    growthVelocity: safe.growthVelocity / total,
    growthAcceleration: safe.growthAcceleration / total,
    engagementVelocity: safe.engagementVelocity / total,
    novelty: safe.novelty / total,
    crossPlatform: safe.crossPlatform / total,
    volumeSupport: safe.volumeSupport / total,
  };
}
