import { GoogleGenAI } from "@google/genai";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import {
  computeDataFingerprint,
  getAllTopics,
  getAppSettings,
  getCachedInsight,
  getOriginCounts,
  getRepresentativePosts,
  getTopicById,
  saveInsight,
} from "@/lib/db/repository";
import { formatOriginSummary } from "@/lib/engine/alerts";
import { formatSignedPct, platformLabel } from "@/lib/format";
import type {
  AIInsightPayload,
  AIInsightRecord,
  AIProviderMode,
  InsightCitation,
  NormalizedPost,
  OriginCounts,
  ResolvedAIProvider,
  TopicSummary,
} from "@/lib/types";

const LLMInsightSchema = z.object({
  headline: z.string().min(4).max(200),
  summary: z.string().min(20).max(900),
  momentumExplanation: z.string().min(20).max(900),
  opportunities: z.array(z.string().min(6).max(320)).min(1).max(5),
  contentRecommendations: z.array(z.string().min(6).max(320)).min(1).max(5),
  risks: z.array(z.string().min(6).max(320)).min(1).max(5),
});

export interface AIEnvironmentStatus {
  preferred: AIProviderMode;
  activeProvider: ResolvedAIProvider;
  activeModel: string;
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  geminiModel: string;
  openaiModel: string;
}

export function getAIEnvironmentStatus(preferred: AIProviderMode): AIEnvironmentStatus {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());
  const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
  const openaiModel = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

  let activeProvider: ResolvedAIProvider = "rule-based";
  let activeModel = "deterministic-analyst-v1";

  if (preferred === "rule-based") {
    activeProvider = "rule-based";
  } else if (preferred === "gemini") {
    if (geminiConfigured) {
      activeProvider = "gemini";
      activeModel = geminiModel;
    }
  } else if (preferred === "openai") {
    if (openaiConfigured) {
      activeProvider = "openai";
      activeModel = openaiModel;
    }
  } else {
    if (geminiConfigured) {
      activeProvider = "gemini";
      activeModel = geminiModel;
    } else if (openaiConfigured) {
      activeProvider = "openai";
      activeModel = openaiModel;
    }
  }

  return {
    preferred,
    activeProvider,
    activeModel,
    geminiConfigured,
    openaiConfigured,
    geminiModel,
    openaiModel,
  };
}

function buildCitations(posts: NormalizedPost[]): InsightCitation[] {
  return posts.slice(0, 5).map((p) => ({
    postId: p.postId,
    platform: p.platform,
    title: p.title,
    sourceUrl: p.sourceUrl,
    publishedAt: p.publishedAt,
    engagementScore: p.engagementScore,
    origin: p.origin,
  }));
}

function buildRuleBasedTopicInsight(
  topic: TopicSummary,
  posts: NormalizedPost[],
  fallbackReason?: string,
): AIInsightPayload {
  const flags = topic.breakdown.flags;
  const ws = topic.breakdown.windowSummary;
  const topFactors = [...topic.breakdown.factors]
    .sort((a, b) => b.effectivePoints - a.effectivePoints)
    .slice(0, 2);
  const topKeywords = topic.keywords.slice(0, 5).map((k) => k.term);
  const platformsText = topic.platforms
    .map((p) => `${platformLabel(p.platform)} (${p.sharePct}%)`)
    .join(", ");
  const originText = formatOriginSummary(topic.origins);

  const headline =
    topic.lifecycle === "Accelerating"
      ? `${topic.name} is accelerating (${topic.trendScore.toFixed(1)}/100) with broad momentum`
      : topic.lifecycle === "Emerging" && flags.lowSampleSize
        ? `${topic.name} shows an unverified low-volume signal (${topic.recentMentions} recent posts)`
        : topic.lifecycle === "Emerging"
          ? `${topic.name} is emerging early ahead of mainstream volume`
          : topic.lifecycle === "Declining" && flags.spikeDecayDetected
            ? `${topic.name} shows a decayed temporary spike rather than sustained demand`
            : topic.lifecycle === "Declining"
              ? `${topic.name} is contracting relative to its ${ws.baselineDays}-day baseline`
              : `${topic.name} is an established topic with steady, mature volume`;

  const summary =
    `Classified as ${topic.lifecycle} with a trend score of ${topic.trendScore.toFixed(1)}/100 and ` +
    `${topic.confidence.toFixed(0)}% confidence based on ${topic.mentionCount} collected record(s) (${originText}). ` +
    `Over the most recent ${ws.recentDays} days, mentions averaged ${ws.recentDailyRate}/day ` +
    `(${topic.recentMentions} total) versus ${ws.baselineDailyRate}/day across the prior ${ws.baselineDays}-day ` +
    `baseline (${topic.baselineMentions} total; ${formatSignedPct(topic.growthVelocity)} velocity after Laplace smoothing). ` +
    `Coverage is distributed across ${platformsText || "no active platforms"}.`;

  const momentumParts = [
    `Primary score drivers are ${topFactors
      .map((f) => `${f.label} (+${f.effectivePoints.toFixed(1)} effective pts, raw ${f.rawDisplay})`)
      .join(" and ")}.`,
    `Growth acceleration sits at ${topic.growthAcceleration >= 0 ? "+" : ""}${Math.round(topic.growthAcceleration)} pts ` +
      `(latest sub-window ${ws.currSubDailyRate}/day vs prior ${ws.prevSubDailyRate}/day), and engagement velocity is ` +
      `${formatSignedPct(topic.engagementVelocity)}.`,
    `Confidence damping of ×${topic.breakdown.confidenceDamping.toFixed(2)} was applied to the raw weighted score of ` +
      `${topic.breakdown.rawWeightedScore.toFixed(1)}.`,
  ];
  if (flags.spikeDecayDetected) {
    momentumParts.push(
      `An additional ×${topic.breakdown.spikeDecayMultiplier.toFixed(2)} spike-decay multiplier was applied because a mid-window burst collapsed sharply in the final sub-window.`,
    );
  }
  if (flags.outlierWinsorizedCount > 0) {
    momentumParts.push(
      `${flags.outlierWinsorizedCount} extreme engagement outlier record(s) were winsorized using Tukey's upper fence so one viral post cannot distort velocity.`,
    );
  }

  const opportunities: string[] = [];
  if (topic.lifecycle === "Accelerating") {
    opportunities.push(
      `Capture active evaluation demand in ${topic.category} with comparative benchmarks targeting "${topKeywords.slice(0, 2).join('" and "')}".`,
    );
    opportunities.push(
      `Cross-platform validation across ${topic.platformCount} source(s) lowers single-channel risk for pilot offers or partner outreach.`,
    );
    opportunities.push(
      `Track sub-window acceleration closely; sustained positive drift justifies escalating from exploratory monitoring to campaign execution.`,
    );
  } else if (topic.lifecycle === "Emerging" && !flags.lowSampleSize) {
    opportunities.push(
      `First-mover window: total historical baseline is only ${topic.baselineMentions} mention(s), leaving low competitive saturation while curiosity rises (${Math.round(topic.topicNovelty)}/100 novelty).`,
    );
    opportunities.push(
      `Publish authoritative explainer or teardown assets answering recurring technical questions surfaced in recent threads.`,
    );
    opportunities.push(
      `Set a score-threshold alert above ${Math.min(80, Math.round(topic.trendScore + 12))} to detect transition into Accelerating status.`,
    );
  } else if (topic.lifecycle === "Established") {
    opportunities.push(
      `Treat ${topic.name} as an evergreen baseline category (${topic.mentionCount} records) rather than an early-breakout bet; differentiate via narrow sub-niches.`,
    );
    opportunities.push(
      `Focus on retention pain points mentioned in existing community discussions instead of introductory awareness content.`,
    );
  } else {
    opportunities.push(
      `Preserve budget: declining velocity (${formatSignedPct(topic.growthVelocity)}) argues against launching net-new acquisition initiatives right now.`,
    );
    opportunities.push(
      `Review user exit comments in representative posts to spot adjacent replacement workflows gaining share.`,
    );
  }

  const contentRecommendations: string[] = [
    `Anchor headlines around the highest-scoring extracted cluster terms: ${topKeywords.join(", ") || topic.name}.`,
    posts[0]
      ? `Respond directly to recurring community questions exemplified by "${posts[0].title.slice(0, 88)}" (${platformLabel(posts[0].platform)}).`
      : `Collect additional primary posts before locking editorial angles.`,
    topic.platforms.some((p) => p.platform === "youtube")
      ? `Pair long-form written analysis with a concise video teardown or benchmark walkthrough for YouTube's ${topic.platforms.find((p) => p.platform === "youtube")?.sharePct ?? 0}% share of topic volume.`
      : `Prioritize written technical briefs and community discussions on ${platformLabel(topic.platforms[0]?.platform ?? "reddit")}.`,
  ];

  const risks: string[] = [];
  if (topic.origins.simulated > 0 && topic.origins.live === 0) {
    risks.push(
      `Provenance notice: ${topic.origins.simulated} of ${topic.mentionCount} records are simulated demo data (0 live API records). Validate against live YouTube/Reddit credentials or imported exports before making commercial commitments.`,
    );
  }
  if (flags.lowSampleSize) {
    risks.push(
      `Low sample size: only ${topic.recentMentions} mention(s) in the recent ${ws.recentDays}-day window. Small-sample chatter frequently fails to sustain.`,
    );
  }
  if (flags.zeroBaselineSmoothed) {
    risks.push(
      `Zero historical baseline: Laplace smoothing (α = 3.0) prevented an artificial infinite growth rate, but baseline stability is not yet established.`,
    );
  }
  if (flags.spikeDecayDetected) {
    risks.push(
      `Spike-and-decay risk: activity peaked briefly prior to the final sub-window and dropped rapidly afterward, consistent with a transient viral clip.`,
    );
  }
  if (flags.singleDayConcentrationPct >= 50) {
    risks.push(
      `Single-day concentration: ${flags.singleDayConcentrationPct}% of recent mentions fell on a single UTC day, increasing risk of an isolated news spike.`,
    );
  }
  if (flags.dataCompletenessPct < 80) {
    risks.push(
      `Partial engagement telemetry: ${flags.dataCompletenessPct}% metric completeness (${flags.missingMetricFields} of ${flags.totalMetricFields} engagement fields are null/unavailable).`,
    );
  }
  if (risks.length === 0) {
    risks.push(
      `Keyword-based clustering can occasionally absorb tangential mentions; spot-check representative posts when acting on rapid score shifts.`,
    );
  }

  return {
    headline,
    summary,
    momentumExplanation: momentumParts.join(" "),
    opportunities,
    contentRecommendations,
    risks,
    citations: buildCitations(posts),
    groundingNote:
      "Rule-based analysis mode (no external LLM invoked). Every figure is computed directly from stored SQLite records and the scoring engine breakdown.",
    ...(fallbackReason ? { fallbackReason } : {}),
  };
}

function buildRuleBasedExecutiveInsight(
  topics: TopicSummary[],
  origins: OriginCounts,
  samplePosts: NormalizedPost[],
  fallbackReason?: string,
): AIInsightPayload {
  const total = origins.live + origins.imported + origins.simulated;
  const accelerating = topics.filter((t) => t.lifecycle === "Accelerating");
  const emergingCredible = topics.filter(
    (t) => t.lifecycle === "Emerging" && !t.breakdown.flags.lowSampleSize,
  );
  const lowSample = topics.filter((t) => t.breakdown.flags.lowSampleSize);
  const spikeDecay = topics.filter((t) => t.breakdown.flags.spikeDecayDetected);
  const declining = topics.filter((t) => t.lifecycle === "Declining");
  const top = topics[0];

  const headline = top
    ? `${top.name} leads momentum at ${top.trendScore.toFixed(1)}/100; ${accelerating.length + emergingCredible.length} credible upward topic(s) active`
    : "No indexed topics available for executive synthesis";

  const summary =
    `Across ${total.toLocaleString("en-US")} normalized records (${formatOriginSummary(origins)}) grouped into ` +
    `${topics.length} topic cluster(s), TrendRadar identifies ${accelerating.length} accelerating, ` +
    `${emergingCredible.length} verified emerging, ${topics.filter((t) => t.lifecycle === "Established").length} established, ` +
    `and ${declining.length} declining topic(s). ` +
    (lowSample.length > 0
      ? `${lowSample.length} low-volume cluster(s) (${lowSample.map((t) => t.name).join(", ")}) were automatically confidence-damped so tiny spikes do not dominate rankings.`
      : "");

  const momentumExplanation = top
    ? `Rank #1 ${top.name} (${top.lifecycle}) grew ${formatSignedPct(top.growthVelocity)} with ` +
      `${top.recentMentions} recent mentions (${top.confidence.toFixed(0)}% confidence). ` +
      (emergingCredible.length > 0
        ? `Early-stage inflection signals appear in ${emergingCredible
            .slice(0, 2)
            .map((t) => `${t.name} (${t.trendScore.toFixed(1)}/100, ${formatSignedPct(t.growthVelocity)})`)
            .join(" and ")}. `
        : "") +
      (spikeDecay.length > 0
        ? `Transient outlier dampening flagged ${spikeDecay.map((t) => `${t.name} (${t.trendScore.toFixed(1)}/100)`).join(", ")}, preventing a short-lived viral spike from outranking sustained signals.`
        : "")
    : "Ingest records via live API sync, CSV import, or demo dataset reset to compute momentum rankings.";

  const opportunities = topics.slice(0, 3).map((t) =>
    `${t.name} (${t.lifecycle}, ${t.trendScore.toFixed(1)}/100): monitor keywords ${t.keywords
      .slice(0, 3)
      .map((k) => `"${k.term}"`)
      .join(", ")} across ${t.platformCount} platform(s).`,
  );

  const contentRecommendations = [
    accelerating[0]
      ? `Ship timely comparative analysis on ${accelerating[0].name} while acceleration remains positive (${accelerating[0].growthAcceleration >= 0 ? "+" : ""}${Math.round(accelerating[0].growthAcceleration)} pts).`
      : "Maintain exploratory research briefs on the top emerging cluster.",
    emergingCredible[0]
      ? `Draft an early-mover primer on ${emergingCredible[0].name} before search and creator volume reaches established incumbent levels.`
      : "Continue tracking candidate emerging clusters for additional cross-platform corroboration.",
    "Include clear baseline comparisons and source citations when presenting trend scores to stakeholders.",
  ];

  const risks = [
    origins.live === 0
      ? `Dataset provenance: currently ${origins.simulated} simulated and ${origins.imported} imported record(s) with 0 live API records. Configure YOUTUBE_API_KEY or Reddit OAuth2 credentials in .env.local for live ingestion.`
      : `Mixed dataset provenance: ${formatOriginSummary(origins)}. Review origin tags before external reporting.`,
    spikeDecay.length > 0
      ? `Filtered noise: ${spikeDecay.map((t) => t.name).join(", ")} exhibited outlier engagement followed by rapid decay.`
      : "Watch single-day concentration metrics on newly created clusters after major announcements.",
    "Configure GEMINI_API_KEY or OPENAI_API_KEY to upgrade from deterministic rule-based synthesis to LLM-authored briefs (grounded in the same metrics and citations).",
  ];

  return {
    headline,
    summary,
    momentumExplanation,
    opportunities: opportunities.length > 0 ? opportunities : ["Import or collect data to uncover opportunities."],
    contentRecommendations,
    risks,
    citations: buildCitations(samplePosts),
    groundingNote:
      "Rule-based executive summary (no external LLM API key active). All statistics are computed directly from SQLite records.",
    ...(fallbackReason ? { fallbackReason } : {}),
  };
}

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Model output did not contain a JSON object");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

const SYSTEM_PROMPT = `You are a rigorous quantitative market-intelligence analyst for TrendRadar.
Rules:
1. Rely STRICTLY on the provided JSON grounding packet (computed metrics, flags, and representative source records).
2. NEVER invent URLs, usernames, dates, engagement numbers, percentages, or claims not directly supported by the packet.
3. Explicitly note when records are simulated or imported rather than live API data.
4. Keep prose crisp, neutral, analytical, and free of hype.
5. Return ONLY a single valid JSON object matching this exact schema:
{
  "headline": "string",
  "summary": "string",
  "momentumExplanation": "string",
  "opportunities": ["string"],
  "contentRecommendations": ["string"],
  "risks": ["string"]
}`;

async function callGemini(model: string, groundingPacket: unknown): Promise<z.infer<typeof LLMInsightSchema>> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY missing");

  const client = new GoogleGenAI({ apiKey });
  const interaction = await client.interactions.create({
    model,
    system_instruction: SYSTEM_PROMPT,
    input: `Analyze this TrendRadar grounding packet and return the structured JSON brief:\n${JSON.stringify(groundingPacket)}`,
    store: false,
  });

  const text = interaction.output_text;
  if (!text) throw new Error("Gemini returned empty output_text");
  return LLMInsightSchema.parse(extractJsonObject(text));
}

async function callOpenAI(model: string, groundingPacket: unknown): Promise<z.infer<typeof LLMInsightSchema>> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY missing");

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `Analyze this TrendRadar grounding packet and return the structured JSON brief:\n${JSON.stringify(groundingPacket)}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI HTTP ${response.status}`);
  }
  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenAI returned empty content");
  return LLMInsightSchema.parse(extractJsonObject(content));
}

export async function getOrGenerateTopicInsight(
  db: DatabaseSync,
  topicId: string,
  forceRefresh = false,
): Promise<AIInsightRecord | null> {
  const topic = getTopicById(db, topicId);
  if (!topic) return null;

  const settings = getAppSettings(db);
  const env = getAIEnvironmentStatus(settings.aiProvider);
  const posts = getRepresentativePosts(db, topic.id, 6);

  const fingerprint = computeDataFingerprint({
    scope: "topic",
    topicId: topic.id,
    score: topic.trendScore,
    mentions: topic.mentionCount,
    recent: topic.recentMentions,
    lifecycle: topic.lifecycle,
    provider: env.activeProvider,
    model: env.activeModel,
  });

  if (!forceRefresh) {
    const cached = getCachedInsight(db, "topic", topic.id, fingerprint);
    if (cached) return cached;
  }

  let provider: ResolvedAIProvider = "rule-based";
  let model = "deterministic-analyst-v1";
  let payload: AIInsightPayload;

  const groundingPacket = {
    scope: "topic",
    topic: {
      name: topic.name,
      category: topic.category,
      lifecycle: topic.lifecycle,
      trendScore: topic.trendScore,
      confidence: topic.confidence,
      mentionCount: topic.mentionCount,
      recentMentions: topic.recentMentions,
      baselineMentions: topic.baselineMentions,
      growthVelocityPct: topic.growthVelocity,
      growthAccelerationPts: topic.growthAcceleration,
      engagementVelocityPct: topic.engagementVelocity,
      topicNovelty: topic.topicNovelty,
      crossPlatformScore: topic.crossPlatformScore,
      origins: topic.origins,
      platforms: topic.platforms,
      keywords: topic.keywords.slice(0, 8).map((k) => k.term),
      flags: topic.breakdown.flags,
      factors: topic.breakdown.factors.map((f) => ({
        label: f.label,
        rawDisplay: f.rawDisplay,
        effectivePoints: f.effectivePoints,
      })),
    },
    representativePosts: posts.map((p) => ({
      postId: p.postId,
      platform: p.platform,
      title: p.title,
      snippet: p.content.slice(0, 260),
      publishedAt: p.publishedAt,
      metrics: p.metrics,
      origin: p.origin,
    })),
  };

  if (env.activeProvider === "gemini" || env.activeProvider === "openai") {
    try {
      const parsed =
        env.activeProvider === "gemini"
          ? await callGemini(env.activeModel, groundingPacket)
          : await callOpenAI(env.activeModel, groundingPacket);
      provider = env.activeProvider;
      model = env.activeModel;
      payload = {
        ...parsed,
        citations: buildCitations(posts),
        groundingNote: `Generated by ${provider.toUpperCase()} (${model}) grounded strictly in ${posts.length} representative stored records and computed engine metrics.`,
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : "LLM request failed";
      payload = buildRuleBasedTopicInsight(
        topic,
        posts,
        `${env.activeProvider.toUpperCase()} call failed (${reason}); fell back to deterministic rule-based mode.`,
      );
    }
  } else {
    payload = buildRuleBasedTopicInsight(topic, posts);
  }

  return saveInsight(db, {
    scope: "topic",
    topicId: topic.id,
    provider,
    model,
    payload,
    generatedAt: new Date().toISOString(),
    dataFingerprint: fingerprint,
  });
}

export async function getOrGenerateExecutiveInsight(
  db: DatabaseSync,
  forceRefresh = false,
): Promise<AIInsightRecord> {
  const topics = getAllTopics(db);
  const origins = getOriginCounts(db);
  const settings = getAppSettings(db);
  const env = getAIEnvironmentStatus(settings.aiProvider);

  const samplePosts: NormalizedPost[] = [];
  for (const topic of topics.slice(0, 4)) {
    const rep = getRepresentativePosts(db, topic.id, 1);
    if (rep[0]) samplePosts.push(rep[0]);
  }

  const fingerprint = computeDataFingerprint({
    scope: "executive",
    origins,
    top: topics.slice(0, 6).map((t) => [t.id, t.trendScore, t.lifecycle, t.recentMentions]),
    provider: env.activeProvider,
    model: env.activeModel,
  });

  if (!forceRefresh) {
    const cached = getCachedInsight(db, "executive", "", fingerprint);
    if (cached) return cached;
  }

  let provider: ResolvedAIProvider = "rule-based";
  let model = "deterministic-analyst-v1";
  let payload: AIInsightPayload;

  const groundingPacket = {
    scope: "executive_overview",
    origins,
    totalTopics: topics.length,
    topics: topics.slice(0, 10).map((t) => ({
      name: t.name,
      category: t.category,
      lifecycle: t.lifecycle,
      trendScore: t.trendScore,
      confidence: t.confidence,
      mentionCount: t.mentionCount,
      recentMentions: t.recentMentions,
      growthVelocityPct: t.growthVelocity,
      growthAccelerationPts: t.growthAcceleration,
      platformCount: t.platformCount,
      lowSampleSize: t.breakdown.flags.lowSampleSize,
      spikeDecayDetected: t.breakdown.flags.spikeDecayDetected,
    })),
  };

  if ((env.activeProvider === "gemini" || env.activeProvider === "openai") && topics.length > 0) {
    try {
      const parsed =
        env.activeProvider === "gemini"
          ? await callGemini(env.activeModel, groundingPacket)
          : await callOpenAI(env.activeModel, groundingPacket);
      provider = env.activeProvider;
      model = env.activeModel;
      payload = {
        ...parsed,
        citations: buildCitations(samplePosts),
        groundingNote: `Generated by ${provider.toUpperCase()} (${model}) grounded strictly in current SQLite aggregates and ${samplePosts.length} representative records.`,
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : "LLM request failed";
      payload = buildRuleBasedExecutiveInsight(
        topics,
        origins,
        samplePosts,
        `${env.activeProvider.toUpperCase()} call failed (${reason}); fell back to deterministic rule-based mode.`,
      );
    }
  } else {
    payload = buildRuleBasedExecutiveInsight(topics, origins, samplePosts);
  }

  return saveInsight(db, {
    scope: "executive",
    topicId: "",
    provider,
    model,
    payload,
    generatedAt: new Date().toISOString(),
    dataFingerprint: fingerprint,
  });
}
