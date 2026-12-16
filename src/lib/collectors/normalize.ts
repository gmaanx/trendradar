import crypto from "node:crypto";
import type { DataOrigin, EngagementMetrics, NormalizedPost } from "@/lib/types";
import type { RawSourceRecord } from "./types";

const ALLOWED_ORIGINS = new Set<DataOrigin>(["live", "imported", "simulated"]);

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/['"`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function cleanText(value: string | undefined | null): string {
  if (!value) return "";
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseNullableMetric(
  value: number | string | null | undefined,
): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return Math.round(value);
  }
  const normalized = value.trim().replace(/,/g, "");
  if (!normalized || normalized === "-" || normalized.toLowerCase() === "n/a") {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

/**
 * Computes a transparent, cross-platform weighted engagement score from
 * available (non-null) metrics. Missing metrics remain `null` on the post
 * record so the confidence engine accurately tracks data completeness.
 */
export function computeEngagementScore(metrics: EngagementMetrics): number {
  const likes = metrics.likes ?? 0;
  const comments = metrics.comments ?? 0;
  const shares = metrics.shares ?? 0;
  const views = metrics.views ?? 0;

  const weighted = likes * 1 + comments * 3 + shares * 5 + views * 0.02;
  return Math.round(weighted * 100) / 100;
}

export function parseIsoTimestamp(input: string | number | Date): string | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input.toISOString();
  }
  if (typeof input === "number") {
    const ms = input < 1e12 ? input * 1000 : input;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  const trimmed = String(input ?? "").trim();
  if (!trimmed) return null;
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && trimmed.length >= 9 && trimmed.length <= 13) {
    const ms = numeric < 1e12 ? numeric * 1000 : numeric;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function normalizePlatform(raw: string): string {
  const cleaned = cleanText(raw).toLowerCase();
  if (!cleaned) return "csv";
  if (cleaned === "yt" || cleaned.includes("youtube")) return "youtube";
  if (cleaned === "r" || cleaned.includes("reddit")) return "reddit";
  if (cleaned.includes("community") || cleaned.includes("forum")) return "community";
  if (cleaned === "csv" || cleaned === "import") return "csv";
  return cleaned.replace(/[^a-z0-9_-]/g, "").slice(0, 24) || "csv";
}

export function sanitizeUrl(raw: string | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

export function computeContentHash(
  platform: string,
  title: string,
  content: string,
  publishedIso: string,
): string {
  const dayBucket = publishedIso.slice(0, 10);
  const canonical = `${platform}|${dayBucket}|${title.toLowerCase()}|${content.toLowerCase()}`
    .replace(/[^a-z0-9| ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 32);
}

export interface NormalizationOutcome {
  post: NormalizedPost | null;
  error?: string;
}

export function normalizeRecord(
  raw: RawSourceRecord,
  fallbackCollectedAt = new Date().toISOString(),
): NormalizationOutcome {
  const platform = normalizePlatform(raw.platform);
  const title = cleanText(raw.title).slice(0, 240);
  const content = cleanText(raw.content).slice(0, 2000);

  if (!content && !title) {
    return { post: null, error: "Missing both title and content" };
  }

  const publishedAt = parseIsoTimestamp(raw.publishedAt);
  if (!publishedAt) {
    return { post: null, error: `Invalid published timestamp: ${String(raw.publishedAt)}` };
  }

  const origin: DataOrigin = ALLOWED_ORIGINS.has(raw.origin)
    ? raw.origin
    : "imported";

  const metrics: EngagementMetrics = {
    likes: parseNullableMetric(raw.likes),
    comments: parseNullableMetric(raw.comments),
    shares: parseNullableMetric(raw.shares),
    views: parseNullableMetric(raw.views),
  };

  const finalContent = content || title;
  const contentHash = computeContentHash(platform, title, finalContent, publishedAt);
  const cleanedPostId = cleanText(raw.postId).slice(0, 128);
  const postId = cleanedPostId || `auto-${contentHash.slice(0, 16)}`;
  const dedupKey = `${platform}:${postId}`;

  const collectedAt =
    (raw.collectedAt ? parseIsoTimestamp(raw.collectedAt) : null) ??
    fallbackCollectedAt;

  return {
    post: {
      dedupKey,
      contentHash,
      platform,
      postId,
      title: title || finalContent.slice(0, 96),
      content: finalContent,
      author: cleanText(raw.author).slice(0, 80),
      topicHint: cleanText(raw.topicHint).slice(0, 100),
      topicId: null,
      publishedAt,
      metrics,
      engagementScore: computeEngagementScore(metrics),
      sourceUrl: sanitizeUrl(raw.sourceUrl),
      collectedAt,
      origin,
      replayBatch: Math.max(0, Math.floor(raw.replayBatch ?? 0)),
      rawMetadata: raw.rawMetadata ?? {},
    },
  };
}
